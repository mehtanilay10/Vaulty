import { type FunctionDeclaration, Type } from "@google/genai";
import { type WealthAccountType } from "@prisma/client";
import { z } from "zod";

import { createAuditLog } from "@/lib/audit-log";
import { checkDocumentAccess } from "@/lib/authz";
import { revalidateDashboardCache } from "@/lib/cache";
import {
  WEALTH_ACCOUNT_STATUSES,
  WEALTH_ACCOUNT_TYPES,
  WEALTH_TRANSACTION_TYPES,
} from "@/lib/constants";
import { validateLinkedDocumentId, validateLinkedWealthAccountId } from "@/lib/cross-module-links";
import { createNotification } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { REMINDER_CATEGORIES, REMINDER_RECURRENCES, setReminderCompletion } from "@/lib/reminders";
import {
  commitEmailTransactionImports,
  dismissEmailImport,
  hasGoogleDriveConnection,
  importEmailDocumentCandidate,
} from "@/lib/sync/email-import-services";
import {
  calculateWealthSummary,
  getBalanceDelta,
  getStoredTransactionAmount,
  isPhysicalAssetType,
  isValidAccountNumber,
  isValidCurrency,
  isValidInterestRate,
  isValidTenureMonths,
  normalizeCurrency,
  normalizeOptionalString,
  normalizeStringArray,
  normalizeWealthAccountType,
  parseOptionalDate,
  parseOptionalInteger,
  parseOptionalNumber,
  validateDueDate,
} from "@/lib/wealth";

import { computeLexicalVector, cosineSimilarity, hybridSearchDocuments } from "./embeddings";
import type { AgentActionCard, AgentActionRisk, AgentReferencedDoc } from "./types";
/**
 * Gemini function declarations exposed to the autonomous Vaulty Agent.
 * Zero-knowledge credential tables (PasswordVault, AppCredential, BankCredential)
 * are intentionally NEVER exposed to any AI tool.
 */
export const AGENT_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_documents",
    description:
      "Hybrid semantic and keyword search across the user's documents, OCR extracted text, AI summaries, tags, and shared folders. Results include isOwner/isShared flags; only owned documents can be modified by write tools.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Search query (supports English, Arabic, document names, or concepts).",
        },
        limit: {
          type: Type.NUMBER,
          description: "Maximum documents to return (1 to 25, default 12).",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "get_expiring_items",
    description:
      "Retrieve upcoming expiring documents (Passports, national IDs, Visas, tenancy agreements, Insurance), upcoming reminders, and credit card/loan payment due dates.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        daysAhead: {
          type: Type.NUMBER,
          description: "Number of days ahead to check (default 60, max 365).",
        },
      },
    },
  },
  {
    name: "get_wealth_summary",
    description:
      "Retrieve the user's multi-currency financial net worth, liquid accounts, liabilities (cards/loans), and physical assets (separated from liquid totals).",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "query_transactions",
    description:
      "Search recent financial transactions across the user's wealth accounts by keyword, category, or transaction type.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        search: {
          type: Type.STRING,
          description: "Optional description or merchant keyword filter.",
        },
        category: {
          type: Type.STRING,
          description: "Optional transaction category filter.",
        },
        limit: {
          type: Type.NUMBER,
          description: "Max transactions to return (default 20, max 50).",
        },
      },
    },
  },
  {
    name: "get_broker_holdings",
    description:
      "Retrieve synced Zerodha / Upstox equity and mutual fund holdings with invested value, current value, and P&L.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "list_reminders",
    description: "List active, overdue, or upcoming reminders.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        includeCompleted: {
          type: Type.BOOLEAN,
          description: "Whether to include completed reminders (default false).",
        },
        limit: {
          type: Type.NUMBER,
          description: "Max reminders to return (default 20, max 50).",
        },
      },
    },
  },
  {
    name: "search_notes",
    description: "Search user's Markdown notes and interactive checklists.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Optional keyword to filter notes by title or content.",
        },
        limit: {
          type: Type.NUMBER,
          description: "Max notes to return (default 10, max 25).",
        },
      },
    },
  },
  {
    name: "get_pending_email_imports",
    description:
      "Inspect pending transactions, documents, and reminders discovered by Gmail, Outlook, or Inbound Email Sync awaiting user review.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "get_family_sharing_status",
    description: "Check active family sharing memberships and per-module permissions.",
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: "recall_memories",
    description:
      "Recall durable facts, preferences, and context Vaulty Agent has remembered about this user across sessions (e.g., preferred currency, key dates, recurring providers).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Optional keyword to filter remembered facts.",
        },
        limit: {
          type: Type.NUMBER,
          description: "Max memories to return (default 20, max 50).",
        },
      },
    },
  },
  {
    name: "submit_plan",
    description:
      "Internal planning tool: for any multi-step request, call this FIRST with your ordered plan of steps before using other tools. The plan is shown to the user as your visible reasoning.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        steps: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Ordered list of 1-8 short action steps you intend to take.",
        },
      },
      required: ["steps"],
    },
  },
  {
    name: "remember_fact",
    description:
      "Internal memory tool: durably remember a stable fact, preference, or goal about the user for future sessions (e.g., 'prefers AED summaries', 'lease renews every March'). Do NOT store secrets, passwords, or one-off details.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        content: {
          type: Type.STRING,
          description: "The fact or preference to remember (max 500 chars).",
        },
        kind: {
          type: Type.STRING,
          description: "One of fact, preference, goal, entity (default fact).",
        },
      },
      required: ["content"],
    },
  },
  {
    name: "create_note",
    description:
      "Propose (or execute if low-risk auto-approve is enabled) creating a plain Markdown note (no checklist).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Note title." },
        content: { type: Type.STRING, description: "Markdown note content." },
      },
      required: ["title", "content"],
    },
  },
  {
    name: "log_transaction",
    description:
      "Propose (always requires user approval) logging a financial transaction into one of the user's wealth accounts, updating its running balance.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        accountId: {
          type: Type.STRING,
          description: "Wealth account ID to post the transaction to.",
        },
        type: {
          type: Type.STRING,
          description: `Transaction type: one of ${WEALTH_TRANSACTION_TYPES.filter((t) => t !== "ADJUSTMENT").join(", ")}.`,
        },
        amount: { type: Type.NUMBER, description: "Transaction amount (positive number)." },
        description: { type: Type.STRING, description: "Merchant or transaction description." },
        category: { type: Type.STRING, description: "Optional category label." },
        subcategory: { type: Type.STRING, description: "Optional subcategory label." },
        referenceNumber: {
          type: Type.STRING,
          description: "Optional bank/merchant reference or UTR number.",
        },
        currency: {
          type: Type.STRING,
          description: "Optional 3-letter currency override (defaults to account currency).",
        },
        documentId: {
          type: Type.STRING,
          description: "Optional linked document ID (receipt/invoice) the user can access.",
        },
        date: {
          type: Type.STRING,
          description: "Optional ISO date (YYYY-MM-DD); defaults to today.",
        },
        notes: { type: Type.STRING, description: "Optional extra notes." },
      },
      required: ["accountId", "type", "amount", "description"],
    },
  },
  {
    name: "create_reminder",
    description:
      "Propose (or execute if low-risk auto-approve is enabled) creating a reminder for a due date, renewal, or follow-up.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Clear reminder title." },
        description: { type: Type.STRING, description: "Optional context or steps." },
        category: {
          type: Type.STRING,
          description: "One of DOCUMENT, PAYMENT, INSURANCE, SUBSCRIPTION, PERSONAL.",
        },
        dueAt: { type: Type.STRING, description: "ISO 8601 date string (YYYY-MM-DD)." },
        recurrence: {
          type: Type.STRING,
          description: "One of NONE, DAILY, WEEKLY, MONTHLY, YEARLY.",
        },
        documentId: { type: Type.STRING, description: "Optional linked document ID." },
        wealthAccountId: { type: Type.STRING, description: "Optional linked wealth account ID." },
      },
      required: ["title", "dueAt"],
    },
  },
  {
    name: "create_note_checklist",
    description:
      "Propose (or execute if low-risk auto-approve is enabled) creating a Markdown note with an interactive action checklist.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Note title." },
        content: { type: Type.STRING, description: "Markdown summary content." },
        todos: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "List of checklist action items.",
        },
      },
      required: ["title", "content"],
    },
  },
  {
    name: "snooze_reminder",
    description:
      "Propose (or execute if low-risk auto-approve is enabled) snoozing an existing reminder forward by N days.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reminderId: { type: Type.STRING, description: "ID of the reminder to snooze." },
        days: { type: Type.NUMBER, description: "Number of days to snooze (1 to 90)." },
      },
      required: ["reminderId", "days"],
    },
  },
  {
    name: "tag_document",
    description:
      "Propose (or execute if low-risk auto-approve is enabled) adding an organizational tag to an owned document.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        documentId: { type: Type.STRING, description: "Document ID." },
        tagName: { type: Type.STRING, description: "Short tag name (e.g., passport, lease, tax)." },
      },
      required: ["documentId", "tagName"],
    },
  },
  {
    name: "categorize_transaction",
    description:
      "Propose categorizing a financial transaction in the user's ledger (always requires user approval).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        transactionId: { type: Type.STRING, description: "Transaction ID." },
        category: { type: Type.STRING, description: "Normalized category label." },
      },
      required: ["transactionId", "category"],
    },
  },
  {
    name: "approve_email_import",
    description:
      "Propose importing a pending email-discovered reminder into the user's Reminders module (always requires user approval).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        importId: { type: Type.STRING, description: "EmailReminderImport ID." },
      },
      required: ["importId"],
    },
  },
  {
    name: "complete_reminder",
    description:
      "Propose marking a reminder as done or not done. For recurring reminders, completing advances the due date to the next future occurrence.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reminderId: { type: Type.STRING, description: "ID of the reminder." },
        completed: {
          type: Type.BOOLEAN,
          description: "True to mark done (default), false to mark not done.",
        },
      },
      required: ["reminderId"],
    },
  },
  {
    name: "update_reminder",
    description:
      "Propose updating fields of an existing reminder (title, due date, recurrence, category, notification settings, linked document/account). Only provided fields change.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reminderId: { type: Type.STRING, description: "ID of the reminder." },
        title: { type: Type.STRING, description: "New title." },
        description: { type: Type.STRING, description: "New description." },
        category: {
          type: Type.STRING,
          description: `One of ${REMINDER_CATEGORIES.join(", ")}.`,
        },
        dueAt: { type: Type.STRING, description: "New ISO 8601 date (YYYY-MM-DD)." },
        recurrence: {
          type: Type.STRING,
          description: `One of ${REMINDER_RECURRENCES.join(", ")}.`,
        },
        notifyDaysBefore: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER },
          description: "Days-before offsets for notifications (e.g. [7, 1, 0]).",
        },
        notifyInApp: { type: Type.BOOLEAN, description: "Send in-app notification." },
        notifyByEmail: { type: Type.BOOLEAN, description: "Send email notification." },
        documentId: {
          type: Type.STRING,
          description: "Linked document ID, or empty string to unlink.",
        },
        wealthAccountId: {
          type: Type.STRING,
          description: "Linked wealth account ID, or empty string to unlink.",
        },
      },
      required: ["reminderId"],
    },
  },
  {
    name: "cancel_reminder",
    description:
      "Propose cancelling (deactivating) a reminder so it no longer notifies (always requires user approval).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        reminderId: { type: Type.STRING, description: "ID of the reminder to cancel." },
      },
      required: ["reminderId"],
    },
  },
  {
    name: "approve_email_transaction_import",
    description:
      "Propose importing a pending email-discovered bank/card transaction into a wealth account (always requires user approval). The account currency must match the transaction currency.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        importId: { type: Type.STRING, description: "EmailTransactionImport ID." },
        accountId: {
          type: Type.STRING,
          description: "Wealth account ID to post the transaction to (currency must match).",
        },
      },
      required: ["importId", "accountId"],
    },
  },
  {
    name: "approve_email_document_import",
    description:
      "Propose importing a pending email-discovered document attachment into the user's vault via Google Drive (always requires user approval). Requires an active Google Drive connection.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        importId: { type: Type.STRING, description: "EmailDocumentImport ID." },
        folderId: {
          type: Type.STRING,
          description: "Optional destination folder ID; defaults to the root Documents folder.",
        },
      },
      required: ["importId"],
    },
  },
  {
    name: "dismiss_email_import",
    description:
      "Propose dismissing a pending email import candidate so it is ignored (always requires user approval).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: {
          type: Type.STRING,
          description: "One of transaction, document, reminder.",
        },
        importId: { type: Type.STRING, description: "Import record ID to dismiss." },
      },
      required: ["kind", "importId"],
    },
  },
  {
    name: "update_document",
    description:
      "Propose updating an owned document's name, expiry date, folder, or tag set (always requires user approval). Only provided fields change; tags replace the full set.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        documentId: { type: Type.STRING, description: "Document ID (must be owned by the user)." },
        name: { type: Type.STRING, description: "New document name." },
        expiryDate: {
          type: Type.STRING,
          description: "New expiry date YYYY-MM-DD, or 'null' to clear it.",
        },
        folderId: {
          type: Type.STRING,
          description: "Destination folder ID owned by the user.",
        },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Full replacement tag list (lowercased).",
        },
      },
      required: ["documentId"],
    },
  },
  {
    name: "update_note",
    description:
      "Propose updating an owned note's title, Markdown content, checklist items, pin/archive state, or color (always requires user approval). Only provided fields change.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        noteId: { type: Type.STRING, description: "NotePage ID (must be owned by the user)." },
        title: { type: Type.STRING, description: "New note title." },
        content: { type: Type.STRING, description: "New Markdown content." },
        todos: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: "Existing todo ID to preserve." },
              text: { type: Type.STRING, description: "Checklist item text." },
              completed: { type: Type.BOOLEAN, description: "Whether the item is done." },
            },
            required: ["text"],
          },
          description: "Full replacement checklist (omit to keep existing todos).",
        },
        isPinned: { type: Type.BOOLEAN, description: "Pin or unpin the note." },
        isArchived: { type: Type.BOOLEAN, description: "Archive or unarchive the note." },
        color: { type: Type.STRING, description: "Note color label." },
      },
      required: ["noteId"],
    },
  },
  {
    name: "delete_note",
    description:
      "Propose permanently deleting an owned note (always requires user approval; destructive).",
    parameters: {
      type: Type.OBJECT,
      properties: {
        noteId: { type: Type.STRING, description: "NotePage ID to delete." },
      },
      required: ["noteId"],
    },
  },
  {
    name: "forget_memory",
    description:
      "Internal memory tool: delete remembered facts by memory ID (from recall_memories) or by keyword query. Use when the user asks you to forget something or a remembered fact is wrong.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        memoryId: { type: Type.STRING, description: "AgentMemory ID to delete." },
        query: {
          type: Type.STRING,
          description: "Keyword matching memory content; deletes all matches (max 10).",
        },
      },
    },
  },
  {
    name: "create_wealth_account",
    description:
      "Propose creating a new wealth/liability account (bank account, credit card, loan, deposit, asset, etc.) in the user's ledger (always requires user approval). PINs and credentials are never handled by the agent.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: "Account display name." },
        type: {
          type: Type.STRING,
          description: `Account type: one of ${WEALTH_ACCOUNT_TYPES.join(", ")}.`,
        },
        status: {
          type: Type.STRING,
          description: `Account status: one of ${WEALTH_ACCOUNT_STATUSES.join(", ")} (default ACTIVE).`,
        },
        currency: { type: Type.STRING, description: "3-letter currency code (default INR)." },
        currentBalance: { type: Type.NUMBER, description: "Opening balance (default 0)." },
        creditLimit: { type: Type.NUMBER, description: "Credit limit for cards/overdrafts." },
        interestRate: { type: Type.NUMBER, description: "Interest rate percent (0-100)." },
        emiAmount: { type: Type.NUMBER, description: "Monthly EMI amount for loans." },
        tenureMonths: { type: Type.NUMBER, description: "Tenure in months (1-1200)." },
        accountNumber: { type: Type.STRING, description: "Account/card number." },
        bankName: { type: Type.STRING, description: "Bank or institution name." },
        startDate: { type: Type.STRING, description: "Start date YYYY-MM-DD." },
        endDate: { type: Type.STRING, description: "End/maturity date YYYY-MM-DD." },
        expiryDate: { type: Type.STRING, description: "Expiry date YYYY-MM-DD." },
        dueDate: { type: Type.NUMBER, description: "Payment due day of month (1-31)." },
        notes: { type: Type.STRING, description: "Optional notes." },
        category: { type: Type.STRING, description: "Optional category label." },
        tags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Optional organizational tags.",
        },
      },
      required: ["name", "type"],
    },
  },
];

