/**
 * Application Constants
 *
 * Centralized constants across Vaulty, covering security, crypto, auth,
 * integrations, Gemini models, wealth, family sharing, MCP, brokers and
 * reminders. Type-only imports are used so this module stays free of runtime
 * dependencies and safe to import from client components.
 */

import type { McpScope, McpScopeDefinition } from "@/lib/mcp/scopes";
import type { WealthAccountGroupId } from "@/lib/wealth";
import type { FamilyModule, FamilyModuleFlags } from "@/types/family";

// Crypto & Key Derivation (PBKDF2)
export const CURRENT_PBKDF2_ITERATIONS = 600_000;
export const MAX_PBKDF2_ITERATIONS = 2_000_000;
export const ENCRYPTION_VERSION = 2;
export const SALT_LENGTH = 16;
export const IV_LENGTH = 12;
export const KEY_LENGTH = 256;
export const AES_GCM_ALGORITHM = "AES-GCM";

// Password & PIN Hashing
export const BCRYPT_ROUNDS = 12;
export const FAILED_VERIFY_MIN_DURATION_MS = 300;

// Credential Vault Lockout
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_DURATION_MINUTES = 15;

// Local App Lock / Key Wrap Storage Keys
export const APP_LOCK_PIN_HASH_KEY = "vaulty_app_lock_pin_hash";
export const APP_LOCK_WRAPPED_VAULT_KEY = "vaulty_vault_wrapped_key";

// CSRF & Session
export const CSRF_COOKIE_NAME = "csrf-token";
export const CSRF_HEADER_NAME = "x-csrf-token";
export const CSRF_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
export const MIN_SECRET_LENGTH = 32;

// Web Push
export const MAX_PUSH_ENDPOINT_LENGTH = 4000;

// Gemini Models
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.1-flash-lite";
export const GEMINI_MODEL = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
export const GEMINI_FALLBACK_MODEL =
  process.env.GEMINI_FALLBACK_MODEL || DEFAULT_GEMINI_FALLBACK_MODEL;
export const DEFAULT_GEMINI_EMBEDDING_MODEL = "text-embedding-004";
export const GEMINI_EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL || DEFAULT_GEMINI_EMBEDDING_MODEL;

// Integrations & OAuth
export const GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const GMAIL_CALLBACK_PATH = "/api/integrations/gmail/callback";
export const OUTLOOK_GRAPH_BASE = "https://graph.microsoft.com/v1.0";
export const OUTLOOK_TOKEN_SCOPES = [
  "offline_access",
  "openid",
  "profile",
  "email",
  "User.Read",
  "Mail.Read",
] as const;
export const OUTLOOK_CALLBACK_PATH = "/api/integrations/outlook/callback";

// Reminders
export const REMINDER_OFFSETS: readonly number[] = [30, 7, 1, 0];
export const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Wealth & Accounts
export const WEALTH_ACCOUNT_TYPES = [
  "SAVINGS_ACCOUNT",
  "CURRENT_ACCOUNT",
  "CREDIT_CARD",
  "MUTUAL_FUND",
  "STOCK_PORTFOLIO",
  "LOAN",
  "PPF",
  "PF",
  "GIFT_CARD",
  "VOUCHER",
  "FIXED_DEPOSIT",
  "RECURRING_DEPOSIT",
  "CASH",
  "REAL_ESTATE",
  "GOLD",
  "SILVER",
  "JEWELLERY",
  "VEHICLE",
  "COLLECTIBLE",
  "OTHER",
] as const;

export const WEALTH_ANALYTICS_HISTORY_MONTHS = 13;
export const WEALTH_MERGE_MAX_ATTEMPTS = 3;

export const PHYSICAL_ASSET_TYPES = [
  "REAL_ESTATE",
  "GOLD",
  "SILVER",
  "JEWELLERY",
  "VEHICLE",
  "COLLECTIBLE",
] as const;

