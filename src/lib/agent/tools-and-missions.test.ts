import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockAgentActionCreate,
  mockAgentActionFindFirst,
  mockAgentActionUpdate,
  mockAgentActionCount,
  mockAgentRunCreate,
  mockAgentRunUpdate,
  mockUserFindUnique,
  mockReminderCreate,
  mockNotePageCreate,
  mockDocumentFindMany,
  mockReminderFindMany,
  mockWealthAccountFindMany,
  mockEmailTxFindMany,
  mockEmailDocFindMany,
  mockEmailRemFindMany,
} = vi.hoisted(() => ({
  mockAgentActionCreate: vi.fn(),
  mockAgentActionFindFirst: vi.fn(),
  mockAgentActionUpdate: vi.fn(),
  mockAgentActionCount: vi.fn(),
  mockAgentRunCreate: vi.fn(),
  mockAgentRunUpdate: vi.fn(),
  mockUserFindUnique: vi.fn(),
  mockReminderCreate: vi.fn(),
  mockNotePageCreate: vi.fn(),
  mockDocumentFindMany: vi.fn(),
  mockReminderFindMany: vi.fn(),
  mockWealthAccountFindMany: vi.fn(),
  mockEmailTxFindMany: vi.fn(),
  mockEmailDocFindMany: vi.fn(),
  mockEmailRemFindMany: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: mockUserFindUnique },
    agentAction: {
      create: mockAgentActionCreate,
      findFirst: mockAgentActionFindFirst,
      update: mockAgentActionUpdate,
      count: mockAgentActionCount,
    },
    agentRun: {
      create: mockAgentRunCreate,
      update: mockAgentRunUpdate,
    },
    auditLog: { create: vi.fn() },
    reminder: {
      create: mockReminderCreate,
      findMany: mockReminderFindMany,
    },
    notePage: { create: mockNotePageCreate },
    document: { findMany: mockDocumentFindMany },
    wealthAccount: { findMany: mockWealthAccountFindMany },
    emailTransactionImport: { findMany: mockEmailTxFindMany },
    emailDocumentImport: { findMany: mockEmailDocFindMany },
    emailReminderImport: { findMany: mockEmailRemFindMany },
  },
}));

vi.mock("@/lib/authz", () => ({
  checkDocumentAccess: vi.fn().mockResolvedValue({ hasAccess: true }),
  checkFolderAccess: vi.fn().mockResolvedValue({ hasAccess: true }),
}));

vi.mock("@/lib/gemini", () => ({
  GEMINI_MODEL: "gemini-3.5-flash-lite",
  GEMINI_FALLBACK_MODEL: "gemini-3.1-flash-lite",
  getGeminiApiKeys: vi.fn().mockReturnValue([]),
  getRandomGeminiClient: vi.fn(),
  isGeminiQuotaError: vi.fn().mockReturnValue(false),
  markGeminiKeyCooldown: vi.fn(),
  generateTextEmbedding: vi.fn().mockResolvedValue(null),
}));

import { executeAgentMission } from "@/lib/agent/missions";
import {
  AGENT_FUNCTION_DECLARATIONS,
  executeAgentActionRecord,
  rejectAgentActionRecord,
  stageOrExecuteWriteTool,
} from "@/lib/agent/tools";
import { AGENT_MISSIONS } from "@/lib/agent/types";

