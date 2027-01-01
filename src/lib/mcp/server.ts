import { type Schema, Type } from "@google/genai";

import {
  AGENT_FUNCTION_DECLARATIONS,
  executeReadTool,
  isWriteTool,
  stageOrExecuteWriteTool,
} from "@/lib/agent/tools";
import { createAuditLog } from "@/lib/audit-log";
import { prisma } from "@/lib/prisma";

import type { McpScope } from "./scopes";
import type { AuthenticatedMcpToken } from "./tokens";

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

const TOOL_REQUIRED_SCOPE: Record<string, McpScope> = {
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

function hasToolAccess(toolName: string, scopes: McpScope[]): boolean {
  const required = TOOL_REQUIRED_SCOPE[toolName];
  if (!required) return false;
  if (required === "actions:propose") {
    return scopes.includes("actions:propose") || scopes.includes("actions:write");
  }
  return scopes.includes(required);
}

function convertSchemaToJsonSchema(schema?: Schema): Record<string, unknown> {
  if (!schema) {
    return { type: "object", properties: {} };
  }

  const out: Record<string, unknown> = {};
  switch (schema.type) {
    case Type.OBJECT:
      out.type = "object";
      if (schema.properties) {
        const props: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(schema.properties)) {
          props[k] = convertSchemaToJsonSchema(v);
        }
        out.properties = props;
      } else {
        out.properties = {};
      }
      if (schema.required) out.required = schema.required;
      out.additionalProperties = false;
      break;
    case Type.ARRAY:
      out.type = "array";
      if (schema.items) out.items = convertSchemaToJsonSchema(schema.items);
      break;
    case Type.NUMBER:
    case Type.INTEGER:
      out.type = "number";
      break;
    case Type.BOOLEAN:
      out.type = "boolean";
      break;
    default:
      out.type = "string";
      break;
  }
  if (schema.description) {
    out.description = schema.description;
  }
  return out;
}

export function listScopedMcpTools(scopes: McpScope[]) {
  return AGENT_FUNCTION_DECLARATIONS.filter(
    (decl) => decl.name && hasToolAccess(decl.name, scopes),
  ).map((decl) => ({
    name: decl.name!,
    description: decl.description || "",
    inputSchema: convertSchemaToJsonSchema(decl.parameters),
  }));
}

interface McpResourceDef {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
  scope: McpScope;
  toolName: string;
  args: Record<string, unknown>;
}

const MCP_RESOURCES: readonly McpResourceDef[] = [
  {
    uri: "vaulty://overview/expiring",
    name: "Upcoming Expiries & Dues (60d)",
    description: "Expiring passports, Emirates IDs, visas, Ejari, insurance, and reminders.",
    mimeType: "application/json",
    scope: "documents:read",
    toolName: "get_expiring_items",
    args: { daysAhead: 60 },
  },
  {
    uri: "vaulty://overview/wealth",
    name: "Multi-Currency Wealth Summary",
    description:
      "Active financial accounts, liabilities, and physical assets separated by currency.",
    mimeType: "application/json",
    scope: "wealth:read",
    toolName: "get_wealth_summary",
    args: {},
  },
  {
    uri: "vaulty://overview/reminders",
    name: "Active Reminders",
    description: "Current pending and overdue personal, payment, and renewal reminders.",
    mimeType: "application/json",
    scope: "reminders:read",
    toolName: "list_reminders",
    args: { includeCompleted: false, limit: 25 },
  },
];