export const WEALTH_ACCOUNT_STATUSES = ["ACTIVE", "INACTIVE", "CLOSED", "FROZEN"] as const;

export const WEALTH_TRANSACTION_TYPES = [
  "DEPOSIT",
  "WITHDRAWAL",
  "PURCHASE",
  "SALE",
  "INTEREST",
  "DIVIDEND",
  "FEE",
  "PAYMENT",
  "REFUND",
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "ADJUSTMENT",
] as const;

export const CURRENCY_OPTIONS = [
  { code: "INR", label: "INR — Indian Rupee" },
  { code: "USD", label: "USD — US Dollar" },
  { code: "EUR", label: "EUR — Euro" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "AED", label: "AED — Dirham" },
  { code: "SGD", label: "SGD — Singapore Dollar" },
  { code: "AUD", label: "AUD — Australian Dollar" },
  { code: "CAD", label: "CAD — Canadian Dollar" },
  { code: "CHF", label: "CHF — Swiss Franc" },
  { code: "JPY", label: "JPY — Japanese Yen" },
  { code: "CNY", label: "CNY — Chinese Yuan" },
  { code: "SAR", label: "SAR — Saudi Riyal" },
  { code: "QAR", label: "QAR — Qatari Riyal" },
  { code: "KWD", label: "KWD — Kuwaiti Dinar" },
  { code: "NZD", label: "NZD — New Zealand Dollar" },
  { code: "HKD", label: "HKD — Hong Kong Dollar" },
] as const;

export const LIABILITY_ACCOUNT_TYPES: readonly string[] = ["CREDIT_CARD", "LOAN"];
export const PAYMENT_DUE_ACCOUNT_TYPES: readonly string[] = ["CREDIT_CARD", "LOAN"];
export const MATURITY_END_DATE_TYPES: readonly string[] = [
  "FIXED_DEPOSIT",
  "RECURRING_DEPOSIT",
  "PPF",
];
export const GIFT_CARD_ACCOUNT_TYPES: readonly string[] = ["GIFT_CARD", "VOUCHER"];
export const INVESTMENT_ACCOUNT_TYPES = [
  "MUTUAL_FUND",
  "STOCK_PORTFOLIO",
  "FIXED_DEPOSIT",
  "RECURRING_DEPOSIT",
  "PPF",
  "PF",
] as const;

export const WEALTH_ASSET_INCREASE_TYPES: readonly string[] = [
  "DEPOSIT",
  "SALE",
  "INTEREST",
  "DIVIDEND",
  "REFUND",
  "TRANSFER_IN",
];

export const WEALTH_LIABILITY_INCREASE_TYPES: readonly string[] = [
  "PURCHASE",
  "WITHDRAWAL",
  "INTEREST",
  "FEE",
  "TRANSFER_OUT",
];

export const WEALTH_SPENDING_EXCLUDED_TYPES: ReadonlySet<string> = new Set([
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "ADJUSTMENT",
]);

export const WEALTH_MAX_STRING_LENGTH = 1000;
export const WEALTH_MAX_ARRAY_ITEMS = 100;
export const DEFAULT_PAYMENT_NOTIFY_DAYS: readonly number[] = [7, 3, 1, 0];
export const DEFAULT_EXPIRY_NOTIFY_DAYS: readonly number[] = [7, 0];

export const WEALTH_GROUP_LABELS: Record<WealthAccountGroupId, string> = {
  BANKING: "Banking & Cash",
  INVESTMENTS: "Investments",
  DEPOSITS: "Deposits",
  CREDIT_LOANS: "Credit & Loans",
  VOUCHERS_OTHER: "Gift Cards & Other",
  PROPERTY: "Real Estate",
  PRECIOUS_METALS: "Gold, Silver & Jewellery",
  VALUABLES: "Vehicles & Collectibles",
};