const SearchDocsSchema = z.object({
  query: z.string().trim().min(1).max(400),
  limit: z.coerce.number().int().min(1).max(25).optional().default(12),
});

const ExpiringSchema = z.object({
  daysAhead: z.coerce.number().int().min(1).max(365).optional().default(60),
});

const QueryTransactionsSchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(60).optional().default(25),
});

const ListRemindersSchema = z.object({
  includeCompleted: z.boolean().optional().default(false),
  limit: z.coerce.number().int().min(1).max(60).optional().default(25),
});

const SearchNotesSchema = z.object({
  query: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(30).optional().default(15),
});

export const CreateReminderArgsSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1500).optional().default(""),
  category: z
    .enum(["DOCUMENT", "PAYMENT", "INSURANCE", "SUBSCRIPTION", "PERSONAL"])
    .optional()
    .default("PERSONAL"),
  dueAt: z.string().trim().min(4).max(40),
  recurrence: z.enum(["NONE", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).optional().default("NONE"),
  documentId: z.string().trim().min(1).max(128).optional(),
  wealthAccountId: z.string().trim().min(1).max(128).optional(),
});

export const CreateNoteChecklistArgsSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(10000),
  todos: z.array(z.string().trim().min(1).max(300)).max(25).optional().default([]),
});

export const SnoozeReminderArgsSchema = z.object({
  reminderId: z.string().trim().min(1).max(128),
  days: z.coerce.number().int().min(1).max(90).default(3),
});

export const TagDocumentArgsSchema = z.object({
  documentId: z.string().trim().min(1).max(128),
  tagName: z.string().trim().min(1).max(48),
});

export const CategorizeTransactionArgsSchema = z.object({
  transactionId: z.string().trim().min(1).max(128),
  category: z.string().trim().min(1).max(80),
});

const RecallMemoriesSchema = z.object({
  query: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const SubmitPlanArgsSchema = z.object({
  steps: z.array(z.string().trim().min(1).max(240)).min(1).max(8),
});

export const RememberFactArgsSchema = z.object({
  content: z.string().trim().min(1).max(500),
  kind: z.enum(["fact", "preference", "goal", "entity"]).optional().default("fact"),
});

export const ForgetMemoryArgsSchema = z
  .object({
    memoryId: z.string().trim().min(1).max(128).optional(),
    query: z.string().trim().min(1).max(200).optional(),
  })
  .refine((v) => Boolean(v.memoryId || v.query), {
    message: "Provide memoryId or query.",
  });

export const CreateNoteArgsSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(20000),
});

const AGENT_WRITABLE_TX_TYPES = WEALTH_TRANSACTION_TYPES.filter((t) => t !== "ADJUSTMENT") as [
  string,
  ...string[],
];

