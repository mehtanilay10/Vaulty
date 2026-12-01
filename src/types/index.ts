import type {
  User,
  Document,
  Folder,
  AiProcessing,
  AiJob,
  Tag,
  StorageConnection,
  SyncEvent,
  ChatSession,
  ShareLink,
} from "@prisma/client";

export type {
  User,
  Document,
  Folder,
  AiProcessing,
  AiJob,
  Tag,
  StorageConnection,
  SyncEvent,
  ChatSession,
  ShareLink,
};

export interface LinkedDocumentDTO {
  id: string;
  name: string;
  mimeType: string;
  expiryDate?: string | Date | null;
  folder?: { id: string; name: string } | null;
}

export interface LinkedReminderDTO {
  id: string;
  title: string;
  category: string;
  dueAt: string | Date;
  isCompleted: boolean;
}

export interface WealthAccountDocumentDTO {
  id: string;
  accountId: string;
  documentId: string;
  createdAt?: string | Date;
  document: LinkedDocumentDTO;
}

export interface DocumentWithRelations extends Document {
  folder?: {
    id: string;
    name: string;
    parent?: { id: string; name: string } | null;
  } | null;
  tags: (DocumentTag & { tag: Tag })[];
  aiProcessing?: Partial<AiProcessing> | null;
  shareLinks?: { id: string }[];
  owner?: {
    id: string;
    name: string | null;
    email?: string | null;
    image: string | null;
  } | null;
  wealthAccounts?: {
    id: string;
    accountId: string;
    documentId: string;
    account: {
      id: string;
      name: string;
      type: string;
      currency: string;
      currentBalance: number | string;
    };
  }[];
  wealthTransactions?: {
    id: string;
    accountId: string;
    type: string;
    amount: number | string;
    currency: string;
    description: string;
    date: string | Date;
    account: { id: string; name: string };
  }[];
  reminders?: LinkedReminderDTO[];
}

export interface DocumentTag {
  documentId: string;
  tagId: string;
  document: Document;
  tag: Tag;
}

export interface FolderWithCounts extends Folder {
  _count?: {
    documents: number;
    children: number;
  };
  shares?: FolderShare[];
  children?: FolderWithCounts[];
  documents?: DocumentWithRelations[];
  owner?: {
    id: string;
    name: string | null;
    email: string | null;
  } | null;
}

export interface FolderShare {
  id: string;
  permission: string;
  sharedWith: {
    id: string;
    name: string | null;
    email: string | null;
    image: string | null;
  };
}

export interface AiProcessingWithDocument extends AiProcessing {
  document: Document;
}

export interface SyncEventWithDocument extends SyncEvent {
  document?: {
    id: string;
    name: string;
  } | null;
  folder?: {
    id: string;
    name: string;
  } | null;
}

export interface StatsResponse {
  totalFolders: number;
  totalDocuments: number;
  aiProcessed: number;
  aiQueued: number;
  aiProcessing: number;
  aiFailed: number;
  aiUnprocessed: number;
  worker?: {
    queued: number;
    processing: number;
    failed: number;
    retrying: number;
    oldestQueuedAt: string | null;
    avgProcessingTimeSeconds: number;
    successRate: number;
  };
}

export interface SyncStats {
  synced: number;
  failed: number;
  pending: number;
}

export interface WealthAccountDTO {
  id: string;
  name: string;
  type: string;
  status: string;
  accountNumber?: string | null;
  bankName?: string | null;
  branchName?: string | null;
  currentBalance: number | string;
  currency: string;
  creditLimit?: number | string | null;
  billingCycle?: string | null;
  dueDate?: number | null;
  isin?: string | null;
  broker?: string | null;
  dematAccount?: string | null;
  loanType?: string | null;
  interestRate?: number | string | null;
  emiAmount?: number | string | null;
  tenureMonths?: number | null;
  startDate?: string | Date | null;
  endDate?: string | Date | null;
  maturityAmount?: number | string | null;
  provider?: string | null;
  expiryDate?: string | Date | null;
  pin?: string | null;
  notes?: string | null;
  category?: string | null;
  tags?: string[];
  paymentNotifyDaysBefore?: number[];
  expiryNotifyDaysBefore?: number[];
  createdAt?: string | Date;
  updatedAt?: string | Date;
  holdingsLastSyncedAt?: string | Date | null;
  holdings?: BrokerHoldingDTO[];
  transactions?: WealthTransactionDTO[];
  linkedDocuments?: WealthAccountDocumentDTO[];
  reminders?: LinkedReminderDTO[];
  _count?: {
    transactions: number;
  };
}

export interface BrokerHoldingDTO {
  id: string;
  accountId: string;
  connectionId: string;
  assetClass: "EQUITY" | "MUTUAL_FUND";
  symbol: string;
  isin?: string | null;
  exchange: string;
  instrumentName: string;
  folio?: string | null;
  quantity: number | string;
  t1Quantity: number | string;
  averagePrice: number | string;
  lastPrice: number | string;
  investedValue: number | string;
  currentValue: number | string;
  pnl: number | string;
  dayChange?: number | string | null;
  dayChangePct?: number | string | null;
  lastSyncedAt: string | Date;
}

export interface BrokerConnectionDTO {
  id: string;
  label: string;
  provider: "ZERODHA" | "UPSTOX";
  authMode: "OAUTH_DAILY" | "ANALYTICS_TOKEN";
  status: "CONNECTED" | "RECONNECT_REQUIRED" | "DISCONNECTED";
  brokerUserId?: string | null;
  brokerUserName?: string | null;
  hasApiKey: boolean;
  hasApiSecret: boolean;
  hasAccessToken: boolean;
  isTokenExpired: boolean;
  tokenExpiresAt?: string | Date | null;
  syncStocks: boolean;
  syncMutualFunds: boolean;
  stockAccountId?: string | null;
  mfAccountId?: string | null;
  stockAccount?: {
    id: string;
    name: string;
    currentBalance: number | string;
    currency: string;
  } | null;
  mfAccount?: {
    id: string;
    name: string;
    currentBalance: number | string;
    currency: string;
  } | null;
  lastSyncedAt?: string | Date | null;
  lastTradeSyncedAt?: string | Date | null;
  historicalBackfilledAt?: string | Date | null;
  lastSyncError?: string | null;
  lastSyncSummary?: Record<string, unknown> | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}

export interface WealthTransactionDTO {
  id: string;
  accountId: string;
  type: string;
  amount: number | string;
  currency: string;
  description: string;
  referenceNumber?: string | null;
  date: string | Date;
  balanceAfter: number | string;
  category?: string | null;
  subcategory?: string | null;
  units?: number | string | null;
  navPrice?: number | string | null;
  notes?: string | null;
  attachments?: string[];
  documentId?: string | null;
  document?: LinkedDocumentDTO | null;
  account?: {
    id: string;
    name: string;
    type: string;
  };
}