export const FINANCIAL_GROUP_ORDER: readonly WealthAccountGroupId[] = [
  "BANKING",
  "INVESTMENTS",
  "DEPOSITS",
  "CREDIT_LOANS",
  "VOUCHERS_OTHER",
];

export const PHYSICAL_GROUP_ORDER: readonly WealthAccountGroupId[] = [
  "PROPERTY",
  "PRECIOUS_METALS",
  "VALUABLES",
];

// Family Sharing
export const FAMILY_MODULES: FamilyModule[] = [
  "documents",
  "wealth",
  "credentials",
  "reminders",
  "notes",
  "emails",
];

export const FAMILY_MODULE_LABELS: Record<FamilyModule, string> = {
  documents: "Documents",
  wealth: "Wealth",
  credentials: "Credentials",
  reminders: "Reminders",
  notes: "Notes",
  emails: "Emails",
};

export const FAMILY_MODULE_DESCRIPTIONS: Record<FamilyModule, string> = {
  documents: "Browse the owner's document folders and download files (read-only).",
  wealth: "View the owner's wealth accounts, balances and transactions (read-only).",
  credentials: "View the owner's app and bank credentials (read-only, end-to-end encrypted).",
  reminders: "View upcoming bill payment due dates, renewals and task reminders (read-only).",
  notes: "View the owner's personal note pages, to-dos and image attachments (read-only).",
  emails: "View the owner's synced emails and attachments (read-only).",
};

export const FAMILY_MODULE_FIELD: Record<FamilyModule, keyof FamilyModuleFlags> = {
  documents: "shareDocuments",
  wealth: "shareWealth",
  credentials: "shareCredentials",
  reminders: "shareReminders",
  notes: "shareNotes",
  emails: "shareEmails",
};

export const FAMILY_INVITATION_TTL_DAYS = 7;
export const FAMILY_INVITATION_TTL_MS = FAMILY_INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000;
export const FAMILY_RATE_LIMIT_WINDOW_MS = 60_000;
export const FAMILY_RATE_LIMIT_MAX_REQUESTS = 30;

// Password Recovery
export const RECOVERY_QUESTIONS = [
  "What was the name of your first pet?",
  "What city were you born in?",
  "What is your mother's maiden name?",
  "What was the name of your first school?",
  "What is your favorite book?",
  "What year did you graduate high school?",
  "What is the make and model of your first car?",
  "What is the name of your childhood best friend?",
];

// Family Credential Key Wrapping (RSA-OAEP via WebCrypto)
export const FAMILY_RSA_ALGORITHM: RsaHashedKeyGenParams = {
  name: "RSA-OAEP",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256",
};

export const FAMILY_RSA_IMPORT: RsaHashedImportParams = {
  name: "RSA-OAEP",
  hash: "SHA-256",
};

// MCP Server
export const MCP_SCOPE_VALUES = [
  "documents:read",
  "documents:write",
  "wealth:read",
  "wealth:write",
  "reminders:read",
  "reminders:write",
  "notes:read",
  "notes:write",
  "email:read",
  "email:write",
  "family:read",
] as const;

export const MCP_MODULE_IDS = [
  "documents",
  "wealth",
  "reminders",
  "notes",
  "email",
  "family",
] as const;

export type McpModuleId = (typeof MCP_MODULE_IDS)[number];

