import { MCP_SCOPE_VALUES } from "@/lib/constants";

export type McpScope = (typeof MCP_SCOPE_VALUES)[number];

export interface McpScopeDefinition {
  id: McpScope;
  label: string;
  description: string;
  category: "read" | "write";
}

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
