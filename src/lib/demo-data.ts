import type { AiStatus, DocumentStorageStatus, StorageProvider } from "@prisma/client";

import type { DashboardOverviewProps } from "@/components/dashboard/DashboardOverviewClient";
import type { CalendarEvent } from "@/components/planning-sharing/reminders/ReminderCalendarClient";
import type { AgentActionCard, AgentToolStep } from "@/lib/agent/types";
import { encryptEnvelopeWithKey, isEnvelopeEncryption } from "@/lib/envelope-crypto";
import { HOUSEHOLD_FOLDER_TEMPLATES } from "@/lib/folder-templates";
import type { McpTokenRecord } from "@/lib/mcp/scopes";
import { summarizeNoteForDashboard } from "@/lib/note-summary";
import {
  calculateWealthSummary,
  isLiabilityType,
  isPhysicalAssetType,
  withoutPin,
} from "@/lib/wealth";
import type {
  DocumentWithRelations,
  FolderWithCounts,
  User,
  WealthAccountDTO,
  WealthTransactionDTO,
} from "@/types";
import type { AppCredential, BankCredential } from "@/types/credentials";
import type { FamilyOverview } from "@/types/family";
import type { NotePageItem } from "@/types/notes";

export type DemoModuleTab =
  "overview" | "documents" | "wealth" | "credentials" | "reminders" | "notes";

export interface DemoDocument {
  id: string;
  name: string;
  folderName: string;
  mimeType: string;
  sizeLabel: string;
  expiryDaysFromNow: number | null;
  tags: string[];
  summaryMarkdown: string;
  interpretationMarkdown: string;
  extractedText: string;
  suggestedQuestions: string[];
}

export interface DemoWealthAccount {
  id: string;
  name: string;
  type: "SAVINGS_ACCOUNT" | "STOCK_PORTFOLIO" | "PPF" | "CREDIT_CARD" | "REAL_ESTATE" | "GOLD";
  institution: string;
  currency: "INR";
  balance: number;
  isLiability?: boolean;
  isPhysicalAsset?: boolean;
  dueDay?: number;
}

export interface DemoTransaction {
  id: string;
  accountId: string;
  accountName: string;
  type: "DEPOSIT" | "WITHDRAWAL" | "PAYMENT" | "PURCHASE";
  amount: number;
  description: string;
  dateLabel: string;
}

export interface DemoAppCredential {
  id: string;
  name: string;
  url: string;
  username: string;
  password: string;
  totpSecret?: string;
}

export interface DemoBankCredential {
  id: string;
  name: string;
  username: string;
  netbankPassword: string;
  upiPin: string;
}

export interface DemoReminder {
  id: string;
  title: string;
  category: "DOCUMENT" | "PAYMENT" | "INSURANCE" | "PERSONAL";
  dueDaysFromNow: number;
  recurrence: string;
  completed: boolean;
}

export interface DemoNote {
  id: string;
  title: string;
  content: string;
  isPinned: boolean;
  todos: Array<{ id: string; text: string; completed: boolean }>;
}

export const DEMO_FOLDERS = HOUSEHOLD_FOLDER_TEMPLATES.map((t) => ({
  id: t.id,
  name: t.name,
  description: t.description,
}));

export const DEMO_DOCUMENTS: DemoDocument[] = [
  {
    id: "demo-doc-passport",
    name: "Passport_Renewal_2026.pdf",
    folderName: "Identity & Travel",
    mimeType: "application/pdf",
    sizeLabel: "1.4 MB",
    expiryDaysFromNow: 18,
    tags: ["passport", "identity", "travel"],
    summaryMarkdown:
      "Indian Passport issued in Bengaluru. Validity expires in **18 days**; biometric renewal appointment recommended at least 2 weeks prior to international travel.",
    interpretationMarkdown:
      "Keep a copy of the front/back address page ready when booking flights or visas. Many countries require **at least 6 months of remaining validity** beyond travel dates.",
    extractedText:
      "REPUBLIC OF INDIA · PASSPORT NO. Z4829104 · HOLDER: AARAV MEHTA · ISSUED: 2016-12-22 · EXPIRY: +18 DAYS · PLACE OF ISSUE: BENGALURU",
    suggestedQuestions: [
      "When does my passport expire?",
      "What is my passport number and place of issue?",
    ],
  },
  {
    id: "demo-doc-health",
    name: "Family_Floater_Health_Policy.pdf",
    folderName: "Insurance & Medical",
    mimeType: "application/pdf",
    sizeLabel: "2.8 MB",
    expiryDaysFromNow: 42,
    tags: ["health", "insurance", "family"],
    summaryMarkdown:
      "Comprehensive Family Floater Policy covering 3 household members with **INR 15,00,000** sum insured, **INR 25,000** annual deductible, and cashless network hospitalization.",
    interpretationMarkdown:
      "Pre-hospitalization is covered for 60 days and post-hospitalization for 90 days. Inform the TPA desk 48 hours ahead for planned procedures, or within 24 hours for emergencies.",
    extractedText:
      "POLICY NO: HLT-2026-99412 · SUM INSURED: INR 15,00,000 · DEDUCTIBLE: INR 25,000 · NO CLAIM BONUS: 20% · TPA HELPLINE: 1800-419-0000",
    suggestedQuestions: [
      "What is the sum insured and deductible on our health policy?",
      "How quickly must we notify the TPA for an emergency?",
    ],
  },
  {
    id: "demo-doc-lease",
    name: "Indiranagar_Apartment_Lease.pdf",
    folderName: "Home & Property",
    mimeType: "application/pdf",
    sizeLabel: "980 KB",
    expiryDaysFromNow: 85,
    tags: ["lease", "housing", "rent"],
    summaryMarkdown:
      "11-month residential lease agreement at **INR 52,000/month** with a **INR 2,00,000** refundable security deposit and **60-day** written notice period.",
    interpretationMarkdown:
      "Rent is due on or before the 5th of each month. Annual renewal carries a capped 5% escalation clause unless either party gives 60 days notice.",
    extractedText:
      "MONTHLY RENT: INR 52,000 · DEPOSIT: INR 2,00,000 · NOTICE PERIOD: 60 DAYS · DUE DATE: 5TH OF EVERY MONTH · ESCALATION: 5%",
    suggestedQuestions: [
      "What is the notice period and security deposit on the lease?",
      "When is monthly rent due?",
    ],
  },
  {
    id: "demo-doc-vehicle",
    name: "Car_Comprehensive_Policy_2026.pdf",
    folderName: "Vehicle & Warranties",
    mimeType: "application/pdf",
    sizeLabel: "740 KB",
    expiryDaysFromNow: 130,
    tags: ["vehicle", "insurance"],
    summaryMarkdown:
      "Zero-depreciation comprehensive motor insurance with roadside assistance and **IDV INR 9,40,000**.",
    interpretationMarkdown:
      "Zero-depreciation add-on waives parts depreciation on up to 2 claims per policy year.",
    extractedText:
      "VEHICLE: KA-03-MN-4821 · IDV: INR 9,40,000 · ADD-ONS: ZERO DEP, ENGINE PROTECT, RSA",
    suggestedQuestions: ["What add-ons are included on the car insurance?"],
  },
  {
    id: "demo-doc-ejari",
    name: "UAE_Ejari_Dubai_Marina.pdf",
    folderName: "Home & Property",
    mimeType: "application/pdf",
    sizeLabel: "640 KB",
    expiryDaysFromNow: 24,
    tags: ["ejari", "dubai", "uae", "tenancy"],
    summaryMarkdown:
      "Bilingual Arabic/English **Dubai Land Department Ejari Contract** for Dubai Marina residence. Annual rent **AED 92,000**; expires in **24 days** (90-day RERA notice applies).",
    interpretationMarkdown:
      "Under Dubai RERA tenancy rules, renewal terms or rent adjustments require **90 days** prior notice. Coordinate DEWA account renewal once Ejari certificate is renewed.",
    extractedText:
      "عقد إيجار موحد · DUBAI LAND DEPARTMENT · EJARI NO: 12026048192 · ANNUAL RENT: AED 92,000 · EXPIRY: +24 DAYS · DEWA PREMISE: 394-01928-4",
    suggestedQuestions: [
      "When does my Dubai Ejari contract expire and what is the DEWA premise number?",
    ],
  },
];