export const MCP_SCOPE_DEFINITIONS: readonly McpScopeDefinition[] = [
  {
    id: "documents:read",
    label: "Documents",
    description: "Hybrid search over OCR text, AI summaries, tags, and expiring documents.",
    category: "read",
  },
  {
    id: "documents:write",
    label: "Documents write",
    description: "Stage document tag and metadata updates for your approval.",
    category: "write",
  },
  {
    id: "wealth:read",
    label: "Wealth",
    description: "Multi-currency net worth, active accounts, transactions, and broker holdings.",
    category: "read",
  },
  {
    id: "wealth:write",
    label: "Wealth write",
    description: "Stage ledger transactions, categorization, and new account creation.",
    category: "write",
  },
  {
    id: "reminders:read",
    label: "Reminders",
    description: "List active, upcoming, and overdue reminders.",
    category: "read",
  },
  {
    id: "reminders:write",
    label: "Reminders write",
    description: "Stage create, update, snooze, complete, and cancel reminder actions.",
    category: "write",
  },
  {
    id: "notes:read",
    label: "Notes",
    description: "Search Markdown notes and interactive to-do checklists.",
    category: "read",
  },
  {
    id: "notes:write",
    label: "Notes write",
    description: "Stage note creation, edits, checklists, and deletion for approval.",
    category: "write",
  },
  {
    id: "email:read",
    label: "Email Sync",
    description: "Inspect pending transactions, documents, and reminders from Email Sync.",
    category: "read",
  },
  {
    id: "email:write",
    label: "Email Sync write",
    description: "Stage approval or dismissal of pending Email Sync imports.",
    category: "write",
  },
  {
    id: "family:read",
    label: "Family",
    description: "Read household sharing coverage and module permissions (no credentials).",
    category: "read",
  },
] as const;

export const DEFAULT_MCP_SCOPES: McpScope[] = [
  "documents:read",
  "wealth:read",
  "reminders:read",
  "notes:read",
  "email:read",
  "family:read",
];

export const MCP_TOKEN_PREFIX = "vlt_mcp_";

// Broker Integrations
export const UPSTOX_CALLBACK_PATH = "/api/integrations/brokers/upstox/callback";
export const ZERODHA_CALLBACK_PATH = "/api/integrations/brokers/zerodha/callback";
export const IST_OFFSET_MS = 330 * 60 * 1000;
export const UPSTOX_MAX_FINANCIAL_YEARS = 3;
export const DEFAULT_ZERODHA_API_BASE_URL = "https://api.kite.trade";
export const DEFAULT_ZERODHA_LOGIN_URL = "https://kite.trade/connect/login";
export const DEFAULT_UPSTOX_API_BASE_URL = "https://api.upstox.com";
export const DEFAULT_UPSTOX_LOGIN_URL = "https://api.upstox.com/v2/login/authorization/dialog";

// OAuth & Email Integrations
export const GOOGLE_DRIVE_SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
];
export const MAX_OUTLOOK_ATTACHMENT_BYTES = 20 * 1024 * 1024;
export const MAX_OUTLOOK_PDF_ATTACHMENTS = 5;
export const MAX_INBOUND_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const MAX_INBOUND_ATTACHMENTS = 10;
export const RESEND_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
export const ALLOWED_RESEND_ATTACHMENT_HOSTS: ReadonlySet<string> = new Set([
  "cdn.resend.app",
  "resend.com",
  "resend-attachments.com",
]);
export const GMAIL_MULTI_MODULE_FILTER =
  '(bank OR debited OR credited OR transaction OR statement OR card OR alert OR UPI OR NEFT OR IMPS OR payment OR spent OR withdrawn OR deposited OR transfer OR invoice OR receipt OR policy OR contract OR certificate OR tax OR warranty OR due OR renewal OR "due date" OR "expiry date" OR "bill generated")';

// Upload & File Validation
export const UPLOAD_ALLOWED_MIME_TYPES: readonly string[] = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
];
export const UPLOAD_ALLOWED_EXTENSIONS: readonly string[] = [
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
];
export const MAX_UPLOAD_FOLDER_DEPTH = 20;
// Multipart framing adds a small amount of overhead on top of the file bytes.
export const MULTIPART_OVERHEAD_ALLOWANCE_BYTES = 1024 * 1024;
export const MAX_BULK_DOCUMENTS = 50;
export const APPEND_SUPPORTED_MIME_TYPES: ReadonlySet<string> = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);
export const STATEMENT_ALLOWED_MIME_TYPES: readonly string[] = [
  "text/plain",
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/pdf",
];
export const STATEMENT_ALLOWED_EXTENSIONS: readonly string[] = [
  ".txt",
  ".csv",
  ".xls",
  ".xlsx",
  ".pdf",
];
export const MAX_BROKER_CSV_BYTES = 5 * 1024 * 1024;