export const LogTransactionArgsSchema = z.object({
  accountId: z.string().trim().min(1).max(128),
  type: z.enum(AGENT_WRITABLE_TX_TYPES),
  amount: z.coerce.number().positive().max(1e12),
  description: z.string().trim().min(1).max(300),
  category: z.string().trim().max(80).optional(),
  subcategory: z.string().trim().max(80).optional(),
  referenceNumber: z.string().trim().max(80).optional(),
  currency: z.string().trim().max(3).optional(),
  documentId: z.string().trim().min(1).max(128).optional(),
  date: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export const ApproveEmailImportArgsSchema = z.object({
  importId: z.string().trim().min(1).max(128),
});

export const CompleteReminderArgsSchema = z.object({
  reminderId: z.string().trim().min(1).max(128),
  completed: z.boolean().optional().default(true),
});

export const UpdateReminderArgsSchema = z.object({
  reminderId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  category: z.enum(REMINDER_CATEGORIES).optional(),
  dueAt: z.string().trim().min(4).max(40).optional(),
  recurrence: z.enum(REMINDER_RECURRENCES).optional(),
  notifyDaysBefore: z.array(z.number().int().min(0).max(365)).min(1).max(8).optional(),
  notifyInApp: z.boolean().optional(),
  notifyByEmail: z.boolean().optional(),
  documentId: z.string().trim().max(128).nullable().optional(),
  wealthAccountId: z.string().trim().max(128).nullable().optional(),
});

export const CancelReminderArgsSchema = z.object({
  reminderId: z.string().trim().min(1).max(128),
});

export const ApproveEmailTransactionImportArgsSchema = z.object({
  importId: z.string().trim().min(1).max(128),
  accountId: z.string().trim().min(1).max(128),
});

export const ApproveEmailDocumentImportArgsSchema = z.object({
  importId: z.string().trim().min(1).max(128),
  folderId: z.string().trim().min(1).max(128).optional(),
});

export const DismissEmailImportArgsSchema = z.object({
  kind: z.enum(["transaction", "document", "reminder"]),
  importId: z.string().trim().min(1).max(128),
});

export const UpdateDocumentArgsSchema = z.object({
  documentId: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(300).optional(),
  expiryDate: z.string().trim().max(40).optional(),
  folderId: z.string().trim().min(1).max(128).optional(),
  tags: z.array(z.string().trim().min(1).max(48)).max(20).optional(),
});

const NoteTodoSchema = z.object({
  id: z.string().trim().max(128).optional(),
  text: z.string().trim().min(1).max(500),
  completed: z.boolean().optional().default(false),
});

export const UpdateNoteArgsSchema = z.object({
  noteId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().max(100000).nullable().optional(),
  todos: z.array(NoteTodoSchema).max(50).nullable().optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  color: z.string().trim().max(50).nullable().optional(),
});

export const DeleteNoteArgsSchema = z.object({
  noteId: z.string().trim().min(1).max(128),
});

export const CreateWealthAccountArgsSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(WEALTH_ACCOUNT_TYPES),
  status: z.enum(WEALTH_ACCOUNT_STATUSES).optional().default("ACTIVE"),
  currency: z.string().trim().max(3).optional(),
  currentBalance: z.coerce.number().optional(),
  creditLimit: z.coerce.number().min(0).optional(),
  interestRate: z.coerce.number().min(0).max(100).optional(),
  emiAmount: z.coerce.number().min(0).optional(),
  maturityAmount: z.coerce.number().min(0).optional(),
  tenureMonths: z.coerce.number().int().min(1).max(1200).optional(),
  accountNumber: z.string().trim().max(40).optional(),
  bankName: z.string().trim().max(120).optional(),
  branchName: z.string().trim().max(120).optional(),
  startDate: z.string().trim().max(40).optional(),
  endDate: z.string().trim().max(40).optional(),
  expiryDate: z.string().trim().max(40).optional(),
  dueDate: z.coerce.number().int().min(1).max(31).optional(),
  notes: z.string().trim().max(2000).optional(),
  category: z.string().trim().max(80).optional(),
  tags: z.array(z.string().trim().min(1).max(48)).max(20).optional(),
});

export type WriteToolName =
  | "create_reminder"
  | "create_note_checklist"
  | "create_note"
  | "log_transaction"
  | "snooze_reminder"
  | "tag_document"
  | "categorize_transaction"
  | "approve_email_import"
  | "complete_reminder"
  | "update_reminder"
  | "cancel_reminder"
  | "approve_email_transaction_import"
  | "approve_email_document_import"
  | "dismiss_email_import"
  | "update_document"
  | "update_note"
  | "delete_note"
  | "create_wealth_account";

export const WRITE_TOOL_META: Record<
  WriteToolName,
  { risk: AgentActionRisk; titlePrefix: string }
> = {
  create_reminder: { risk: "LOW", titlePrefix: "Create Reminder" },
  create_note_checklist: { risk: "LOW", titlePrefix: "Create Checklist Note" },
  create_note: { risk: "LOW", titlePrefix: "Create Note" },
  log_transaction: { risk: "MEDIUM", titlePrefix: "Log Transaction" },
  snooze_reminder: { risk: "LOW", titlePrefix: "Snooze Reminder" },
  tag_document: { risk: "LOW", titlePrefix: "Tag Document" },
  categorize_transaction: { risk: "MEDIUM", titlePrefix: "Categorize Transaction" },
  approve_email_import: { risk: "MEDIUM", titlePrefix: "Import Email Reminder" },
  complete_reminder: { risk: "LOW", titlePrefix: "Update Reminder" },
  update_reminder: { risk: "MEDIUM", titlePrefix: "Update Reminder" },
  cancel_reminder: { risk: "MEDIUM", titlePrefix: "Cancel Reminder" },
  approve_email_transaction_import: {
    risk: "MEDIUM",
    titlePrefix: "Import Email Transaction",
  },
  approve_email_document_import: { risk: "MEDIUM", titlePrefix: "Import Email Document" },
  dismiss_email_import: { risk: "MEDIUM", titlePrefix: "Dismiss Email Import" },
  update_document: { risk: "MEDIUM", titlePrefix: "Update Document" },
  update_note: { risk: "MEDIUM", titlePrefix: "Update Note" },
  delete_note: { risk: "HIGH", titlePrefix: "Delete Note" },
  create_wealth_account: { risk: "MEDIUM", titlePrefix: "Create Wealth Account" },
};

export function isWriteTool(toolName: string): toolName is WriteToolName {
  return toolName in WRITE_TOOL_META;
}

export interface ReadToolOutput {
  data: unknown;
  summary: string;
  referencedDocs?: AgentReferencedDoc[];
}