export const DEMO_ACCOUNTS: DemoWealthAccount[] = [
  {
    id: "demo-acc-savings",
    name: "HDFC Salary Savings",
    type: "SAVINGS_ACCOUNT",
    institution: "HDFC Bank",
    currency: "INR",
    balance: 485200,
  },
  {
    id: "demo-acc-stocks",
    name: "Zerodha Equity & MF",
    type: "STOCK_PORTFOLIO",
    institution: "Zerodha",
    currency: "INR",
    balance: 1240000,
  },
  {
    id: "demo-acc-ppf",
    name: "Public Provident Fund",
    type: "PPF",
    institution: "SBI",
    currency: "INR",
    balance: 615000,
  },
  {
    id: "demo-acc-cc",
    name: "Regalia Credit Card",
    type: "CREDIT_CARD",
    institution: "HDFC Bank",
    currency: "INR",
    balance: 38400,
    isLiability: true,
    dueDay: 12,
  },
  {
    id: "demo-asset-home",
    name: "Residence · Indiranagar",
    type: "REAL_ESTATE",
    institution: "Estimated valuation",
    currency: "INR",
    balance: 11500000,
    isPhysicalAsset: true,
  },
  {
    id: "demo-asset-gold",
    name: "Sovereign Gold & Jewellery",
    type: "GOLD",
    institution: "Estimated valuation",
    currency: "INR",
    balance: 420000,
    isPhysicalAsset: true,
  },
];

export const DEMO_TRANSACTIONS: DemoTransaction[] = [
  {
    id: "demo-tx-1",
    accountId: "demo-acc-savings",
    accountName: "HDFC Salary Savings",
    type: "DEPOSIT",
    amount: 145000,
    description: "Monthly Salary Credit",
    dateLabel: "2 days ago",
  },
  {
    id: "demo-tx-2",
    accountId: "demo-acc-savings",
    accountName: "HDFC Salary Savings",
    type: "WITHDRAWAL",
    amount: 52000,
    description: "Indiranagar Apartment Rent",
    dateLabel: "4 days ago",
  },
  {
    id: "demo-tx-3",
    accountId: "demo-acc-cc",
    accountName: "Regalia Credit Card",
    type: "PURCHASE",
    amount: 14200,
    description: "Health Checkup & Pharmacy",
    dateLabel: "6 days ago",
  },
  {
    id: "demo-tx-4",
    accountId: "demo-acc-stocks",
    accountName: "Zerodha Equity & MF",
    type: "DEPOSIT",
    amount: 25000,
    description: "Nifty 50 Index SIP",
    dateLabel: "9 days ago",
  },
];

export const DEMO_APP_CREDENTIALS: DemoAppCredential[] = [
  {
    id: "demo-cred-google",
    name: "Google Workspace (Sample)",
    url: "https://accounts.google.com",
    username: "aarav.demo@example.com",
    password: "Sample-Pass-Phrase-94!",
    // Standard RFC test Base32 secret (for live sandbox TOTP demo only)
    totpSecret: "JBSWY3DPEHPK3PXP",
  },
  {
    id: "demo-cred-zerodha",
    name: "Zerodha Kite (Sample)",
    url: "https://kite.zerodha.com",
    username: "ZK9421",
    password: "Demo-Broker-Key-2026",
    totpSecret: "KRSXG5CTMVRXEZLU",
  },
  {
    id: "demo-cred-tax",
    name: "Income Tax Portal (Sample)",
    url: "https://eportal.incometax.gov.in",
    username: "ABCDE1234F",
    password: "Tax-Vault-Demo-2026!",
  },
];

export const DEMO_BANK_CREDENTIALS: DemoBankCredential[] = [
  {
    id: "demo-bank-hdfc",
    name: "HDFC NetBanking (Sample)",
    username: "84729103",
    netbankPassword: "Demo-Bank-Login#88",
    upiPin: "482910",
  },
];

export const DEMO_REMINDERS: DemoReminder[] = [
  {
    id: "demo-rem-1",
    title: "Renew Indian Passport",
    category: "DOCUMENT",
    dueDaysFromNow: 18,
    recurrence: "NONE",
    completed: false,
  },
  {
    id: "demo-rem-2",
    title: "Pay HDFC Regalia Credit Card",
    category: "PAYMENT",
    dueDaysFromNow: 6,
    recurrence: "MONTHLY",
    completed: false,
  },
  {
    id: "demo-rem-3",
    title: "Renew Family Health Floater",
    category: "INSURANCE",
    dueDaysFromNow: 42,
    recurrence: "YEARLY",
    completed: false,
  },
];