// Notes
export const NOTE_IMAGE_DATA_URL_REGEX =
  /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
export const MAX_NOTE_IMAGE_DATA_URL_CHARS = 7_500_000;
export const NOTE_IMAGE_ALLOWED_TYPES: ReadonlySet<string> = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
export const MAX_NOTE_IMAGE_BYTES = 5 * 1024 * 1024;
export const BASE64_NOTE_IMAGE_DATA_URL_REGEX =
  /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/i;

// Encrypted Share Links
export const MIN_SHARE_PASSWORD_LENGTH = 8;
export const MAX_SHARE_PASSWORD_LENGTH = 128;
export const SHARE_PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d).+$/;
export const MAX_SHARE_EXPIRY_HOURS = 8760;
export const MAX_SHARE_VIEWS = 1000;
export const SHARE_CRYPTO_PREFIX = "scrypt:";

// Audit & Request Security
export const MAX_IP_ADDRESS_LENGTH = 45;
export const MAX_USER_AGENT_LENGTH = 512;
export const IP_ADDRESS_PATTERN = /^[0-9A-Fa-f:.%[\]]+$/;
export const SECURITY_KEY_PATTERN = /^[A-Za-z0-9:_-]{1,200}$/;
export const SAFE_IDENTIFIER_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
/** Standard base64 with optional padding, used for salts and IVs. */
export const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
export const EMAIL_PATTERN =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
export const STATEMENT_EMAIL_PATTERN =
  /(statement|e-statement|account summary|transaction summary|monthly report)/i;
export const ARABIC_SCRIPT_PATTERN =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
export const NOTE_TASK_LINE_PATTERN = /^\s*(?:[-*+]|\d+\.)\s+\[([ xX])\]\s+(.*)$/gm;

// Cache, Rate Limits & Database Resilience
export const SESSION_CACHE_TTL_MS = 15_000;
export const REQUEST_CACHE_TTL_MS = 30_000;
export const REQUEST_CACHE_MAX_ENTRIES = 500;
export const MAX_FOLDER_DEPTH = 50;
export const MAX_EXTRACTED_TEXT_LENGTH = 2 * 1024 * 1024;
export const TRANSIENT_DB_ERROR_CODES: ReadonlySet<string> = new Set([
  "P1001",
  "P1002",
  "P1008",
  "P1017",
  "P2024",
]);
export const DB_READ_MAX_RETRIES = 3;
export const DB_RETRY_BASE_DELAY_MS = 300;
/** 30-second cooldown period for keys that encounter 429 / RESOURCE_EXHAUSTED. */
export const GEMINI_COOLDOWN_MS = 30_000;
export const LOCAL_VECTOR_DIMENSIONS = 128;

// Session Storage Keys
export const SESSION_VAULT_KEY = "vaulty_session_vault_key";
export const SESSION_UNLOCKED_KEY = "vaulty_app_lock_session_unlocked";

// WebCrypto Key Usage
export const KEY_WRAP_USAGES: KeyUsage[] = ["wrapKey", "unwrapKey"];
export const KEY_UNWRAP_USAGES: KeyUsage[] = ["encrypt", "decrypt"];

// PDF Password Settings
export const PDF_PERSONAL_FIELDS = [
  "firstName",
  "lastName",
  "mobile",
  "dateOfBirth",
  "pan",
] as const;

// HTML Utilities
export const HTML_ENTITY_DECODE_MAP: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
};

// Vault Sharing
export const VAULT_SHARE_PERMISSIONS = ["READ_ONLY", "FULL_ACCESS"] as const;