export async function handleMcpJsonRpcRequest(
  req: JsonRpcRequest,
  auth: AuthenticatedMcpToken,
): Promise<JsonRpcResponse | null> {
  const id = req.id ?? null;
  const method = req.method;

  if (!method || typeof method !== "string") {
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32600, message: "Invalid JSON-RPC Request." },
    };
  }

  // Notifications without id do not require a response payload
  if (method.startsWith("notifications/") && req.id === undefined) {
    return null;
  }

  switch (method) {
    case "initialize": {
      const requestedVersion =
        typeof req.params?.protocolVersion === "string" ? req.params.protocolVersion : "2025-03-26";
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: requestedVersion === "2024-11-05" ? "2024-11-05" : "2025-03-26",
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: {
            name: "vaulty-mcp",
            version: "1.0.0",
          },
          instructions:
            "Vaulty MCP Server exposes user-scoped personal documents, wealth, reminders, notes, and email sync tools. Zero-knowledge credential vaults (passwords, PINs, TOTP secrets) are never accessible via MCP.",
        },
      };
    }

    case "ping":
      return { jsonrpc: "2.0", id, result: {} };

    case "tools/list":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: listScopedMcpTools(auth.scopes),
        },
      };

    case "tools/call": {
      const toolName = typeof req.params?.name === "string" ? req.params.name : "";
      const rawArgs =
        req.params?.arguments &&
        typeof req.params.arguments === "object" &&
        !Array.isArray(req.params.arguments)
          ? (req.params.arguments as Record<string, unknown>)
          : {};

      if (!toolName || !(toolName in TOOL_REQUIRED_SCOPE)) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown or unsupported MCP tool: ${toolName}` },
        };
      }

      if (!hasToolAccess(toolName, auth.scopes)) {
        return {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32003,
            message: `Token "${auth.tokenName}" lacks required scope "${TOOL_REQUIRED_SCOPE[toolName]}" for tool "${toolName}".`,
          },
        };
      }

      const startedAt = Date.now();
      try {
        let payload: unknown;

        if (isWriteTool(toolName)) {
          const run = await prisma.agentRun.create({
            data: {
              userId: auth.userId,
              missionType: `MCP:${auth.tokenName}`,
              goal: `External MCP tool call: ${toolName}`,
              status: "RUNNING",
            },
          });

          const allowLowRiskAuto = auth.scopes.includes("actions:write");
          const card = await stageOrExecuteWriteTool({
            runId: run.id,
            userId: auth.userId,
            toolName,
            rawArgs,
            autoApproveLowRisk: allowLowRiskAuto,
          });

          await prisma.agentRun.update({
            where: { id: run.id },
            data: {
              status: card.status === "PENDING_APPROVAL" ? "AWAITING_APPROVAL" : "COMPLETED",
              finalResponse: card.description,
              durationMs: Date.now() - startedAt,
            },
          });

          payload = card;
        } else {
          const out = await executeReadTool(toolName, rawArgs, auth.userId);
          payload = { summary: out.summary, data: out.data };
        }

        await createAuditLog({
          userId: auth.userId,
          action: "MCP_TOOL_CALL",
          metadata: {
            tokenId: auth.tokenId,
            tokenName: auth.tokenName,
            toolName,
            durationMs: Date.now() - startedAt,
          },
        });

        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
          },
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          jsonrpc: "2.0",
          id,
          result: {
            isError: true,
            content: [{ type: "text", text: message }],
          },
        };
      }
    }

    case "resources/list": {
      const resources = MCP_RESOURCES.filter((r) => auth.scopes.includes(r.scope)).map((r) => ({
        uri: r.uri,
        name: r.name,
        description: r.description,
        mimeType: r.mimeType,
      }));
      return {
        jsonrpc: "2.0",
        id,
        result: { resources },
      };
    }

    case "resources/read": {
      const uri = typeof req.params?.uri === "string" ? req.params.uri : "";
      const resource = MCP_RESOURCES.find((r) => r.uri === uri);
      if (!resource) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unknown resource URI: ${uri}` },
        };
      }
      if (!auth.scopes.includes(resource.scope)) {
        return {
          jsonrpc: "2.0",
          id,
          error: {
            code: -32003,
            message: `Token lacks required scope "${resource.scope}" for resource "${uri}".`,
          },
        };
      }
      const out = await executeReadTool(resource.toolName, resource.args, auth.userId);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          contents: [
            {
              uri: resource.uri,
              mimeType: resource.mimeType,
              text: JSON.stringify(out.data, null, 2),
            },
          ],
        },
      };
    }

    default:
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
  }
}