export const DEMO_NOTES: DemoNote[] = [
  {
    id: "demo-note-1",
    title: "Emergency Household Binder",
    isPinned: true,
    content: `## In Case of Emergency\n\n- **Primary Health TPA:** \`1800-419-0000\` (Policy \`HLT-2026-99412\`)\n- **Landlord Contact:** Rajesh Nair — 60-day written notice clause\n- **Spare Keys:** Stored with parents in Koramangala\n\n| Essential | Location | Owner |\n| :--- | :--- | :--- |\n| Passports | Identity & Travel folder | Aarav |\n| Health Policy | Insurance & Medical folder | Household |\n| Recovery Key | Printed offline sheet | Vaulty Settings |`,
    todos: [
      { id: "t-1", text: "Schedule passport biometric renewal appointment", completed: false },
      { id: "t-2", text: "Share Insurance & Medical folder with spouse", completed: true },
      { id: "t-3", text: "Verify offline recovery key stored safely", completed: true },
    ],
  },
];

export function answerDemoQuestion(
  selectedDocId: string | null,
  rawQuestion: string,
): { answer: string; citedDocs: Array<{ id: string; name: string }> } {
  const q = rawQuestion.toLowerCase();

  if (q.includes("passport") || q.includes("issue") || selectedDocId === "demo-doc-passport") {
    if (!q.includes("health") && !q.includes("lease") && !q.includes("car")) {
      return {
        answer:
          "Your passport (`Z4829104`, issued in Bengaluru) expires in **18 days**. Many destinations require at least 6 months of validity beyond travel dates, so scheduling a biometric renewal now is recommended.",
        citedDocs: [{ id: "demo-doc-passport", name: "Passport_Renewal_2026.pdf" }],
      };
    }
  }

  if (
    q.includes("health") ||
    q.includes("deductible") ||
    q.includes("tpa") ||
    q.includes("sum insured") ||
    selectedDocId === "demo-doc-health"
  ) {
    return {
      answer:
        "Your Family Floater policy (`HLT-2026-99412`) provides **INR 15,00,000** coverage with an **INR 25,000** annual deductible and 20% No Claim Bonus. Notify the TPA (`1800-419-0000`) 48 hours before planned admissions or within 24 hours for emergencies.",
      citedDocs: [{ id: "demo-doc-health", name: "Family_Floater_Health_Policy.pdf" }],
    };
  }

  if (
    q.includes("lease") ||
    q.includes("rent") ||
    q.includes("notice") ||
    q.includes("deposit") ||
    selectedDocId === "demo-doc-lease"
  ) {
    return {
      answer:
        "The Indiranagar apartment lease specifies **INR 52,000/month** rent due by the **5th of each month**, a **INR 2,00,000** refundable security deposit, a **60-day** written notice period, and a 5% annual renewal escalation cap.",
      citedDocs: [{ id: "demo-doc-lease", name: "Indiranagar_Apartment_Lease.pdf" }],
    };
  }

  if (
    q.includes("car") ||
    q.includes("vehicle") ||
    q.includes("add-on") ||
    selectedDocId === "demo-doc-vehicle"
  ) {
    return {
      answer:
        "Your comprehensive motor policy (`KA-03-MN-4821`, IDV **INR 9,40,000**) includes **Zero Depreciation**, **Engine Protect**, and **Roadside Assistance (RSA)**.",
      citedDocs: [{ id: "demo-doc-vehicle", name: "Car_Comprehensive_Policy_2026.pdf" }],
    };
  }

  if (
    q.includes("ejari") ||
    q.includes("dubai") ||
    q.includes("dewa") ||
    q.includes("uae") ||
    selectedDocId === "demo-doc-ejari"
  ) {
    return {
      answer:
        "Your bilingual **Dubai Ejari Tenancy Contract** (`12026048192`, annual rent **AED 92,000**) expires in **24 days**. Linked DEWA premise number: `394-01928-4`. Remember RERA's 90-day renewal notice window.",
      citedDocs: [{ id: "demo-doc-ejari", name: "UAE_Ejari_Dubai_Marina.pdf" }],
    };
  }

  return {
    answer:
      "Based on your sample vault: your **Passport** expires in 18 days, your **Dubai Ejari** expires in 24 days, and your **Health Floater** (`INR 15,00,000` cover) renews in 42 days. Ask me to run an audit, check cashflow, or draft a renewal plan.",
    citedDocs: [
      { id: "demo-doc-passport", name: "Passport_Renewal_2026.pdf" },
      { id: "demo-doc-health", name: "Family_Floater_Health_Policy.pdf" },
    ],
  };
}

// ---------------------------------------------------------------------------
// Full real-component typed mock store for `/demo`
// ---------------------------------------------------------------------------

export const DEMO_USER_ID = "demo-user-1";
export const DEMO_VAULT_ID = "demo-vault-1";

export type DemoReminderCategory =
  "DOCUMENT" | "PAYMENT" | "INSURANCE" | "SUBSCRIPTION" | "PERSONAL";
export type DemoReminderRecurrence = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

export interface DemoReminderRecord {
  id: string;
  title: string;
  description: string | null;
  category: DemoReminderCategory;
  dueAt: string;
  recurrence: DemoReminderRecurrence;
  notifyDaysBefore: number[];
  notifyInApp: boolean;
  notifyByEmail: boolean;
  isCompleted: boolean;
  documentId?: string | null;
  wealthAccountId?: string | null;
  document?: {
    id: string;
    name: string;
    mimeType: string;
    expiryDate?: string | null;
    folder?: { id: string; name: string } | null;
  } | null;
  wealthAccount?: { id: string; name: string; type: string } | null;
  createdAt: string;
}

export interface DemoChatMessageRecord {
  id: string;
  role: "user" | "assistant";
  content: string;
  citedDocuments?: Array<{ id: string; name: string }>;
  steps?: AgentToolStep[];
  actions?: AgentActionCard[];
  createdAt: string;
}

export interface DemoAgentRunRecord {
  id: string;
  missionType: string;
  goal: string;
  status: "RUNNING" | "AWAITING_APPROVAL" | "COMPLETED" | "FAILED";
  finalResponse: string | null;
  steps: AgentToolStep[];
  actions: AgentActionCard[];
  createdAt: string;
}

