import type { McpScope } from "./scopes";

/**
 * Maps each MCP-exposed agent tool to the scope required to call it.
 * Tools not listed here are never exposed over MCP.
 */
export const MCP_TOOL_REQUIRED_SCOPE: Record<string, McpScope> = {
  search_documents: "documents:read",
  get_expiring_items: "documents:read",
  get_wealth_summary: "wealth:read",
  query_transactions: "wealth:read",
  get_broker_holdings: "wealth:read",
  list_reminders: "reminders:read",
  search_notes: "notes:read",
  get_pending_email_imports: "email:read",
  get_family_sharing_status: "family:read",
  create_reminder: "actions:propose",
  create_note_checklist: "actions:propose",
  create_note: "actions:propose",
  log_transaction: "actions:propose",
  snooze_reminder: "actions:propose",
  tag_document: "actions:propose",
  categorize_transaction: "actions:propose",
  approve_email_import: "actions:propose",
  complete_reminder: "actions:propose",
  update_reminder: "actions:propose",
  cancel_reminder: "actions:propose",
  approve_email_transaction_import: "actions:propose",
  approve_email_document_import: "actions:propose",
  dismiss_email_import: "actions:propose",
  update_document: "actions:propose",
  update_note: "actions:propose",
  delete_note: "actions:propose",
  create_wealth_account: "actions:propose",
};

export interface McpToolCatalogEntry {
  name: string;
  /** User-facing description shown on the MCP Access page. */
  description: string;
  /** Parameter names an agent must typically supply. */
  keyParams?: string[];
}

export const MCP_TOOL_CATALOG: Record<string, McpToolCatalogEntry> = {
  search_documents: {
    name: "search_documents",
    description:
      "Hybrid semantic + keyword search across documents, OCR text, summaries, and tags.",
    keyParams: ["query"],
  },
  get_expiring_items: {
    name: "get_expiring_items",
    description: "List documents, reminders, and account dues expiring within a window.",
    keyParams: ["daysAhead"],
  },
  get_wealth_summary: {
    name: "get_wealth_summary",
    description: "Multi-currency net worth across active accounts, liabilities, and assets.",
  },
  query_transactions: {
    name: "query_transactions",
    description: "Search and filter wealth ledger transactions by account, category, or date.",
    keyParams: ["accountId", "limit"],
  },
  get_broker_holdings: {
    name: "get_broker_holdings",
    description: "Synced stock/broker holdings with P&L per currency.",
  },
  list_reminders: {
    name: "list_reminders",
    description: "List pending, overdue, and completed reminders.",
    keyParams: ["includeCompleted", "limit"],
  },
  search_notes: {
    name: "search_notes",
    description: "Search Markdown notes and checklist content.",
    keyParams: ["query"],
  },
  get_pending_email_imports: {
    name: "get_pending_email_imports",
    description:
      "Inspect Email Sync detections awaiting review (transactions, documents, reminders).",
  },
  get_family_sharing_status: {
    name: "get_family_sharing_status",
    description: "Read household sharing coverage and module permissions (never credentials).",
  },
  create_reminder: {
    name: "create_reminder",
    description: "Stage a new reminder for your approval (or auto-execute if enabled).",
    keyParams: ["title", "dueAt"],
  },
  create_note_checklist: {
    name: "create_note_checklist",
    description: "Stage a checklist note with to-do items for your approval.",
    keyParams: ["title", "todos"],
  },
  create_note: {
    name: "create_note",
    description: "Stage a plain Markdown note for your approval.",
    keyParams: ["title", "content"],
  },
  log_transaction: {
    name: "log_transaction",
    description: "Stage a wealth ledger transaction for your approval.",
    keyParams: ["accountId", "amount", "type"],
  },
  snooze_reminder: {
    name: "snooze_reminder",
    description: "Postpone a reminder by a number of days.",
    keyParams: ["reminderId", "days"],
  },
  tag_document: {
    name: "tag_document",
    description: "Add tags to an owned document.",
    keyParams: ["documentId", "tags"],
  },
  categorize_transaction: {
    name: "categorize_transaction",
    description: "Set the category on a ledger transaction.",
    keyParams: ["transactionId", "category"],
  },
  approve_email_import: {
    name: "approve_email_import",
    description: "Approve pending Email Sync detections into your vault.",
    keyParams: ["importIds"],
  },
  complete_reminder: {
    name: "complete_reminder",
    description: "Mark a reminder as completed.",
    keyParams: ["reminderId"],
  },
  update_reminder: {
    name: "update_reminder",
    description: "Edit title, due date, or category of an existing reminder.",
    keyParams: ["reminderId"],
  },
  cancel_reminder: {
    name: "cancel_reminder",
    description: "Cancel an active reminder.",
    keyParams: ["reminderId"],
  },
  approve_email_transaction_import: {
    name: "approve_email_transaction_import",
    description: "Approve a pending email-detected transaction into the ledger.",
    keyParams: ["importId"],
  },
  approve_email_document_import: {
    name: "approve_email_document_import",
    description: "Approve a pending email-detected document into your vault.",
    keyParams: ["importId"],
  },
  dismiss_email_import: {
    name: "dismiss_email_import",
    description: "Dismiss a pending Email Sync detection without importing.",
    keyParams: ["importId"],
  },
  update_document: {
    name: "update_document",
    description: "Update metadata (title, tags, folder) on an owned document.",
    keyParams: ["documentId"],
  },
  update_note: {
    name: "update_note",
    description: "Edit the title or content of an owned note.",
    keyParams: ["noteId"],
  },
  delete_note: {
    name: "delete_note",
    description: "Delete an owned note (requires confirmation).",
    keyParams: ["noteId"],
  },
  create_wealth_account: {
    name: "create_wealth_account",
    description: "Stage a new wealth/bank account for your approval.",
    keyParams: ["name", "type", "currency"],
  },
};

export function listMcpCatalogTools() {
  return Object.keys(MCP_TOOL_REQUIRED_SCOPE)
    .map((toolName) => {
      const meta = MCP_TOOL_CATALOG[toolName];
      const requiredScope = MCP_TOOL_REQUIRED_SCOPE[toolName];
      return {
        toolName,
        description: meta?.description ?? "",
        keyParams: meta?.keyParams ?? [],
        requiredScope,
        access:
          requiredScope === "actions:propose" || requiredScope === "actions:write"
            ? ("write" as const)
            : ("read" as const),
      };
    })
    .sort((a, b) => a.toolName.localeCompare(b.toolName));
}