describe("agent/tools & missions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("enforces zero-knowledge boundary by exposing zero credential tools", () => {
    const toolNames = AGENT_FUNCTION_DECLARATIONS.map((t) => t.name);
    expect(toolNames).not.toContain("get_credentials");
    expect(toolNames).not.toContain("read_passwords");
    expect(toolNames.some((n) => /password|pin|totp|secret/i.test(n || ""))).toBe(false);
  });

  it("stages low-risk write actions as PENDING_APPROVAL when autoApproveLowRisk is false", async () => {
    mockAgentActionCreate.mockResolvedValue({
      id: "act-1",
      runId: "run-1",
      toolName: "create_reminder",
      title: "Reminder: Renew Passport",
      description: "Schedule document reminder for 2027-01-15.",
      risk: "LOW",
      status: "PENDING_APPROVAL",
    });

    const card = await stageOrExecuteWriteTool({
      runId: "run-1",
      userId: "user-1",
      toolName: "create_reminder",
      rawArgs: {
        title: "Renew Passport",
        category: "DOCUMENT",
        dueAt: "2027-01-15",
      },
      autoApproveLowRisk: false,
    });

    expect(card.status).toBe("PENDING_APPROVAL");
    expect(mockReminderCreate).not.toHaveBeenCalled();
  });

  it("auto-executes low-risk write actions when autoApproveLowRisk is true", async () => {
    mockReminderCreate.mockResolvedValue({
      id: "rem-1",
      title: "Renew Passport",
      dueAt: new Date("2027-01-15"),
      category: "DOCUMENT",
    });
    mockAgentActionCreate.mockResolvedValue({
      id: "act-2",
      runId: "run-1",
      toolName: "create_reminder",
      title: "Reminder: Renew Passport",
      description: "Schedule document reminder for 2027-01-15.",
      risk: "LOW",
      status: "EXECUTED",
      executedAt: new Date(),
    });

    const card = await stageOrExecuteWriteTool({
      runId: "run-1",
      userId: "user-1",
      toolName: "create_reminder",
      rawArgs: {
        title: "Renew Passport",
        category: "DOCUMENT",
        dueAt: "2027-01-15",
      },
      autoApproveLowRisk: true,
    });

    expect(card.status).toBe("EXECUTED");
    expect(mockReminderCreate).toHaveBeenCalledTimes(1);
  });

  it("approves and rejects staged AgentAction records cleanly", async () => {
    mockAgentActionFindFirst.mockResolvedValue({
      id: "act-3",
      runId: "run-1",
      userId: "user-1",
      toolName: "create_note_checklist",
      title: "Checklist Note: Ejari Renewal",
      description: "Create pinned note",
      argsJson: {
        title: "Ejari Renewal",
        content: "Steps",
        todos: ["Step 1"],
      },
      risk: "LOW",
      status: "PENDING_APPROVAL",
    });
    mockNotePageCreate.mockResolvedValue({ id: "note-1", title: "Ejari Renewal" });
    mockAgentActionUpdate.mockResolvedValue({
      id: "act-3",
      runId: "run-1",
      toolName: "create_note_checklist",
      title: "Checklist Note: Ejari Renewal",
      description: "Create pinned note",
      argsJson: { title: "Ejari Renewal" },
      risk: "LOW",
      status: "EXECUTED",
      executedAt: new Date(),
    });
    mockAgentActionCount.mockResolvedValue(0);

    const executed = await executeAgentActionRecord("act-3", "user-1");
    expect(executed.status).toBe("EXECUTED");
    expect(mockNotePageCreate).toHaveBeenCalledTimes(1);
    expect(mockAgentRunUpdate).toHaveBeenCalledWith({
      where: { id: "run-1" },
      data: { status: "COMPLETED" },
    });

    mockAgentActionUpdate.mockResolvedValue({
      id: "act-3",
      runId: "run-1",
      toolName: "create_note_checklist",
      title: "Checklist Note: Ejari Renewal",
      description: "Create pinned note",
      argsJson: { title: "Ejari Renewal" },
      risk: "LOW",
      status: "REJECTED",
    });
    const rejected = await rejectAgentActionRecord("act-3", "user-1");
    expect(rejected.status).toBe("REJECTED");
  });

  it("executes deterministic life_admin_audit mission cleanly without Gemini key", async () => {
    mockUserFindUnique.mockResolvedValue({ agentAutoApproveLowRisk: false });
    mockAgentRunCreate.mockResolvedValue({ id: "run-audit" });
    mockDocumentFindMany.mockResolvedValue([
      {
        id: "doc-ejari",
        name: "UAE_Ejari.pdf",
        expiryDate: new Date(Date.now() + 14 * 86_400_000),
        folder: { name: "Home & Property" },
      },
    ]);
    mockReminderFindMany.mockResolvedValue([]);
    mockWealthAccountFindMany.mockResolvedValue([]);
    mockEmailTxFindMany.mockResolvedValue([]);
    mockEmailDocFindMany.mockResolvedValue([]);
    mockEmailRemFindMany.mockResolvedValue([]);
    mockAgentActionCreate.mockResolvedValue({
      id: "act-audit",
      runId: "run-audit",
      toolName: "create_note_checklist",
      title: "Checklist Note: 30-Day Life-Admin Action Plan",
      description: "Create pinned note with 1 action item(s).",
      risk: "LOW",
      status: "PENDING_APPROVAL",
    });

    const result = await executeAgentMission({
      userId: "user-1",
      missionId: "life_admin_audit",
    });

    expect(result.runId).toBe("run-audit");
    expect(result.status).toBe("AWAITING_APPROVAL");
    expect(result.response).toContain("UAE_Ejari.pdf");
    expect(result.actions).toHaveLength(1);
    expect(result.steps.length).toBeGreaterThanOrEqual(2);
    expect(AGENT_MISSIONS.length).toBe(8);
  });
});