export interface DemoNotificationRecord {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface DemoFolderRecord {
  id: string;
  name: string;
  ownerId: string;
  parentId: string | null;
  storageProvider: StorageProvider;
  storageFolderId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DemoStore {
  user: User;
  folders: DemoFolderRecord[];
  documents: DocumentWithRelations[];
  accounts: WealthAccountDTO[];
  transactions: WealthTransactionDTO[];
  appCredentials: AppCredential[];
  bankCredentials: BankCredential[];
  credentialSearchLabels: Record<string, { name: string; username: string }>;
  reminders: DemoReminderRecord[];
  notes: NotePageItem[];
  chatSessions: Array<{ id: string; title: string; updatedAt: string }>;
  chatMessages: Record<string, DemoChatMessageRecord[]>;
  family: FamilyOverview;
  notifications: DemoNotificationRecord[];
  agentAutoApproveLowRisk: boolean;
  agentRuns: DemoAgentRunRecord[];
  agentActions: AgentActionCard[];
  mcpTokens: McpTokenRecord[];
  driveConnected: boolean;
  onboardingCompletedAt: string | null;
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 86_400_000);
}

function addDaysIso(base: Date, days: number): string {
  return addDays(base, days).toISOString();
}

export function createInitialDemoStore(now = new Date()): DemoStore {
  const user: User = {
    id: DEMO_USER_ID,
    name: "Aarav Mehta",
    email: "aarav.mehta@example.com",
    emailVerified: addDays(now, -90),
    image: null,
    defaultStorageProvider: "GOOGLE_DRIVE",
    sessionVersion: 1,
    reminderEmailsEnabled: true,
    reminderInAppEnabled: true,
    pushNotificationsEnabled: true,
    inboundEmailToken: "demo-inbound-token",
    inboundEmailSlug: "aarav-demo",
    inboundEmailEnabled: true,
    inboundAllowedSenders: ["statements@hdfcbank.net", "noreply@zerodha.com"],
    agentAutoApproveLowRisk: false,
    timezone: "Asia/Dubai",
    onboardingCompletedAt: null,
    createdAt: addDays(now, -90),
    updatedAt: addDays(now, -1),
  };

  const folders: DemoFolderRecord[] = [
    {
      id: "demo-folder-identity-travel",
      name: "Identity & Travel",
      ownerId: DEMO_USER_ID,
      parentId: null,
      storageProvider: "GOOGLE_DRIVE",
      storageFolderId: "gd-folder-identity",
      createdAt: addDays(now, -60),
      updatedAt: addDays(now, -2),
    },
    {
      id: "demo-folder-insurance-medical",
      name: "Insurance & Medical",
      ownerId: DEMO_USER_ID,
      parentId: null,
      storageProvider: "GOOGLE_DRIVE",
      storageFolderId: "gd-folder-insurance",
      createdAt: addDays(now, -58),
      updatedAt: addDays(now, -4),
    },
    {
      id: "demo-folder-home-property",
      name: "Home & Property",
      ownerId: DEMO_USER_ID,
      parentId: null,
      storageProvider: "GOOGLE_DRIVE",
      storageFolderId: "gd-folder-home",
      createdAt: addDays(now, -55),
      updatedAt: addDays(now, -6),
    },
    {
      id: "demo-folder-vehicle-warranties",
      name: "Vehicle & Warranties",
      ownerId: DEMO_USER_ID,
      parentId: null,
      storageProvider: "GOOGLE_DRIVE",
      storageFolderId: "gd-folder-vehicle",
      createdAt: addDays(now, -45),
      updatedAt: addDays(now, -9),
    },
    {
      id: "demo-folder-tax-income",
      name: "Tax & Income",
      ownerId: DEMO_USER_ID,
      parentId: null,
      storageProvider: "GOOGLE_DRIVE",
      storageFolderId: "gd-folder-tax",
      createdAt: addDays(now, -30),
      updatedAt: addDays(now, -12),
    },
  ];

  const folderByName = new Map(folders.map((f) => [f.name, f]));

  const makeTag = (
    id: string,
    name: string,
    documentId: string,
    docRef: DocumentWithRelations,
  ) => ({
    documentId,
    tagId: `tag-${id}`,
    document: docRef,
    tag: { id: `tag-${id}`, name, createdAt: addDays(now, -30) },
  });

  const rawSizeMap: Record<string, number> = {
    "demo-doc-passport": 1_420_000,
    "demo-doc-health": 2_840_000,
    "demo-doc-lease": 980_000,
    "demo-doc-vehicle": 740_000,
  };

  const documents: DocumentWithRelations[] = DEMO_DOCUMENTS.map((d, index) => {
    const folder = folderByName.get(d.folderName) ?? folders[0];
    const expiryDate = d.expiryDaysFromNow !== null ? addDays(now, d.expiryDaysFromNow) : null;
    const createdAt = addDays(now, -(index * 4 + 3));
    const docObj: DocumentWithRelations = {
      id: d.id,
      name: d.name,
      thumbnailUrl: null,
      mimeType: d.mimeType,
      sizeBytes: rawSizeMap[d.id] ?? 850_000,
      folderId: folder.id,
      ownerId: DEMO_USER_ID,
      storageProvider: "GOOGLE_DRIVE",
      storageFileId: `gd-file-${d.id}`,
      storageParentId: folder.storageFolderId,
      storageModifiedAt: createdAt,
      storageChecksum: `sha256-demo-${index + 1}`,
      storageVersion: "1",
      storageWebViewLink: null,
      storageStatus: "ACTIVE" as DocumentStorageStatus,
      googleDriveSummaryFileId: null,
      googleDriveTextFileId: null,
      googleDriveInterpretationFileId: null,
      expiryDate,
      lastOpenedAt: addDays(now, -index),
      createdAt,
      updatedAt: addDays(now, -index),
      folder: { id: folder.id, name: folder.name, parent: null },
      tags: [],
      aiProcessing: {
        id: `ai-${d.id}`,
        documentId: d.id,
        status: "COMPLETED" as AiStatus,
        extractedText: d.extractedText,
        summaryMarkdown: d.summaryMarkdown,
        interpretationMarkdown: d.interpretationMarkdown,
        extractedMetadata: expiryDate
          ? {
              dates: [
                {
                  label: "Expiry / Renewal Date",
                  date: expiryDate.toISOString().slice(0, 10),
                  confidence: "HIGH",
                },
              ],
            }
          : {},
        processedAt: createdAt,
      },
      owner: {
        id: DEMO_USER_ID,
        name: user.name,
        email: user.email,
        image: null,
      },
      wealthAccounts: [],
      wealthTransactions: [],
      reminders: [],
      shareLinks: [],
    };
    docObj.tags = d.tags.map((tagName, tIdx) => makeTag(`${d.id}-${tIdx}`, tagName, d.id, docObj));
    return docObj;
  });

  // Add one extra Tax & Income document so that folder is populated too
  const taxFolder = folderByName.get("Tax & Income") ?? folders[0];
  const taxDocCreated = addDays(now, -16);
  const taxDoc: DocumentWithRelations = {
    id: "demo-doc-itr",
    name: "AY2026_27_ITR_Acknowledgement.pdf",
    thumbnailUrl: null,
    mimeType: "application/pdf",
    sizeBytes: 620_000,
    folderId: taxFolder.id,
    ownerId: DEMO_USER_ID,
    storageProvider: "GOOGLE_DRIVE",
    storageFileId: "gd-file-demo-doc-itr",
    storageParentId: taxFolder.storageFolderId,
    storageModifiedAt: taxDocCreated,
    storageChecksum: "sha256-demo-itr",
    storageVersion: "1",
    storageWebViewLink: null,
    storageStatus: "ACTIVE",
    googleDriveSummaryFileId: null,
    googleDriveTextFileId: null,
    googleDriveInterpretationFileId: null,
    expiryDate: null,
    lastOpenedAt: addDays(now, -5),
    createdAt: taxDocCreated,
    updatedAt: taxDocCreated,
    folder: { id: taxFolder.id, name: taxFolder.name, parent: null },
    tags: [],
    aiProcessing: {
      id: "ai-demo-doc-itr",
      documentId: "demo-doc-itr",
      status: "COMPLETED",
      extractedText:
        "ITR-V ACKNOWLEDGEMENT · PAN: ABCDE1234F · ASSESSMENT YEAR: 2026-27 · VERIFIED ELECTRONICALLY",
      summaryMarkdown:
        "Verified ITR-V acknowledgement for **AY 2026-27** covering salary income, capital gains, and Section 80C PPF deductions.",
      interpretationMarkdown:
        "Retain verified ITR acknowledgements for at least **6 assessment years** for visa, home loan, and tax scrutiny reference.",
      extractedMetadata: {},
      processedAt: taxDocCreated,
    },
    owner: { id: DEMO_USER_ID, name: user.name, email: user.email, image: null },
    wealthAccounts: [],
    wealthTransactions: [],
    reminders: [],
    shareLinks: [],
  };
  documents.push(taxDoc);

  const rawTransactions: WealthTransactionDTO[] = [
    {
      id: "demo-tx-1",
      accountId: "demo-acc-savings",
      type: "DEPOSIT",
      amount: 145000,
      currency: "INR",
      description: "Monthly Salary Credit",
      date: addDaysIso(now, -2),
      balanceAfter: 485200,
      category: "Income",
      account: { id: "demo-acc-savings", name: "HDFC Salary Savings", type: "SAVINGS_ACCOUNT" },
    },
    {
      id: "demo-tx-2",
      accountId: "demo-acc-savings",
      type: "WITHDRAWAL",
      amount: 52000,
      currency: "INR",
      description: "Indiranagar Apartment Rent",
      date: addDaysIso(now, -4),
      balanceAfter: 340200,
      category: "Housing",
      documentId: "demo-doc-lease",
      document: {
        id: "demo-doc-lease",
        name: "Indiranagar_Apartment_Lease.pdf",
        mimeType: "application/pdf",
        folder: { id: "demo-folder-home-property", name: "Home & Property" },
      },
      account: { id: "demo-acc-savings", name: "HDFC Salary Savings", type: "SAVINGS_ACCOUNT" },
    },
    {
      id: "demo-tx-3",
      accountId: "demo-acc-cc",
      type: "PURCHASE",
      amount: 14200,
      currency: "INR",
      description: "Health Checkup & Pharmacy",
      date: addDaysIso(now, -6),
      balanceAfter: 38400,
      category: "Medical",
      account: { id: "demo-acc-cc", name: "Regalia Credit Card", type: "CREDIT_CARD" },
    },
    {
      id: "demo-tx-4",
      accountId: "demo-acc-stocks",
      type: "DEPOSIT",
      amount: 25000,
      currency: "INR",
      description: "Nifty 50 Index SIP",
      date: addDaysIso(now, -9),
      balanceAfter: 1240000,
      category: "Investment",
      account: { id: "demo-acc-stocks", name: "Zerodha Equity & MF", type: "STOCK_PORTFOLIO" },
    },
  ];

  const accounts: WealthAccountDTO[] = DEMO_ACCOUNTS.map((acc) => {
    const accountTxs = rawTransactions.filter((t) => t.accountId === acc.id);
    return {
      id: acc.id,
      name: acc.name,
      type: acc.type,
      status: "ACTIVE",
      bankName: acc.institution,
      provider: acc.institution,
      accountNumber:
        acc.id === "demo-acc-savings"
          ? "XXXX 9103"
          : acc.id === "demo-acc-cc"
            ? "XXXX 4820"
            : acc.id === "demo-acc-ppf"
              ? "PPF 7841"
              : null,
      currentBalance: acc.balance,
      currency: acc.currency,
      creditLimit: acc.type === "CREDIT_CARD" ? 300000 : null,
      dueDate: acc.dueDay ?? null,
      interestRate: acc.type === "PPF" ? 7.1 : acc.type === "SAVINGS_ACCOUNT" ? 3.5 : null,
      category: acc.isPhysicalAsset ? "Physical Asset" : acc.isLiability ? "Credit" : "Core",
      tags: acc.isPhysicalAsset ? ["estimated"] : [],
      paymentNotifyDaysBefore: acc.type === "CREDIT_CARD" ? [7, 3, 1, 0] : [],
      expiryNotifyDaysBefore: [7, 0],
      createdAt: addDaysIso(now, -60),
      updatedAt: addDaysIso(now, -2),
      transactions: accountTxs,
      linkedDocuments:
        acc.id === "demo-acc-savings"
          ? [
              {
                id: "link-lease-sav",
                accountId: acc.id,
                documentId: "demo-doc-lease",
                document: {
                  id: "demo-doc-lease",
                  name: "Indiranagar_Apartment_Lease.pdf",
                  mimeType: "application/pdf",
                  folder: { id: "demo-folder-home-property", name: "Home & Property" },
                },
              },
            ]
          : [],
      reminders: [],
      _count: { transactions: accountTxs.length },
    };
  });

  const appCredentials: AppCredential[] = DEMO_APP_CREDENTIALS.map((cred, index) => ({
    id: cred.id,
    vaultId: DEMO_VAULT_ID,
    type: "APP",
    name: cred.name,
    username: cred.username,
    url: cred.url,
    password: cred.password,
    totpSecret: cred.totpSecret ?? null,
    isFavorite: index === 0,
    icon: index === 1 ? "ShieldCheck" : "Globe",
    iconColor: null,
    createdAt: addDaysIso(now, -50),
    updatedAt: addDaysIso(now, -3),
    lastAccessedAt: addDaysIso(now, -1),
  }));

  const bankCredentials: BankCredential[] = DEMO_BANK_CREDENTIALS.map((cred) => ({
    id: cred.id,
    vaultId: DEMO_VAULT_ID,
    type: "BANK",
    name: cred.name,
    username: cred.username,
    netbankPassword: cred.netbankPassword,
    upiPin: cred.upiPin,
    atmPin: "4821",
    isFavorite: true,
    icon: "Building2",
    iconColor: null,
    createdAt: addDaysIso(now, -48),
    updatedAt: addDaysIso(now, -5),
    lastAccessedAt: addDaysIso(now, -2),
  }));

  const reminders: DemoReminderRecord[] = DEMO_REMINDERS.map((r, index) => ({
    id: r.id,
    title: r.title,
    description:
      index === 0
        ? "Extracted from Passport_Renewal_2026.pdf. Book PSK biometric slot 2 weeks before expiry."
        : index === 1
          ? "Auto-debit statement reminder for HDFC Regalia ending 4820."
          : "Family Floater Policy HLT-2026-99412 annual renewal.",
    category: r.category,
    dueAt: addDaysIso(now, r.dueDaysFromNow),
    recurrence: r.recurrence as DemoReminderRecurrence,
    notifyDaysBefore: [7, 3, 1],
    notifyInApp: true,
    notifyByEmail: true,
    isCompleted: r.completed,
    documentId: index === 0 ? "demo-doc-passport" : index === 2 ? "demo-doc-health" : null,
    wealthAccountId: index === 1 ? "demo-acc-cc" : null,
    document:
      index === 0
        ? {
            id: "demo-doc-passport",
            name: "Passport_Renewal_2026.pdf",
            mimeType: "application/pdf",
            folder: { id: "demo-folder-identity-travel", name: "Identity & Travel" },
          }
        : index === 2
          ? {
              id: "demo-doc-health",
              name: "Family_Floater_Health_Policy.pdf",
              mimeType: "application/pdf",
              folder: { id: "demo-folder-insurance-medical", name: "Insurance & Medical" },
            }
          : null,
    wealthAccount:
      index === 1 ? { id: "demo-acc-cc", name: "Regalia Credit Card", type: "CREDIT_CARD" } : null,
    createdAt: addDaysIso(now, -20),
  }));

  const notes: NotePageItem[] = [
    ...DEMO_NOTES.map((n, index) => ({
      id: n.id,
      userId: DEMO_USER_ID,
      title: n.title,
      content: n.content,
      todos: n.todos,
      images: [],
      color: "brand",
      isPinned: n.isPinned,
      isArchived: false,
      createdAt: addDaysIso(now, -18 + index),
      updatedAt: addDaysIso(now, -1),
    })),
    {
      id: "demo-note-2",
      userId: DEMO_USER_ID,
      title: "FY 2026-27 Tax & Investment Plan",
      content: `## Section 80C & Long-Term Goals\n\n- **PPF Contribution:** INR 1,50,000 before March 31\n- **Health Insurance (80D):** INR 25,000 family floater + INR 50,000 parents\n- **Nifty 50 Index SIP:** INR 25,000 monthly auto-mandate via Zerodha`,
      todos: [
        { id: "t-tax-1", text: "Download Form 26AS & AIS summary", completed: true },
        { id: "t-tax-2", text: "Transfer remaining INR 35,000 to SBI PPF", completed: false },
      ],
      images: [],
      color: null,
      isPinned: false,
      isArchived: false,
      createdAt: addDaysIso(now, -12),
      updatedAt: addDaysIso(now, -3),
    },
  ];

  const chatSessionId = "demo-chat-1";
  const chatSessions = [
    {
      id: chatSessionId,
      title: "Passport renewal & health policy details",
      updatedAt: addDaysIso(now, -1),
    },
  ];

  const initialQuestion = "What is the sum insured and deductible on our health policy?";
  const initialReply = answerDemoQuestion("demo-doc-health", initialQuestion);
  const chatMessages: Record<string, DemoChatMessageRecord[]> = {
    [chatSessionId]: [
      {
        id: "demo-msg-1",
        role: "user",
        content: initialQuestion,
        createdAt: addDaysIso(now, -1),
      },
      {
        id: "demo-msg-2",
        role: "assistant",
        content: initialReply.answer,
        citedDocuments: initialReply.citedDocs,
        createdAt: addDaysIso(now, -1),
      },
    ],
  };

  const family: FamilyOverview = {
    email: user.email,
    hasVault: true,
    hasFamilyKey: true,
    ownedMemberships: [
      {
        id: "demo-fam-member-1",
        ownerId: DEMO_USER_ID,
        memberId: "demo-user-priya",
        shareDocuments: true,
        shareWealth: true,
        shareCredentials: false,
        shareReminders: true,
        shareNotes: true,
        shareEmails: false,
        hasCredentialKey: false,
        hasFamilyPublicKey: true,
        createdAt: addDaysIso(now, -40),
        updatedAt: addDaysIso(now, -10),
        member: {
          id: "demo-user-priya",
          name: "Priya Mehta",
          email: "priya.mehta@example.com",
          image: null,
        },
      },
    ],
    sentInvitations: [
      {
        id: "demo-fam-invite-1",
        email: "rohan.mehta@example.com",
        status: "PENDING",
        shareDocuments: true,
        shareWealth: false,
        shareCredentials: false,
        shareReminders: true,
        shareNotes: true,
        shareEmails: false,
        expiresAt: addDaysIso(now, 7),
        respondedAt: null,
        createdAt: addDaysIso(now, -2),
        inviteUrl: null,
      },
    ],
    receivedMemberships: [],
    receivedInvitations: [],
  };

  const notifications: DemoNotificationRecord[] = [
    {
      id: "demo-notif-1",
      type: "DOCUMENT_EXPIRING",
      title: "Passport expiring in 18 days",
      message: "Passport_Renewal_2026.pdf expires soon. Schedule your renewal slot.",
      link: "/my-vault/documents/demo-doc-passport",
      isRead: false,
      createdAt: addDaysIso(now, -1),
    },
    {
      id: "demo-notif-2",
      type: "PAYMENT_DUE",
      title: "Regalia Credit Card due in 6 days",
      message: "Current statement balance INR 38,400 due on day 12.",
      link: "/my-vault/wealth/accounts/demo-acc-cc",
      isRead: false,
      createdAt: addDaysIso(now, -2),
    },
    {
      id: "demo-notif-3",
      type: "AI_COMPLETE",
      title: "AI analysis finished for 5 documents",
      message: "OCR text, plain-language summaries, and key dates are ready for search & Q&A.",
      link: "/ai-assistant/chat",
      isRead: true,
      createdAt: addDaysIso(now, -4),
    },
  ];

  const credentialSearchLabels: Record<string, { name: string; username: string }> = {};
  for (const c of [...appCredentials, ...bankCredentials]) {
    credentialSearchLabels[c.id] = { name: c.name, username: c.username };
  }

  const initialAgentAction: AgentActionCard = {
    id: "demo-action-ejari",
    runId: "demo-run-initial",
    toolName: "create_reminder",
    title: "Reminder: Renew Dubai Ejari & DEWA",
    description:
      "UAE_Ejari_Dubai_Marina.pdf expires in 24 days. Schedule a follow-up reminder 14 days before expiry.",
    args: {
      title: "Renew Dubai Ejari & DEWA",
      description: "Ejari 12026048192 · DEWA Premise 394-01928-4",
      category: "DOCUMENT",
      dueAt: addDaysIso(now, 10).slice(0, 10),
      documentId: "demo-doc-ejari",
    },
    risk: "LOW",
    status: "PENDING_APPROVAL",
  };

  const initialAgentRun: DemoAgentRunRecord = {
    id: "demo-run-initial",
    missionType: "life_admin_audit",
    goal: "Overnight 30-Day Life-Admin Audit",
    status: "AWAITING_APPROVAL",
    finalResponse:
      "Detected **2 urgent expiries** (`Passport_Renewal_2026.pdf` in 18 days, `UAE_Ejari_Dubai_Marina.pdf` in 24 days) and **1 credit card due** (`Regalia Credit Card`, covered by liquid savings).",
    steps: [
      {
        id: "demo-step-1",
        toolName: "get_expiring_items",
        label: "Scan Expiring Documents & Dues",
        kind: "read",
        status: "completed",
        summary: "Found Passport (18d), Ejari (24d), and Regalia Card due on day 12",
        durationMs: 42,
      },
      {
        id: "demo-step-2",
        toolName: "get_wealth_summary",
        label: "Check Multi-Currency Liquidity",
        kind: "read",
        status: "completed",
        summary: "Liquid savings INR 4,85,200 covers card liability INR 38,400",
        durationMs: 28,
      },
    ],
    actions: [initialAgentAction],
    createdAt: addDaysIso(now, -1),
  };

  return {
    user,
    folders,
    documents,
    accounts,
    transactions: rawTransactions,
    appCredentials,
    bankCredentials,
    credentialSearchLabels,
    reminders,
    notes,
    chatSessions,
    chatMessages,
    family,
    notifications,
    agentAutoApproveLowRisk: false,
    agentRuns: [initialAgentRun],
    agentActions: [initialAgentAction],
    mcpTokens: [
      {
        id: "demo-mcp-1",
        name: "Claude Desktop (Sandbox)",
        tokenPrefix: "vlt_mcp_demo94",
        scopes: ["documents:read", "wealth:read", "reminders:read", "actions:propose"],
        expiresAt: addDaysIso(now, 85),
        lastUsedAt: addDaysIso(now, -1),
        lastUsedIp: "127.0.0.1",
        revokedAt: null,
        createdAt: addDaysIso(now, -5),
      },
    ],
    driveConnected: true,
    onboardingCompletedAt: null,
  };
}

async function encryptFieldIfPlain(value: string | null | undefined, key: CryptoKey) {
  if (!value || isEnvelopeEncryption(value)) return value ?? null;
  const envelope = await encryptEnvelopeWithKey(value, key);
  return JSON.stringify(envelope);
}

/**
 * Encrypt demo credential fields with the active browser sandbox CryptoKey
 * so PasswordCard/PasswordForm exercise real AES-256-GCM envelope decryption.
 */
export async function encryptDemoStoreCredentials(
  store: DemoStore,
  key: CryptoKey,
): Promise<DemoStore> {
  const encryptApp = async (cred: AppCredential): Promise<AppCredential> => ({
    ...cred,
    name: (await encryptFieldIfPlain(cred.name, key)) || cred.name,
    username: (await encryptFieldIfPlain(cred.username, key)) || cred.username,
    url: await encryptFieldIfPlain(cred.url, key),
    password: await encryptFieldIfPlain(cred.password, key),
    totpSecret: await encryptFieldIfPlain(cred.totpSecret, key),
  });

  const encryptBank = async (cred: BankCredential): Promise<BankCredential> => ({
    ...cred,
    name: (await encryptFieldIfPlain(cred.name, key)) || cred.name,
    username: (await encryptFieldIfPlain(cred.username, key)) || cred.username,
    netbankPassword: await encryptFieldIfPlain(cred.netbankPassword, key),
    upiPin: await encryptFieldIfPlain(cred.upiPin, key),
    atmPin: await encryptFieldIfPlain(cred.atmPin, key),
    mobileAppPin: await encryptFieldIfPlain(cred.mobileAppPin, key),
    mobileTransactionPin: await encryptFieldIfPlain(cred.mobileTransactionPin, key),
    totpSecret: await encryptFieldIfPlain(cred.totpSecret, key),
  });

  const [appCredentials, bankCredentials] = await Promise.all([
    Promise.all(store.appCredentials.map(encryptApp)),
    Promise.all(store.bankCredentials.map(encryptBank)),
  ]);

  return {
    ...store,
    appCredentials,
    bankCredentials,
  };
}

export function buildFoldersWithCounts(store: DemoStore): FolderWithCounts[] {
  return store.folders.map((folder) => {
    const folderDocs = store.documents.filter((d) => d.folderId === folder.id);
    const childFolders = store.folders.filter((f) => f.parentId === folder.id);
    return {
      ...folder,
      _count: {
        documents: folderDocs.length,
        children: childFolders.length,
      },
      documents: folderDocs,
      children: [],
      shares: [],
      owner: {
        id: store.user.id,
        name: store.user.name,
        email: store.user.email,
      },
    };
  });
}

export function buildWealthSummaryAndBreakdown(store: DemoStore) {
  const activeAccounts = store.accounts.filter((acc) => acc.status === "ACTIVE");
  const result = calculateWealthSummary(
    activeAccounts.map((acc) => ({
      type: acc.type,
      currentBalance: acc.currentBalance,
      currency: acc.currency,
      category: acc.category,
    })),
  );

  return {
    summary: {
      ...result.summary,
      currency: result.currency,
    },
    breakdown: result.breakdown,
    accounts: store.accounts.map((acc) => withoutPin(acc)),
  };
}

export function buildDashboardProps(store: DemoStore): DashboardOverviewProps {
  const { summary } = buildWealthSummaryAndBreakdown(store);
  const now = Date.now();
  const in30Days = now + 30 * 86_400_000;

  const expiringDocs = store.documents
    .filter((doc) => doc.expiryDate && new Date(doc.expiryDate).getTime() <= now + 90 * 86_400_000)
    .sort(
      (a, b) =>
        (a.expiryDate ? new Date(a.expiryDate).getTime() : Number.MAX_SAFE_INTEGER) -
        (b.expiryDate ? new Date(b.expiryDate).getTime() : Number.MAX_SAFE_INTEGER),
    )
    .slice(0, 6)
    .map((doc) => ({
      id: doc.id,
      name: doc.name,
      expiryDate: doc.expiryDate ? new Date(doc.expiryDate).toISOString() : null,
      folder: doc.folder ? { id: doc.folder.id, name: doc.folder.name } : null,
    }));

  const recentDocs = [...store.documents]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 6)
    .map((doc) => ({
      id: doc.id,
      name: doc.name,
      createdAt: new Date(doc.createdAt).toISOString(),
      folder: doc.folder ? { id: doc.folder.id, name: doc.folder.name } : null,
    }));