export async function executeReadTool(
  toolName: string,
  rawArgs: Record<string, unknown>,
  userId: string,
): Promise<ReadToolOutput> {
  switch (toolName) {
    case "search_documents": {
      const parsed = SearchDocsSchema.parse(rawArgs);
      const matches = await hybridSearchDocuments({
        userId,
        query: parsed.query,
        limit: parsed.limit,
      });
      return {
        data: matches.map((m) => ({
          id: m.id,
          name: m.name,
          folderName: m.folderName,
          tags: m.tags,
          expiryDate: m.expiryDate ? m.expiryDate.toISOString().slice(0, 10) : null,
          isOwner: m.isOwner,
          isShared: m.isShared,
          score: m.score,
          matchReason: m.matchReason,
          summary: m.summaryMarkdown ? m.summaryMarkdown.slice(0, 1200) : null,
          excerpt: m.extractedText ? m.extractedText.slice(0, 1200) : null,
        })),
        summary:
          matches.length > 0
            ? `Found ${matches.length} relevant document(s)`
            : "No matching documents found",
        referencedDocs: matches.map((m) => ({
          id: m.id,
          name: m.name,
          folderName: m.folderName,
        })),
      };
    }

    case "get_expiring_items": {
      const parsed = ExpiringSchema.parse(rawArgs);
      const now = new Date();
      const cutoff = new Date(now.getTime() + parsed.daysAhead * 86_400_000);

      const [docs, reminders, accounts] = await Promise.all([
        prisma.document.findMany({
          where: {
            ownerId: userId,
            storageStatus: "ACTIVE",
            expiryDate: { not: null, lte: cutoff },
          },
          orderBy: { expiryDate: "asc" },
          take: 30,
          select: {
            id: true,
            name: true,
            expiryDate: true,
            folder: { select: { name: true } },
          },
        }),
        prisma.reminder.findMany({
          where: {
            userId,
            isActive: true,
            isCompleted: false,
            dueAt: { lte: cutoff },
          },
          orderBy: { dueAt: "asc" },
          take: 30,
          select: {
            id: true,
            title: true,
            category: true,
            dueAt: true,
            documentId: true,
          },
        }),
        prisma.wealthAccount.findMany({
          where: { ownerId: userId, status: "ACTIVE" },
          select: {
            id: true,
            name: true,
            type: true,
            currency: true,
            currentBalance: true,
            dueDate: true,
            expiryDate: true,
            endDate: true,
          },
        }),
      ]);

      const accountDues = accounts
        .filter((a) => a.dueDate !== null || a.expiryDate !== null || a.endDate !== null)
        .map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          currency: a.currency,
          balance: Number(a.currentBalance),
          monthlyDueDay: a.dueDate,
          expiryDate: (a.endDate || a.expiryDate)?.toISOString().slice(0, 10) || null,
        }));

      return {
        data: {
          daysAhead: parsed.daysAhead,
          expiringDocuments: docs.map((d) => ({
            id: d.id,
            name: d.name,
            folder: d.folder?.name || "Unfiled",
            expiryDate: d.expiryDate?.toISOString().slice(0, 10) || null,
          })),
          upcomingReminders: reminders.map((r) => ({
            id: r.id,
            title: r.title,
            category: r.category,
            dueAt: r.dueAt.toISOString().slice(0, 10),
            overdue: r.dueAt.getTime() < now.getTime(),
          })),
          accountPaymentDues: accountDues,
        },
        summary: `Checked ${docs.length} expiring doc(s), ${reminders.length} reminder(s), and ${accountDues.length} account due(s)`,
        referencedDocs: docs.map((d) => ({
          id: d.id,
          name: d.name,
          folderName: d.folder?.name || "Unfiled",
        })),
      };
    }

    case "get_wealth_summary": {
      const accounts = await prisma.wealthAccount.findMany({
        where: { ownerId: userId },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          name: true,
          type: true,
          status: true,
          currency: true,
          currentBalance: true,
          creditLimit: true,
          dueDate: true,
          maturityAmount: true,
          endDate: true,
          expiryDate: true,
          bankName: true,
          provider: true,
        },
      });

      const activeAccounts = accounts.filter((a) => a.status === "ACTIVE");
      const wealthResult = calculateWealthSummary(
        activeAccounts.map((a) => ({
          type: a.type,
          status: a.status,
          currency: a.currency,
          currentBalance: Number(a.currentBalance),
        })),
      );

      return {
        data: {
          summary: wealthResult.summary,
          activeAccounts: activeAccounts.map((a) => ({
            id: a.id,
            name: a.name,
            type: a.type,
            isPhysicalAsset: isPhysicalAssetType(a.type),
            currency: a.currency,
            balance: Number(a.currentBalance),
            creditLimit: a.creditLimit ? Number(a.creditLimit) : null,
            dueDate: a.dueDate,
            institution: a.bankName || a.provider || null,
          })),
          inactiveCount: accounts.length - activeAccounts.length,
        },
        summary: `Loaded ${activeAccounts.length} active account(s)/asset(s) across ${wealthResult.summary.currencyTotals.length} currency bucket(s)`,
      };
    }

    case "query_transactions": {
      const parsed = QueryTransactionsSchema.parse(rawArgs);
      const txs = await prisma.wealthTransaction.findMany({
        where: {
          account: { ownerId: userId },
          ...(parsed.category
            ? { category: { contains: parsed.category, mode: "insensitive" } }
            : {}),
          ...(parsed.search
            ? {
                OR: [
                  { description: { contains: parsed.search, mode: "insensitive" } },
                  { category: { contains: parsed.search, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          account: { select: { id: true, name: true, currency: true, type: true } },
        },
        orderBy: { date: "desc" },
        take: parsed.limit,
      });

      return {
        data: txs.map((t) => ({
          id: t.id,
          accountId: t.accountId,
          accountName: t.account.name,
          currency: t.account.currency,
          type: t.type,
          amount: Number(t.amount),
          description: t.description,
          category: t.category,
          date: t.date.toISOString().slice(0, 10),
        })),
        summary: `Retrieved ${txs.length} transaction(s)`,
      };
    }

    case "get_broker_holdings": {
      const holdings = await prisma.brokerHolding.findMany({
        where: { connection: { ownerId: userId } },
        include: {
          connection: { select: { provider: true, status: true } },
          account: { select: { currency: true } },
        },
        orderBy: { currentValue: "desc" },
        take: 40,
      });

      return {
        data: holdings.map((h) => ({
          symbol: h.symbol,
          name: h.instrumentName,
          broker: h.connection.provider,
          quantity: Number(h.quantity),
          avgPrice: Number(h.averagePrice),
          lastPrice: Number(h.lastPrice),
          investedValue: Number(h.investedValue),
          currentValue: Number(h.currentValue),
          pnl: Number(h.pnl),
          currency: h.account.currency,
        })),
        summary: `Loaded ${holdings.length} broker holding(s)`,
      };
    }

    case "list_reminders": {
      const parsed = ListRemindersSchema.parse(rawArgs);
      const reminders = await prisma.reminder.findMany({
        where: {
          userId,
          isActive: true,
          ...(parsed.includeCompleted ? {} : { isCompleted: false }),
        },
        orderBy: { dueAt: "asc" },
        take: parsed.limit,
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          dueAt: true,
          recurrence: true,
          isCompleted: true,
          documentId: true,
          wealthAccountId: true,
        },
      });

      return {
        data: reminders.map((r) => ({
          ...r,
          dueAt: r.dueAt.toISOString().slice(0, 10),
        })),
        summary: `Listed ${reminders.length} reminder(s)`,
      };
    }

    case "search_notes": {
      const parsed = SearchNotesSchema.parse(rawArgs);
      const candidates = await prisma.notePage.findMany({
        where: { userId, isArchived: false },
        orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
        take: 200,
        select: {
          id: true,
          title: true,
          content: true,
          todos: true,
          isPinned: true,
          updatedAt: true,
        },
      });

      const queryLower = (parsed.query ?? "").toLowerCase().trim();
      const queryWords = queryLower.split(/[\s,._\-/:]+/).filter((w) => w.length > 1);
      const queryVec = queryLower ? computeLexicalVector(queryLower) : null;

      const scored = candidates.map((note) => {
        const titleLower = note.title.toLowerCase();
        const contentLower = (note.content ?? "").toLowerCase();
        let keywordScore = 0;
        let wordHits = 0;
        if (queryLower) {
          if (titleLower.includes(queryLower)) keywordScore += 0.5;
          if (contentLower.includes(queryLower)) keywordScore += 0.3;
          for (const word of queryWords) {
            let hit = false;
            if (titleLower.includes(word)) {
              keywordScore += 0.15;
              hit = true;
            }
            if (contentLower.includes(word)) {
              keywordScore += 0.08;
              hit = true;
            }
            if (hit) wordHits++;
          }
        }
        const semanticScore = queryVec
          ? cosineSimilarity(
              queryVec,
              computeLexicalVector(`${note.title}\n${(note.content ?? "").slice(0, 8000)}`),
            )
          : 0;
        const score = queryLower
          ? Number((semanticScore * 0.5 + Math.min(keywordScore, 1) * 0.5).toFixed(4))
          : 0;
        const matchReason = !queryLower
          ? "Recent note"
          : semanticScore > 0.25 && wordHits > 0
            ? "Semantic + keyword match"
            : semanticScore > 0.25
              ? "Semantic similarity match"
              : wordHits > 0
                ? "Keyword match"
                : "Low relevance";
        return { note, score, matchReason };
      });

      const filtered = queryLower ? scored.filter((s) => s.score > 0.03) : scored;
      filtered.sort(
        (a, b) => b.score - a.score || Number(b.note.isPinned) - Number(a.note.isPinned),
      );
      const top = filtered.slice(0, parsed.limit);

      return {
        data: top.map((s) => ({
          id: s.note.id,
          title: s.note.title,
          isPinned: s.note.isPinned,
          isOwner: true,
          score: s.score,
          matchReason: s.matchReason,
          contentPreview: s.note.content ? s.note.content.slice(0, 600) : "",
          todos: s.note.todos,
          updatedAt: s.note.updatedAt.toISOString().slice(0, 10),
        })),
        summary: `Found ${top.length} note(s)`,
      };
    }

    case "get_pending_email_imports": {
      const [txImports, docImports, remImports] = await Promise.all([
        prisma.emailTransactionImport.findMany({
          where: { ownerId: userId, status: "PENDING" },
          orderBy: { date: "desc" },
          take: 15,
          select: {
            id: true,
            subject: true,
            description: true,
            fromAddress: true,
            amount: true,
            currency: true,
            type: true,
            accountId: true,
            referenceNumber: true,
            aiConfidence: true,
            aiReason: true,
            date: true,
          },
        }),
        prisma.emailDocumentImport.findMany({
          where: { ownerId: userId, status: "PENDING" },
          orderBy: { receivedAt: "desc" },
          take: 15,
          select: {
            id: true,
            documentTitle: true,
            documentType: true,
            filename: true,
            mimeType: true,
            subject: true,
            fromAddress: true,
            expiryDate: true,
            aiConfidence: true,
            aiReason: true,
            receivedAt: true,
          },
        }),
        prisma.emailReminderImport.findMany({
          where: { ownerId: userId, status: "PENDING" },
          orderBy: { dueAt: "asc" },
          take: 15,
          select: {
            id: true,
            title: true,
            description: true,
            category: true,
            dueAt: true,
            amount: true,
            currency: true,
            aiConfidence: true,
            aiReason: true,
          },
        }),
      ]);

      return {
        data: {
          pendingTransactions: txImports.map((t) => ({
            ...t,
            sender: t.fromAddress,
            confidence: t.aiConfidence,
            amount: t.amount ? Number(t.amount) : null,
            emailDate: t.date.toISOString().slice(0, 10),
          })),
          pendingDocuments: docImports.map((d) => ({
            ...d,
            confidence: d.aiConfidence,
            expiryDate: d.expiryDate?.toISOString().slice(0, 10) || null,
            emailDate: d.receivedAt.toISOString().slice(0, 10),
          })),
          pendingReminders: remImports.map((r) => ({
            ...r,
            confidence: r.aiConfidence,
            amount: r.amount ? Number(r.amount) : null,
            dueAt: r.dueAt.toISOString().slice(0, 10),
          })),
        },
        summary: `Found ${txImports.length} email tx, ${docImports.length} email doc, and ${remImports.length} email reminder import(s)`,
      };
    }

    case "get_family_sharing_status": {
      const [owned, joined] = await Promise.all([
        prisma.familyMembership.findMany({
          where: { ownerId: userId },
          include: { member: { select: { name: true, email: true } } },
        }),
        prisma.familyMembership.findMany({
          where: { memberId: userId },
          include: { owner: { select: { name: true, email: true } } },
        }),
      ]);

      return {
        data: {
          sharedWithMembers: owned.map((m) => ({
            memberName: m.member.name || m.member.email || "Family Member",
            modules: {
              documents: m.shareDocuments,
              wealth: m.shareWealth,
              credentials: m.shareCredentials,
              reminders: m.shareReminders,
              notes: m.shareNotes,
            },
          })),
          sharedByOwners: joined.map((m) => ({
            ownerName: m.owner.name || m.owner.email || "Family Owner",
            modules: {
              documents: m.shareDocuments,
              wealth: m.shareWealth,
              credentials: m.shareCredentials,
              reminders: m.shareReminders,
              notes: m.shareNotes,
            },
          })),
        },
        summary: `${owned.length} outgoing and ${joined.length} incoming family membership(s)`,
      };
    }

    case "recall_memories": {
      const parsed = RecallMemoriesSchema.parse(rawArgs);
      const memories = await prisma.agentMemory.findMany({
        where: {
          userId,
          ...(parsed.query ? { content: { contains: parsed.query, mode: "insensitive" } } : {}),
        },
        orderBy: { updatedAt: "desc" },
        take: parsed.limit,
        select: { id: true, kind: true, content: true, updatedAt: true },
      });

      return {
        data: memories.map((m) => ({
          id: m.id,
          kind: m.kind,
          content: m.content,
          updatedAt: m.updatedAt.toISOString().slice(0, 10),
        })),
        summary:
          memories.length > 0
            ? `Recalled ${memories.length} remembered fact(s)/preference(s)`
            : "No matching memories found",
      };
    }

    default:
      throw new Error(`Unknown read tool: ${toolName}`);
  }
}

export async function runWriteToolExecution(params: {
  toolName: WriteToolName;
  args: Record<string, unknown>;
  userId: string;
}): Promise<Record<string, unknown>> {
  const { toolName, args, userId } = params;

  switch (toolName) {
    case "create_reminder": {
      const parsed = CreateReminderArgsSchema.parse(args);
      const dueDate = new Date(parsed.dueAt);
      if (Number.isNaN(dueDate.getTime())) {
        throw new Error("Invalid dueAt date format.");
      }

      let validDocumentId: string | null = null;
      if (parsed.documentId) {
        const docAccess = await checkDocumentAccess(userId, parsed.documentId);
        if (docAccess.hasAccess) validDocumentId = parsed.documentId;
      }

      let validWealthAccountId: string | null = null;
      if (parsed.wealthAccountId) {
        const acc = await prisma.wealthAccount.findFirst({
          where: { id: parsed.wealthAccountId, ownerId: userId },
          select: { id: true },
        });
        if (acc) validWealthAccountId = acc.id;
      }

      const reminder = await prisma.reminder.create({
        data: {
          userId,
          title: parsed.title,
          description: parsed.description || null,
          category: parsed.category,
          dueAt: dueDate,
          recurrence: parsed.recurrence,
          documentId: validDocumentId,
          wealthAccountId: validWealthAccountId,
        },
        select: { id: true, title: true, dueAt: true, category: true },
      });

      return {
        createdReminderId: reminder.id,
        title: reminder.title,
        dueAt: reminder.dueAt.toISOString().slice(0, 10),
        category: reminder.category,
      };
    }

    case "create_note_checklist": {
      const parsed = CreateNoteChecklistArgsSchema.parse(args);
      const todos = parsed.todos.map((text, idx) => ({
        id: `todo-${Date.now()}-${idx}`,
        text,
        completed: false,
      }));

      const note = await prisma.notePage.create({
        data: {
          userId,
          title: parsed.title,
          content: parsed.content,
          todos,
          isPinned: true,
        },
        select: { id: true, title: true },
      });

      return {
        createdNoteId: note.id,
        title: note.title,
        checklistCount: todos.length,
      };
    }

    case "create_note": {
      const parsed = CreateNoteArgsSchema.parse(args);
      const note = await prisma.notePage.create({
        data: {
          userId,
          title: parsed.title,
          content: parsed.content,
          isPinned: false,
        },
        select: { id: true, title: true },
      });

      return {
        createdNoteId: note.id,
        title: note.title,
      };
    }

    case "log_transaction": {
      const parsed = LogTransactionArgsSchema.parse(args);
      const txDate = parsed.date ? new Date(parsed.date) : new Date();
      if (Number.isNaN(txDate.getTime())) {
        throw new Error("Invalid transaction date format.");
      }
      if (parsed.currency !== undefined && !isValidCurrency(parsed.currency)) {
        throw new Error("A valid 3-letter currency code is required.");
      }

      const docLink = parsed.documentId
        ? await validateLinkedDocumentId(userId, parsed.documentId)
        : { ok: true as const, documentId: null };
      if (!docLink.ok) {
        throw new Error(docLink.error);
      }

      const result = await prisma.$transaction(async (tx) => {
        const account = await tx.wealthAccount.findFirst({
          where: { id: parsed.accountId, ownerId: userId },
          select: {
            id: true,
            name: true,
            type: true,
            currency: true,
            currentBalance: true,
            status: true,
          },
        });
        if (!account) {
          throw new Error("Wealth account not found or unauthorized.");
        }
        if (account.status !== "ACTIVE") {
          throw new Error("Cannot log transactions to an inactive account.");
        }

        const currentBalance = Number(account.currentBalance);
        if (!Number.isFinite(currentBalance)) {
          throw new Error("Account current balance is invalid.");
        }
        const balanceDelta = getBalanceDelta(account.type, parsed.type, parsed.amount);
        const balanceAfter = Number((currentBalance + balanceDelta).toFixed(2));
        const storedAmount = getStoredTransactionAmount(parsed.type, parsed.amount);

        const transaction = await tx.wealthTransaction.create({
          data: {
            accountId: account.id,
            type: parsed.type as (typeof WEALTH_TRANSACTION_TYPES)[number],
            amount: storedAmount.toFixed(2),
            currency: parsed.currency ? normalizeCurrency(parsed.currency) : account.currency,
            description: parsed.description,
            referenceNumber: normalizeOptionalString(parsed.referenceNumber),
            date: txDate,
            balanceAfter: balanceAfter.toFixed(2),
            category: parsed.category || null,
            subcategory: normalizeOptionalString(parsed.subcategory),
            notes: parsed.notes || null,
            documentId: docLink.documentId,
          },
          select: { id: true, description: true, amount: true, type: true },
        });

        await tx.wealthAccount.update({
          where: { id: account.id },
          data: { currentBalance: balanceAfter.toFixed(2) },
        });

        await tx.auditLog.create({
          data: {
            action: "WEALTH_TRANSACTION_CREATE",
            userId,
            metadata: JSON.stringify({
              transactionId: transaction.id,
              accountId: account.id,
              type: parsed.type,
              amount: storedAmount,
              source: "vaulty-agent",
            }),
          },
        });

        return { transaction, accountName: account.name, balanceAfter };
      });

      return {
        transactionId: result.transaction.id,
        accountName: result.accountName,
        type: result.transaction.type,
        amount: Number(result.transaction.amount),
        newBalance: result.balanceAfter,
      };
    }

    case "snooze_reminder": {
      const parsed = SnoozeReminderArgsSchema.parse(args);
      const existing = await prisma.reminder.findFirst({
        where: { id: parsed.reminderId, userId, isActive: true },
        select: { id: true, title: true, dueAt: true },
      });
      if (!existing) {
        throw new Error("Reminder not found or unauthorized.");
      }

      const now = new Date();
      const base = existing.dueAt > now ? existing.dueAt : now;
      const nextDue = new Date(base.getTime() + parsed.days * 86_400_000);
      const updated = await prisma.reminder.update({
        where: { id: existing.id },
        data: { dueAt: nextDue },
        select: { id: true, title: true, dueAt: true },
      });

      return {
        reminderId: updated.id,
        title: updated.title,
        newDueAt: updated.dueAt.toISOString().slice(0, 10),
      };
    }

    case "complete_reminder": {
      const parsed = CompleteReminderArgsSchema.parse(args);
      const updated = await setReminderCompletion({
        userId,
        reminderId: parsed.reminderId,
        completed: parsed.completed,
      });
      return {
        reminderId: updated.id,
        title: updated.title,
        isCompleted: updated.isCompleted,
        dueAt: updated.dueAt.toISOString().slice(0, 10),
        recurrence: updated.recurrence,
      };
    }

    case "update_reminder": {
      const parsed = UpdateReminderArgsSchema.parse(args);
      const existing = await prisma.reminder.findFirst({
        where: { id: parsed.reminderId, userId, isActive: true },
        select: { id: true, title: true, notifyInApp: true, notifyByEmail: true },
      });
      if (!existing) {
        throw new Error("Reminder not found or unauthorized.");
      }

      const data: Record<string, unknown> = {};
      if (parsed.title !== undefined) data.title = parsed.title;
      if (parsed.description !== undefined) {
        data.description = parsed.description ? parsed.description : null;
      }
      if (parsed.category !== undefined) data.category = parsed.category;
      if (parsed.dueAt !== undefined) {
        const dueDate = new Date(parsed.dueAt);
        if (Number.isNaN(dueDate.getTime())) {
          throw new Error("Invalid dueAt date format.");
        }
        data.dueAt = dueDate;
      }
      if (parsed.recurrence !== undefined) data.recurrence = parsed.recurrence;
      if (parsed.notifyDaysBefore !== undefined) {
        data.notifyDaysBefore = [...new Set(parsed.notifyDaysBefore)].sort((a, b) => b - a);
      }
      if (parsed.notifyInApp !== undefined) data.notifyInApp = parsed.notifyInApp;
      if (parsed.notifyByEmail !== undefined) data.notifyByEmail = parsed.notifyByEmail;

      const effectiveInApp = parsed.notifyInApp ?? existing.notifyInApp;
      const effectiveByEmail = parsed.notifyByEmail ?? existing.notifyByEmail;
      if (!effectiveInApp && !effectiveByEmail) {
        throw new Error("Choose at least one notification channel.");
      }

      if (parsed.documentId !== undefined) {
        const docLink = await validateLinkedDocumentId(
          userId,
          parsed.documentId === "" ? null : parsed.documentId,
        );
        if (!docLink.ok) throw new Error(docLink.error);
        data.documentId = docLink.documentId;
      }
      if (parsed.wealthAccountId !== undefined) {
        const accLink = await validateLinkedWealthAccountId(
          userId,
          parsed.wealthAccountId === "" ? null : parsed.wealthAccountId,
        );
        if (!accLink.ok) throw new Error(accLink.error);
        data.wealthAccountId = accLink.wealthAccountId;
      }

      if (Object.keys(data).length === 0) {
        throw new Error("No reminder fields provided to update.");
      }

      const updated = await prisma.reminder.update({
        where: { id: existing.id },
        data,
        select: { id: true, title: true, dueAt: true, recurrence: true, category: true },
      });

      return {
        reminderId: updated.id,
        title: updated.title,
        dueAt: updated.dueAt.toISOString().slice(0, 10),
        recurrence: updated.recurrence,
        category: updated.category,
        updatedFields: Object.keys(data),
      };
    }

    case "cancel_reminder": {
      const parsed = CancelReminderArgsSchema.parse(args);
      const existing = await prisma.reminder.findFirst({
        where: { id: parsed.reminderId, userId, isActive: true },
        select: { id: true, title: true },
      });
      if (!existing) {
        throw new Error("Reminder not found or unauthorized.");
      }

      await prisma.reminder.update({
        where: { id: existing.id },
        data: { isActive: false },
      });

      return { reminderId: existing.id, title: existing.title, cancelled: true };
    }

    case "tag_document": {
      const parsed = TagDocumentArgsSchema.parse(args);
      const doc = await prisma.document.findFirst({
        where: { id: parsed.documentId, ownerId: userId },
        select: { id: true, name: true },
      });
      if (!doc) {
        throw new Error("Document not found or unauthorized.");
      }

      const cleanTag = parsed.tagName.toLowerCase().trim();
      const tag = await prisma.tag.upsert({
        where: { name: cleanTag },
        create: { name: cleanTag },
        update: {},
      });

      await prisma.documentTag.upsert({
        where: {
          documentId_tagId: { documentId: doc.id, tagId: tag.id },
        },
        create: { documentId: doc.id, tagId: tag.id },
        update: {},
      });

      return { documentId: doc.id, documentName: doc.name, tag: cleanTag };
    }

    case "categorize_transaction": {
      const parsed = CategorizeTransactionArgsSchema.parse(args);
      const tx = await prisma.wealthTransaction.findFirst({
        where: { id: parsed.transactionId, account: { ownerId: userId } },
        select: { id: true, description: true },
      });
      if (!tx) {
        throw new Error("Transaction not found or unauthorized.");
      }

      const updated = await prisma.wealthTransaction.update({
        where: { id: tx.id },
        data: { category: parsed.category },
        select: { id: true, category: true },
      });

      return { transactionId: updated.id, category: updated.category };
    }

    case "approve_email_import": {
      const parsed = ApproveEmailImportArgsSchema.parse(args);
      const pending = await prisma.emailReminderImport.findFirst({
        where: { id: parsed.importId, ownerId: userId, status: "PENDING" },
      });
      if (!pending) {
        throw new Error("Pending email reminder import not found.");
      }

      const result = await prisma.$transaction(async (tx) => {
        const createdReminder = await tx.reminder.create({
          data: {
            userId,
            title: pending.title,
            description: pending.description,
            category:
              pending.category === "PAYMENT" ||
              pending.category === "SUBSCRIPTION" ||
              pending.category === "INSURANCE" ||
              pending.category === "DOCUMENT"
                ? pending.category
                : "PERSONAL",
            dueAt: pending.dueAt,
            recurrence: "NONE",
            notifyDaysBefore: [7, 1, 0],
            notifyInApp: true,
            notifyByEmail: true,
            isCompleted: false,
            isActive: true,
          },
          select: { id: true, title: true, dueAt: true },
        });

        await tx.emailReminderImport.update({
          where: { id: pending.id },
          data: {
            status: "IMPORTED",
            importedReminderId: createdReminder.id,
            importedAt: new Date(),
          },
        });

        return createdReminder;
      });

      await createAuditLog({
        userId,
        action: "EMAIL_REMINDER_IMPORT",
        metadata: {
          source: "vaulty-agent",
          importId: pending.id,
          reminderId: result.id,
        },
      });

      return {
        importId: pending.id,
        createdReminderId: result.id,
        title: result.title,
      };
    }

    case "approve_email_transaction_import": {
      const parsed = ApproveEmailTransactionImportArgsSchema.parse(args);
      const account = await prisma.wealthAccount.findFirst({
        where: { id: parsed.accountId, ownerId: userId, status: "ACTIVE" },
        select: { id: true, name: true, currency: true },
      });
      if (!account) {
        throw new Error("Wealth account not found or inactive.");
      }

      const result = await commitEmailTransactionImports(userId, [
        { candidateId: parsed.importId, accountId: parsed.accountId },
      ]);

      await createAuditLog({
        userId,
        action: "EMAIL_TRANSACTION_IMPORT",
        metadata: {
          source: "vaulty-agent",
          importId: parsed.importId,
          accountId: parsed.accountId,
          importedCount: result.importedCount,
        },
      });
      revalidateDashboardCache();

      return {
        importId: parsed.importId,
        accountId: parsed.accountId,
        accountName: account.name,
        importedCount: result.importedCount,
      };
    }

    case "approve_email_document_import": {
      const parsed = ApproveEmailDocumentImportArgsSchema.parse(args);
      if (!(await hasGoogleDriveConnection(userId))) {
        throw new Error(
          "Google Drive is not connected. Connect it in Settings before importing documents.",
        );
      }

      const result = await importEmailDocumentCandidate({
        userId,
        importId: parsed.importId,
        folderId: parsed.folderId,
      });

      await createAuditLog({
        userId,
        action: "EMAIL_DOCUMENT_IMPORT",
        metadata: {
          source: "vaulty-agent",
          importId: parsed.importId,
          documentId: result.documentId,
        },
      });
      revalidateDashboardCache();

      return {
        importId: parsed.importId,
        documentId: result.documentId,
        documentName: result.name,
      };
    }

    case "dismiss_email_import": {
      const parsed = DismissEmailImportArgsSchema.parse(args);
      const result = await dismissEmailImport(userId, parsed.kind, parsed.importId);
      if (!result.dismissed) {
        throw new Error("Pending email import not found.");
      }
      return { importId: parsed.importId, kind: parsed.kind, dismissed: true };
    }

    case "update_document": {
      const parsed = UpdateDocumentArgsSchema.parse(args);
      const access = await checkDocumentAccess(userId, parsed.documentId);
      if (!access.hasAccess) {
        throw new Error("Document not found or unauthorized.");
      }
      if (!access.isOwner) {
        throw new Error("Only the document owner can modify document properties.");
      }

      const updateData: { name?: string; folderId?: string; expiryDate?: Date | null } = {};
      if (parsed.name !== undefined) updateData.name = parsed.name;

      if (parsed.expiryDate !== undefined) {
        if (parsed.expiryDate === "null" || parsed.expiryDate === "") {
          updateData.expiryDate = null;
        } else {
          const expiry = new Date(parsed.expiryDate);
          if (Number.isNaN(expiry.getTime())) {
            throw new Error("Invalid expiryDate format (use YYYY-MM-DD).");
          }
          updateData.expiryDate = expiry;
        }
      }

      if (parsed.folderId !== undefined) {
        const folder = await prisma.folder.findFirst({
          where: { id: parsed.folderId, ownerId: userId },
          select: { id: true },
        });
        if (!folder) {
          throw new Error("Destination folder not found or not owned by the user.");
        }
        updateData.folderId = folder.id;
      }

      const hasFieldUpdates = Object.keys(updateData).length > 0;
      if (!hasFieldUpdates && parsed.tags === undefined) {
        throw new Error("No document fields provided to update.");
      }

      let tagIds: string[] = [];
      if (parsed.tags !== undefined) {
        const normalizedTags = [
          ...new Set(parsed.tags.map((t) => t.trim().toLowerCase()).filter(Boolean)),
        ];
        if (normalizedTags.length > 0) {
          const existingTags = await prisma.tag.findMany({
            where: { name: { in: normalizedTags } },
            select: { id: true, name: true },
          });
          const existingMap = new Map(existingTags.map((t) => [t.name, t.id]));
          const missingNames = normalizedTags.filter((name) => !existingMap.has(name));
          if (missingNames.length > 0) {
            await prisma.tag.createMany({
              data: missingNames.map((name) => ({ name })),
              skipDuplicates: true,
            });
            const createdTags = await prisma.tag.findMany({
              where: { name: { in: missingNames } },
              select: { id: true, name: true },
            });
            for (const t of createdTags) existingMap.set(t.name, t.id);
          }
          tagIds = normalizedTags
            .map((name) => existingMap.get(name))
            .filter((tId): tId is string => Boolean(tId));
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        if (parsed.tags !== undefined) {
          await tx.documentTag.deleteMany({ where: { documentId: parsed.documentId } });
          if (tagIds.length > 0) {
            await tx.documentTag.createMany({
              data: tagIds.map((tagId) => ({ documentId: parsed.documentId, tagId })),
              skipDuplicates: true,
            });
          }
        }
        return tx.document.update({
          where: { id: parsed.documentId },
          data: updateData,
          select: { id: true, name: true, expiryDate: true, folderId: true },
        });
      });

      return {
        documentId: updated.id,
        name: updated.name,
        expiryDate: updated.expiryDate?.toISOString().slice(0, 10) || null,
        folderId: updated.folderId,
        tagsReplaced: parsed.tags !== undefined,
        updatedFields: [...Object.keys(updateData), ...(parsed.tags !== undefined ? ["tags"] : [])],
      };
    }

    case "update_note": {
      const parsed = UpdateNoteArgsSchema.parse(args);
      const existing = await prisma.notePage.findFirst({
        where: { id: parsed.noteId, userId },
        select: { id: true, title: true },
      });
      if (!existing) {
        throw new Error("Note not found or unauthorized.");
      }

      const data: Record<string, unknown> = {};
      if (parsed.title !== undefined) data.title = parsed.title;
      if (parsed.content !== undefined) data.content = parsed.content;
      if (parsed.isPinned !== undefined) data.isPinned = parsed.isPinned;
      if (parsed.isArchived !== undefined) data.isArchived = parsed.isArchived;
      if (parsed.color !== undefined) data.color = parsed.color;
      if (parsed.todos !== undefined) {
        data.todos = parsed.todos
          ? parsed.todos.map((todo, idx) => ({
              id: todo.id || `todo-${Date.now()}-${idx}`,
              text: todo.text,
              completed: todo.completed,
            }))
          : null;
      }

      if (Object.keys(data).length === 0) {
        throw new Error("No note fields provided to update.");
      }

      const updated = await prisma.notePage.update({
        where: { id: existing.id },
        data,
        select: { id: true, title: true, isPinned: true, isArchived: true },
      });

      return {
        noteId: updated.id,
        title: updated.title,
        isPinned: updated.isPinned,
        isArchived: updated.isArchived,
        updatedFields: Object.keys(data),
      };
    }

    case "delete_note": {
      const parsed = DeleteNoteArgsSchema.parse(args);
      const existing = await prisma.notePage.findFirst({
        where: { id: parsed.noteId, userId },
        select: { id: true, title: true },
      });
      if (!existing) {
        throw new Error("Note not found or unauthorized.");
      }

      await prisma.notePage.delete({ where: { id: existing.id } });
      return { noteId: existing.id, title: existing.title, deleted: true };
    }

    case "create_wealth_account": {
      const parsed = CreateWealthAccountArgsSchema.parse(args);
      const type = normalizeWealthAccountType(parsed.type);

      if (
        parsed.currency !== undefined &&
        parsed.currency !== "" &&
        !isValidCurrency(parsed.currency)
      ) {
        throw new Error("A valid 3-letter currency code is required.");
      }
      const accountNumber = normalizeOptionalString(parsed.accountNumber);
      if (accountNumber && !isValidAccountNumber(accountNumber)) {
        throw new Error(
          "Account number must be between 4 and 34 alphanumeric characters, spaces, or hyphens.",
        );
      }
      if (parsed.tenureMonths !== undefined && !isValidTenureMonths(parsed.tenureMonths)) {
        throw new Error("Tenure months must be an integer between 1 and 1200.");
      }
      if (parsed.interestRate !== undefined && !isValidInterestRate(parsed.interestRate)) {
        throw new Error("Interest rate must be between 0 and 100 percent.");
      }

      const startDate = parseOptionalDate(parsed.startDate);
      const endDate = parseOptionalDate(parsed.endDate);
      const expiryDate = parseOptionalDate(parsed.expiryDate);
      if (parsed.startDate && !startDate) throw new Error("Invalid startDate format.");
      if (parsed.endDate && !endDate) throw new Error("Invalid endDate format.");
      if (parsed.expiryDate && !expiryDate) throw new Error("Invalid expiryDate format.");
      if (startDate && endDate && endDate.getTime() < startDate.getTime()) {
        throw new Error("End date cannot be earlier than start date.");
      }

      const dueDate = parsed.dueDate ?? null;
      const dueDateValidation = validateDueDate(dueDate, startDate);
      if (!dueDateValidation.valid) {
        throw new Error(dueDateValidation.error || "Invalid due date.");
      }

      const account = await prisma.wealthAccount.create({
        data: {
          ownerId: userId,
          name: parsed.name.trim(),
          type: type as WealthAccountType,
          status: parsed.status,
          accountNumber,
          bankName: normalizeOptionalString(parsed.bankName),
          branchName: normalizeOptionalString(parsed.branchName),
          currentBalance: (parseOptionalNumber(parsed.currentBalance) ?? 0).toFixed(2),
          currency: normalizeCurrency(parsed.currency),
          creditLimit:
            parsed.creditLimit === undefined
              ? null
              : (parseOptionalNumber(parsed.creditLimit)?.toFixed(2) ?? null),
          interestRate:
            parsed.interestRate === undefined
              ? null
              : (parseOptionalNumber(parsed.interestRate)?.toFixed(2) ?? null),
          emiAmount:
            parsed.emiAmount === undefined
              ? null
              : (parseOptionalNumber(parsed.emiAmount)?.toFixed(2) ?? null),
          maturityAmount:
            parsed.maturityAmount === undefined
              ? null
              : (parseOptionalNumber(parsed.maturityAmount)?.toFixed(2) ?? null),
          tenureMonths: parseOptionalInteger(parsed.tenureMonths),
          startDate,
          endDate,
          expiryDate,
          dueDate,
          notes: normalizeOptionalString(parsed.notes),
          category: normalizeOptionalString(parsed.category),
          tags: normalizeStringArray(parsed.tags ?? []),
        },
        select: { id: true, name: true, type: true, currency: true, currentBalance: true },
      });

      await createAuditLog({
        userId,
        action: "WEALTH_ACCOUNT_CREATE",
        metadata: {
          source: "vaulty-agent",
          accountId: account.id,
          name: account.name,
          type: account.type,
        },
      });
      revalidateDashboardCache();

      return {
        accountId: account.id,
        name: account.name,
        type: account.type,
        currency: account.currency,
        currentBalance: Number(account.currentBalance),
      };
    }
  }
}

interface ProposalEntityNames {
  reminder: string | null;
  document: string | null;
  note: string | null;
  transaction: string | null;
  account: string | null;
  importItem: string | null;
}

/**
 * Best-effort lookup of human-readable entity names so approval cards show
 * "Renew Passport" instead of raw IDs. Missing entities fall back to the ID.
 */
async function resolveProposalEntityNames(
  userId: string | undefined,
  rawArgs: Record<string, unknown>,
): Promise<ProposalEntityNames> {
  const names: ProposalEntityNames = {
    reminder: null,
    document: null,
    note: null,
    transaction: null,
    account: null,
    importItem: null,
  };
  if (!userId) return names;

  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const reminderId = str(rawArgs.reminderId);
  const documentId = str(rawArgs.documentId);
  const noteId = str(rawArgs.noteId);
  const transactionId = str(rawArgs.transactionId);
  const accountId = str(rawArgs.accountId);
  const importId = str(rawArgs.importId);
  const kind = str(rawArgs.kind);

  await Promise.all([
    reminderId
      ? prisma.reminder
          .findFirst({ where: { id: reminderId, userId }, select: { title: true } })
          .then((r) => {
            names.reminder = r?.title ?? null;
          })
      : null,
    documentId
      ? prisma.document
          .findFirst({ where: { id: documentId, ownerId: userId }, select: { name: true } })
          .then((d) => {
            names.document = d?.name ?? null;
          })
      : null,
    noteId
      ? prisma.notePage
          .findFirst({ where: { id: noteId, userId }, select: { title: true } })
          .then((n) => {
            names.note = n?.title ?? null;
          })
      : null,
    transactionId
      ? prisma.wealthTransaction
          .findFirst({
            where: { id: transactionId, account: { ownerId: userId } },
            select: { description: true },
          })
          .then((t) => {
            names.transaction = t?.description ?? null;
          })
      : null,
    accountId
      ? prisma.wealthAccount
          .findFirst({ where: { id: accountId, ownerId: userId }, select: { name: true } })
          .then((a) => {
            names.account = a?.name ?? null;
          })
      : null,
    importId
      ? (async () => {
          const importKind = kind ?? "reminder";
          if (importKind === "transaction") {
            const r = await prisma.emailTransactionImport.findFirst({
              where: { id: importId, ownerId: userId },
              select: { description: true },
            });
            names.importItem = r?.description ?? null;
          } else if (importKind === "document") {
            const r = await prisma.emailDocumentImport.findFirst({
              where: { id: importId, ownerId: userId },
              select: { documentTitle: true },
            });
            names.importItem = r?.documentTitle ?? null;
          } else {
            const r = await prisma.emailReminderImport.findFirst({
              where: { id: importId, ownerId: userId },
              select: { title: true },
            });
            names.importItem = r?.title ?? null;
          }
        })()
      : null,
  ]);

  return names;
}

export async function describeWriteProposal(
  toolName: WriteToolName,
  rawArgs: Record<string, unknown>,
  userId?: string,
): Promise<{
  title: string;
  description: string;
  args: Record<string, unknown>;
  risk: AgentActionRisk;
}> {
  const meta = WRITE_TOOL_META[toolName];
  const names = await resolveProposalEntityNames(userId, rawArgs);
  const quoted = (value: string | null, fallback: string) => (value ? `"${value}"` : fallback);

  switch (toolName) {
    case "create_reminder": {
      const parsed = CreateReminderArgsSchema.parse(rawArgs);
      return {
        title: `Reminder: ${parsed.title}`,
        description: `Schedule ${parsed.category.toLowerCase()} reminder for ${parsed.dueAt}${
          parsed.recurrence !== "NONE" ? ` (${parsed.recurrence.toLowerCase()})` : ""
        }.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "create_note_checklist": {
      const parsed = CreateNoteChecklistArgsSchema.parse(rawArgs);
      return {
        title: `Checklist Note: ${parsed.title}`,
        description: `Create pinned note with ${parsed.todos.length} action item(s).`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "create_note": {
      const parsed = CreateNoteArgsSchema.parse(rawArgs);
      return {
        title: `Note: ${parsed.title}`,
        description: `Create a Markdown note titled "${parsed.title}".`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "log_transaction": {
      const parsed = LogTransactionArgsSchema.parse(rawArgs);
      return {
        title: `Log ${parsed.type} ${parsed.amount}`,
        description: `Post a ${parsed.type.toLowerCase()} of ${parsed.amount} ("${parsed.description}") to wealth account ${quoted(names.account, parsed.accountId)} and update its balance.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "snooze_reminder": {
      const parsed = SnoozeReminderArgsSchema.parse(rawArgs);
      return {
        title: `Snooze Reminder${names.reminder ? `: ${names.reminder}` : ""} (+${parsed.days}d)`,
        description: `Move reminder ${quoted(names.reminder, parsed.reminderId)} due date forward by ${parsed.days} day(s).`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "tag_document": {
      const parsed = TagDocumentArgsSchema.parse(rawArgs);
      return {
        title: `Add Tag "#${parsed.tagName}"`,
        description: `Attach tag "${parsed.tagName}" to document ${quoted(names.document, parsed.documentId)}.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "categorize_transaction": {
      const parsed = CategorizeTransactionArgsSchema.parse(rawArgs);
      return {
        title: `Categorize Transaction -> ${parsed.category}`,
        description: `Update category of transaction ${quoted(names.transaction, parsed.transactionId)} to "${parsed.category}".`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "approve_email_import": {
      const parsed = ApproveEmailImportArgsSchema.parse(rawArgs);
      return {
        title: `Import Email Reminder`,
        description: `Convert staged email reminder ${quoted(names.importItem, parsed.importId)} into an active reminder.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "complete_reminder": {
      const parsed = CompleteReminderArgsSchema.parse(rawArgs);
      return {
        title: parsed.completed === false ? "Reopen Reminder" : "Complete Reminder",
        description: `Mark reminder ${quoted(names.reminder, parsed.reminderId)} as ${parsed.completed === false ? "not done" : "done"} (recurring reminders advance to the next occurrence).`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "update_reminder": {
      const parsed = UpdateReminderArgsSchema.parse(rawArgs);
      const fields = Object.keys(parsed).filter((k) => k !== "reminderId");
      return {
        title: `Update Reminder${names.reminder ? `: ${names.reminder}` : ""} (${fields.join(", ")})`,
        description: `Update reminder ${quoted(names.reminder, parsed.reminderId)} fields: ${fields.join(", ") || "none"}.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "cancel_reminder": {
      const parsed = CancelReminderArgsSchema.parse(rawArgs);
      return {
        title: `Cancel Reminder${names.reminder ? `: ${names.reminder}` : ""}`,
        description: `Deactivate reminder ${quoted(names.reminder, parsed.reminderId)} so it stops notifying.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "approve_email_transaction_import": {
      const parsed = ApproveEmailTransactionImportArgsSchema.parse(rawArgs);
      return {
        title: "Import Email Transaction",
        description: `Post email-discovered transaction ${quoted(names.importItem, parsed.importId)} to wealth account ${quoted(names.account, parsed.accountId)} and update its balance.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "approve_email_document_import": {
      const parsed = ApproveEmailDocumentImportArgsSchema.parse(rawArgs);
      return {
        title: "Import Email Document",
        description: `Fetch the email attachment ${quoted(names.importItem, parsed.importId)} and save it to the vault via Google Drive.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "dismiss_email_import": {
      const parsed = DismissEmailImportArgsSchema.parse(rawArgs);
      return {
        title: `Dismiss ${parsed.kind} Import`,
        description: `Mark pending ${parsed.kind} import ${quoted(names.importItem, parsed.importId)} as dismissed.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "update_document": {
      const parsed = UpdateDocumentArgsSchema.parse(rawArgs);
      const fields = [
        ...(parsed.name !== undefined ? ["name"] : []),
        ...(parsed.expiryDate !== undefined ? ["expiryDate"] : []),
        ...(parsed.folderId !== undefined ? ["folder"] : []),
        ...(parsed.tags !== undefined ? ["tags"] : []),
      ];
      return {
        title: `Update Document${parsed.name ? `: ${parsed.name}` : names.document ? `: ${names.document}` : ""}`,
        description: `Update document ${quoted(names.document, parsed.documentId)} fields: ${fields.join(", ") || "none"}.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "update_note": {
      const parsed = UpdateNoteArgsSchema.parse(rawArgs);
      const fields = Object.keys(parsed).filter((k) => k !== "noteId");
      return {
        title: `Update Note${parsed.title ? `: ${parsed.title}` : names.note ? `: ${names.note}` : ""}`,
        description: `Update note ${quoted(names.note, parsed.noteId)} fields: ${fields.join(", ") || "none"}.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "delete_note": {
      const parsed = DeleteNoteArgsSchema.parse(rawArgs);
      return {
        title: `Delete Note${names.note ? `: ${names.note}` : ""}`,
        description: `Permanently delete note ${quoted(names.note, parsed.noteId)}. This cannot be undone.`,
        args: parsed,
        risk: meta.risk,
      };
    }
    case "create_wealth_account": {
      const parsed = CreateWealthAccountArgsSchema.parse(rawArgs);
      return {
        title: `Create ${parsed.type.replace(/_/g, " ").toLowerCase()} Account: ${parsed.name}`,
        description: `Create a new ${parsed.type.replace(/_/g, " ").toLowerCase()} wealth account "${parsed.name}"${parsed.currency ? ` in ${parsed.currency}` : ""}. PINs are never set via the agent.`,
        args: parsed,
        risk: meta.risk,
      };
    }
  }
}

export async function stageOrExecuteWriteTool(params: {
  runId: string;
  userId: string;
  toolName: WriteToolName;
  rawArgs: Record<string, unknown>;
  autoApproveLowRisk: boolean;
}): Promise<AgentActionCard> {
  const proposal = await describeWriteProposal(params.toolName, params.rawArgs, params.userId);
  const shouldAutoExecute = params.autoApproveLowRisk && proposal.risk === "LOW";

  if (shouldAutoExecute) {
    try {
      const result = await runWriteToolExecution({
        toolName: params.toolName,
        args: proposal.args,
        userId: params.userId,
      });
      revalidateDashboardCache();
      const created = await prisma.agentAction.create({
        data: {
          runId: params.runId,
          userId: params.userId,
          toolName: params.toolName,
          title: proposal.title,
          description: proposal.description,
          argsJson: proposal.args as object,
          risk: proposal.risk,
          status: "EXECUTED",
          resultJson: result as object,
          executedAt: new Date(),
        },
      });
      await createAuditLog({
        userId: params.userId,
        action: "AGENT_ACTION_EXECUTED",
        metadata: {
          actionId: created.id,
          runId: params.runId,
          toolName: params.toolName,
          risk: proposal.risk,
          approvedBy: "auto",
        },
      });
      return {
        id: created.id,
        runId: created.runId,
        toolName: created.toolName,
        title: created.title,
        description: created.description,
        args: proposal.args,
        risk: created.risk,
        status: created.status,
        result,
        executedAt: created.executedAt?.toISOString() || null,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const failed = await prisma.agentAction.create({
        data: {
          runId: params.runId,
          userId: params.userId,
          toolName: params.toolName,
          title: proposal.title,
          description: proposal.description,
          argsJson: proposal.args as object,
          risk: proposal.risk,
          status: "FAILED",
          errorMessage: message,
        },
      });
      await createAuditLog({
        userId: params.userId,
        action: "AGENT_ACTION_FAILED",
        metadata: {
          actionId: failed.id,
          runId: params.runId,
          toolName: params.toolName,
          risk: proposal.risk,
          approvedBy: "auto",
          error: message.slice(0, 300),
        },
      });
      return {
        id: failed.id,
        runId: failed.runId,
        toolName: failed.toolName,
        title: failed.title,
        description: failed.description,
        args: proposal.args,
        risk: failed.risk,
        status: failed.status,
        errorMessage: failed.errorMessage,
      };
    }
  }

  const pending = await prisma.agentAction.create({
    data: {
      runId: params.runId,
      userId: params.userId,
      toolName: params.toolName,
      title: proposal.title,
      description: proposal.description,
      argsJson: proposal.args as object,
      risk: proposal.risk,
      status: "PENDING_APPROVAL",
    },
  });

  void createNotification({
    userId: params.userId,
    type: "AGENT_APPROVAL",
    title: "Vaulty Agent needs your approval",
    message: `${proposal.title} is ready for review.`,
    actionUrl: "/ai-assistant/agent",
    idempotencyKey: `agent-approval:${params.runId}`,
  }).catch(() => {});

  return {
    id: pending.id,
    runId: pending.runId,
    toolName: pending.toolName,
    title: pending.title,
    description: pending.description,
    args: proposal.args,
    risk: pending.risk,
    status: pending.status,
  };
}

export async function executeAgentActionRecord(
  actionId: string,
  userId: string,
): Promise<AgentActionCard> {
  const action = await prisma.agentAction.findFirst({
    where: { id: actionId, userId },
  });
  if (!action) {
    throw new Error("Action not found.");
  }
  if (action.status !== "PENDING_APPROVAL") {
    throw new Error(`Action is already ${action.status}.`);
  }
  if (!isWriteTool(action.toolName)) {
    throw new Error(`Unsupported action tool: ${action.toolName}`);
  }

  try {
    const result = await runWriteToolExecution({
      toolName: action.toolName,
      args: (action.argsJson as Record<string, unknown>) || {},
      userId,
    });
    revalidateDashboardCache();

    const updated = await prisma.agentAction.update({
      where: { id: action.id },
      data: {
        status: "EXECUTED",
        resultJson: result as object,
        executedAt: new Date(),
      },
    });

    const remainingPending = await prisma.agentAction.count({
      where: { runId: action.runId, status: "PENDING_APPROVAL" },
    });
    if (remainingPending === 0) {
      await prisma.agentRun.update({
        where: { id: action.runId },
        data: { status: "COMPLETED" },
      });
    }

    await createAuditLog({
      userId,
      action: "AGENT_ACTION_EXECUTED",
      metadata: {
        actionId: updated.id,
        runId: updated.runId,
        toolName: updated.toolName,
        risk: updated.risk,
        approvedBy: "user",
      },
    });

    return {
      id: updated.id,
      runId: updated.runId,
      toolName: updated.toolName,
      title: updated.title,
      description: updated.description,
      args: (updated.argsJson as Record<string, unknown>) || {},
      risk: updated.risk,
      status: updated.status,
      result,
      executedAt: updated.executedAt?.toISOString() || null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await prisma.agentAction.update({
      where: { id: action.id },
      data: { status: "FAILED", errorMessage: message },
    });

    const remainingPending = await prisma.agentAction.count({
      where: { runId: action.runId, status: "PENDING_APPROVAL" },
    });
    if (remainingPending === 0) {
      await prisma.agentRun.update({
        where: { id: action.runId },
        data: { status: "COMPLETED" },
      });
    }

    await createAuditLog({
      userId,
      action: "AGENT_ACTION_FAILED",
      metadata: {
        actionId: action.id,
        runId: action.runId,
        toolName: action.toolName,
        risk: action.risk,
        approvedBy: "user",
        error: message.slice(0, 300),
      },
    });
    throw err;
  }
}

export async function rejectAgentActionRecord(
  actionId: string,
  userId: string,
): Promise<AgentActionCard> {
  const action = await prisma.agentAction.findFirst({
    where: { id: actionId, userId },
  });
  if (!action) {
    throw new Error("Action not found.");
  }
  if (action.status !== "PENDING_APPROVAL") {
    throw new Error(`Action is already ${action.status}.`);
  }

  const updated = await prisma.agentAction.update({
    where: { id: action.id },
    data: { status: "REJECTED" },
  });

  const remainingPending = await prisma.agentAction.count({
    where: { runId: action.runId, status: "PENDING_APPROVAL" },
  });
  if (remainingPending === 0) {
    await prisma.agentRun.update({
      where: { id: action.runId },
      data: { status: "COMPLETED" },
    });
  }

  await createAuditLog({
    userId,
    action: "AGENT_ACTION_REJECTED",
    metadata: {
      actionId: updated.id,
      runId: updated.runId,
      toolName: updated.toolName,
      risk: updated.risk,
    },
  });

  return {
    id: updated.id,
    runId: updated.runId,
    toolName: updated.toolName,
    title: updated.title,
    description: updated.description,
    args: (updated.argsJson as Record<string, unknown>) || {},
    risk: updated.risk,
    status: updated.status,
  };
}
