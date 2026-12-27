export const MCP_SCOPE_VALUES = [
  "documents:read",
  "wealth:read",
  "reminders:read",
  "notes:read",
  "email:read",
  "family:read",
  "actions:propose",
  "actions:write",
] as const;

export type McpScope = (typeof MCP_SCOPE_VALUES)[number];

export interface McpScopeDefinition {
  id: McpScope;
  label: string;
  description: string;
  category: "read" | "write";
}

export const MCP_SCOPE_DEFINITIONS: readonly McpScopeDefinition[] = [
  {
    id: "documents:read",
    label: "Documents & Expiries",
    description: "Hybrid search over OCR text, AI summaries, tags, and expiring documents.",
    category: "read",
  },
  {
    id: "wealth:read",
    label: "Wealth & Transactions",
    description: "Multi-currency net worth, active accounts, transactions, and broker holdings.",
    category: "read",
  },
  {
    id: "reminders:read",
    label: "Reminders & Dues",
    description: "List active, upcoming, and overdue reminders.",
    category: "read",
  },
  {
    id: "notes:read",
    label: "Notes & Checklists",
    description: "Search Markdown notes and interactive to-do checklists.",
    category: "read",
  },
  {
    id: "email:read",
    label: "Email Sync Queue",
    description: "Inspect pending transactions, documents, and reminders from Email Sync.",
    category: "read",
  },
  {
    id: "family:read",
    label: "Family Sharing Status",
    description: "Read household sharing coverage and module permissions (no credentials).",
    category: "read",
  },
  {
    id: "actions:propose",
    label: "Propose Actions (Confirm-to-Execute)",
    description:
      "Allow external agents to stage reminders, checklists, and tags for your approval in Vaulty.",
    category: "write",
  },
  {
    id: "actions:write",
    label: "Auto-Execute Low-Risk Actions",
    description:
      "Allow external agents to execute low-risk actions (reminders, checklist notes, tags) immediately.",
    category: "write",
  },
] as const;

export const DEFAULT_MCP_SCOPES: McpScope[] = [
  "documents:read",
  "wealth:read",
  "reminders:read",
  "notes:read",
  "actions:propose",
];

export interface McpTokenRecord {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: McpScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  lastUsedIp: string | null;
  revokedAt: string | null;
  createdAt: string;
}