  const activeReminders = store.reminders.filter((r) => !r.isCompleted);
  const dueSoonReminders = activeReminders
    .filter((r) => new Date(r.dueAt).getTime() <= in30Days)
    .slice(0, 6)
    .map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      dueAt: r.dueAt,
      recurrence: r.recurrence,
    }));

  const wealthReminders = store.accounts
    .filter((acc) => acc.status === "ACTIVE" && acc.dueDate)
    .map((acc) => ({
      accountId: acc.id,
      accountName: acc.name,
      type: acc.type,
      reminderType: "PAYMENT_DUE",
      dueDate: acc.dueDate ?? null,
    }));

  const authenticatorCount = [...store.appCredentials, ...store.bankCredentials].filter((c) =>
    Boolean(c.totpSecret),
  ).length;
  const favoriteCount = [...store.appCredentials, ...store.bankCredentials].filter(
    (c) => c.isFavorite,
  ).length;

  const activeNotes = store.notes.filter((n) => !n.isArchived);
  const recentNotes = [...activeNotes]
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    })
    .slice(0, 3)
    .map((n) => summarizeNoteForDashboard(n));

  return {
    user: {
      ...store.user,
      onboardingCompletedAt: store.onboardingCompletedAt
        ? new Date(store.onboardingCompletedAt)
        : null,
    },
    customReminders: dueSoonReminders,
    documents: {
      total: store.documents.length,
      folders: store.folders.length,
      aiSummaries: store.documents.filter((d) => d.aiProcessing?.status === "COMPLETED").length,
      recent: recentDocs,
      expiring: expiringDocs,
    },
    credentials: {
      hasVault: true,
      hasAppLock: false,
      appCount: store.appCredentials.length,
      bankCount: store.bankCredentials.length,
      authenticatorCount,
      favoriteCount,
      sharedCount: 0,
    },
    wealth: {
      summary: {
        totalAssets: summary.totalAssets,
        totalLiabilities: summary.totalLiabilities,
        netWorth: summary.netWorth,
        accountCount: summary.accountCount,
        currency: summary.currency,
        currencyTotals: summary.currencyTotals.map((c) => ({
          currency: c.currency,
          totalAssets: c.totalAssets,
          totalLiabilities: c.totalLiabilities,
          netWorth: c.netWorth,
          accountCount: c.accountCount,
        })),
      },
      accounts: store.accounts
        .filter((acc) => acc.status === "ACTIVE" && !isPhysicalAssetType(acc.type))
        .slice(0, 5)
        .map((acc) => ({
          id: acc.id,
          name: acc.name,
          type: acc.type,
          status: acc.status,
          currentBalance: acc.currentBalance,
          currency: acc.currency,
        })),
      reminders: wealthReminders,
    },
    notes: {
      total: activeNotes.length,
      pinnedCount: activeNotes.filter((n) => n.isPinned).length,
      recent: recentNotes,
    },
    initialDriveConnected: store.driveConnected,
    readiness: {
      onboardingCompletedAt: store.onboardingCompletedAt,
      hasRecovery: true,
      totalReminders: store.reminders.length,
      familyCount: store.family.ownedMemberships.length + store.family.sentInvitations.length,
    },
  };
}

