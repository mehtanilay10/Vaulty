import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockMcpTokenFindUnique,
  mockMcpTokenUpdate,
  mockExecuteReadTool,
  mockStageOrExecuteWriteTool,
  mockAgentRunCreate,
  mockAgentRunUpdate,
  mockCreateAuditLog,
} = vi.hoisted(() => ({
  mockMcpTokenFindUnique: vi.fn(),
  mockMcpTokenUpdate: vi.fn(),
  mockExecuteReadTool: vi.fn(),
  mockStageOrExecuteWriteTool: vi.fn(),
  mockAgentRunCreate: vi.fn(),
  mockAgentRunUpdate: vi.fn(),
  mockCreateAuditLog: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    mcpToken: {
      findUnique: mockMcpTokenFindUnique,
      update: mockMcpTokenUpdate,
    },
    agentRun: {
      create: mockAgentRunCreate,
      update: mockAgentRunUpdate,
    },
  },
}));

vi.mock("@/lib/audit-log", () => ({
  createAuditLog: mockCreateAuditLog,
}));

vi.mock("@/lib/agent/tools", async () => {
  const actual = await vi.importActual<typeof import("@/lib/agent/tools")>("@/lib/agent/tools");
  return {
    ...actual,
    executeReadTool: mockExecuteReadTool,
    stageOrExecuteWriteTool: mockStageOrExecuteWriteTool,
  };
});

import { handleMcpJsonRpcRequest, listScopedMcpTools } from "@/lib/mcp/server";
import { authenticateMcpBearerToken, generateMcpToken, hashMcpToken } from "@/lib/mcp/tokens";

describe("mcp/tokens & server", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMcpTokenUpdate.mockResolvedValue({});
    mockCreateAuditLog.mockResolvedValue(undefined);
  });

  it("hashes generated MCP tokens deterministically without storing plaintext", () => {
    const { plaintextToken, tokenPrefix, tokenHash } = generateMcpToken();
    expect(plaintextToken.startsWith("vlt_mcp_")).toBe(true);
    expect(tokenPrefix).toBe(plaintextToken.slice(0, 14));
    expect(tokenHash).toBe(hashMcpToken(plaintextToken));
    expect(tokenHash).toHaveLength(64);
  });

  it("rejects revoked or expired tokens during Bearer authentication", async () => {
    const { plaintextToken, tokenHash } = generateMcpToken();
    mockMcpTokenFindUnique.mockResolvedValueOnce({
      id: "t1",
      userId: "u1",
      name: "Revoked",
      scopes: ["documents:read"],
      expiresAt: null,
      revokedAt: new Date(),
    });
    expect(await authenticateMcpBearerToken(`Bearer ${plaintextToken}`)).toBeNull();
    expect(mockMcpTokenFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash } }),
    );

    mockMcpTokenFindUnique.mockResolvedValueOnce({
      id: "t2",
      userId: "u1",
      name: "Expired",
      scopes: ["documents:read"],
      expiresAt: new Date(Date.now() - 1000),
      revokedAt: null,
    });
    expect(await authenticateMcpBearerToken(`Bearer ${plaintextToken}`)).toBeNull();
  });

  it("lists only scope-authorized tools and never exposes credentials", () => {
    const readOnlyDocs = listScopedMcpTools(["documents:read"]);
    const names = readOnlyDocs.map((t) => t.name);
    expect(names).toEqual(["search_documents", "get_expiring_items"]);
    expect(names.some((n) => /password|pin|credential/i.test(n))).toBe(false);
  });

  it("enforces scope on tools/call and stages write actions via Confirm-to-Execute", async () => {
    const auth = {
      tokenId: "tok-1",
      userId: "user-1",
      tokenName: "Claude Desktop",
      scopes: ["documents:read" as const, "reminders:write" as const],
    };

    // Denied tool outside granted scopes
    const deniedRes = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "get_wealth_summary", arguments: {} },
      },
      auth,
    );
    expect(deniedRes?.error?.code).toBe(-32003);

    // Allowed read tool
    mockExecuteReadTool.mockResolvedValue({
      summary: "Found 1 document",
      data: [{ id: "d1", name: "Passport.pdf" }],
    });
    const okRead = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "search_documents", arguments: { query: "passport" } },
      },
      auth,
    );
    expect(okRead?.error).toBeUndefined();
    expect(mockExecuteReadTool).toHaveBeenCalledWith(
      "search_documents",
      { query: "passport" },
      "user-1",
    );

    // Allowed write call: module write scope authorizes it; LOW-risk tools auto-execute
    // while MEDIUM/HIGH still stage for in-app approval.
    mockAgentRunCreate.mockResolvedValue({ id: "run-mcp-1" });
    mockAgentRunUpdate.mockResolvedValue({});
    mockStageOrExecuteWriteTool.mockResolvedValue({
      id: "act-1",
      runId: "run-mcp-1",
      toolName: "create_reminder",
      title: "Reminder: Renew Passport",
      description: "Staged",
      args: {},
      risk: "LOW",
      status: "PENDING_APPROVAL",
    });

    const proposeRes = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "create_reminder",
          arguments: { title: "Renew Passport", dueAt: "2027-01-10" },
        },
      },
      auth,
    );
    expect(proposeRes?.error).toBeUndefined();
    expect(mockStageOrExecuteWriteTool).toHaveBeenCalledWith(
      expect.objectContaining({ autoApproveLowRisk: true }),
    );
  });

  it("enforces per-module write scopes independently", async () => {
    mockAgentRunCreate.mockResolvedValue({ id: "run-mcp-2" });
    mockAgentRunUpdate.mockResolvedValue({});
    mockStageOrExecuteWriteTool.mockResolvedValue({
      id: "act-2",
      runId: "run-mcp-2",
      toolName: "create_reminder",
      title: "Reminder",
      description: "Staged",
      args: {},
      risk: "LOW",
      status: "PENDING_APPROVAL",
    });

    const remindersOnly = {
      tokenId: "tok-2",
      userId: "user-1",
      tokenName: "Reminders bot",
      scopes: ["reminders:write" as const],
    };

    // reminders:write unlocks reminder writes but not notes writes
    const noteDenied = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 10,
        method: "tools/call",
        params: { name: "create_note", arguments: { title: "Hi", content: "x" } },
      },
      remindersOnly,
    );
    expect(noteDenied?.error?.code).toBe(-32003);

    const reminderOk = await handleMcpJsonRpcRequest(
      {
        jsonrpc: "2.0",
        id: 11,
        method: "tools/call",
        params: {
          name: "create_reminder",
          arguments: { title: "Renew Passport", dueAt: "2027-01-10" },
        },
      },
      remindersOnly,
    );
    expect(reminderOk?.error).toBeUndefined();
    expect(mockStageOrExecuteWriteTool).toHaveBeenCalledWith(
      expect.objectContaining({ toolName: "create_reminder", autoApproveLowRisk: true }),
    );
  });
});