export function buildDocumentsOverviewProps(store: DemoStore) {
  const folders = buildFoldersWithCounts(store);
  const now = Date.now();

  const recentDocuments = [...store.documents]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 8);

  const expiringDocuments = store.documents
    .filter((d) => d.expiryDate && new Date(d.expiryDate).getTime() <= now + 90 * 86_400_000)
    .map((d) => ({
      id: d.id,
      name: d.name,
      expiryDate: new Date(d.expiryDate!).toISOString(),
      folder: d.folder ? { id: d.folder.id, name: d.folder.name } : null,
    }));

  const aiProcessed = store.documents.filter((d) => d.aiProcessing?.status === "COMPLETED").length;

  return {
    recentDocuments,
    myFolders: folders,
    sharedFolders: [] as FolderWithCounts[],
    expiringDocuments,
    stats: {
      totalFolders: folders.length,
      totalDocuments: store.documents.length,
      aiSummaries: aiProcessed,
      aiProcessed,
      aiQueued: 0,
      aiProcessing: 0,
      aiFailed: 0,
      aiUnprocessed: Math.max(0, store.documents.length - aiProcessed),
    },
    initialDriveConnected: store.driveConnected,
  };
}

export function buildCalendarEvents(store: DemoStore): CalendarEvent[] {
  const events: CalendarEvent[] = [];

  for (const r of store.reminders) {
    events.push({
      id: r.id,
      type: "REMINDER",
      title: r.title,
      date: r.dueAt.slice(0, 10),
      category: r.category,
      isCompleted: r.isCompleted,
    });
  }

  for (const doc of store.documents) {
    if (doc.expiryDate) {
      events.push({
        id: `exp-${doc.id}`,
        type: "DOCUMENT_EXPIRY",
        title: `${doc.name} expires`,
        date: new Date(doc.expiryDate).toISOString().slice(0, 10),
        link: `/my-vault/documents/${doc.id}`,
      });
    }
  }

  const now = new Date();
  for (const acc of store.accounts) {
    if (acc.status === "ACTIVE" && isLiabilityType(acc.type) && acc.dueDate) {
      const due = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), acc.dueDate));
      events.push({
        id: `cc-${acc.id}`,
        type: "CREDIT_CARD_DUE",
        title: `${acc.name} due`,
        date: due.toISOString().slice(0, 10),
        link: `/my-vault/wealth/accounts/${acc.id}`,
      });
    }
  }

  return events;
}
