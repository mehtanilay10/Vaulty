import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetCurrentUser,
  mockValidateCSRFRequest,
  mockUserRateLimitResponse,
  mockRuleCreate,
  mockRuleFindMany,
  mockAuditLog,
} = vi.hoisted(() => ({
  mockGetCurrentUser: vi.fn(),
  mockValidateCSRFRequest: vi.fn(),
  mockUserRateLimitResponse: vi.fn(),
  mockRuleCreate: vi.fn(),
  mockRuleFindMany: vi.fn(),
  mockAuditLog: vi.fn(),
}));

vi.mock("@/auth", () => ({ getCurrentUser: mockGetCurrentUser }));
vi.mock("@/lib/csrf", () => ({ validateCSRFRequest: mockValidateCSRFRequest }));
vi.mock("@/lib/security-rate-limit", () => ({
  userRateLimitResponse: mockUserRateLimitResponse,
}));
vi.mock("@/lib/audit-log", () => ({
  createAuditLog: mockAuditLog,
  extractIpAddress: () => "127.0.0.1",
  extractUserAgent: () => "vitest",
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    agentRule: {
      findMany: mockRuleFindMany,
      create: mockRuleCreate,
    },
  },
}));

import { GET, POST } from "@/app/api/agent/rules/route";

describe("/api/agent/rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockValidateCSRFRequest.mockReturnValue(true);
    mockUserRateLimitResponse.mockResolvedValue(null);
    mockAuditLog.mockResolvedValue(undefined);
  });

  it("lists rules for the authenticated user", async () => {
    mockRuleFindMany.mockResolvedValue([{ id: "rule-1", name: "DEWA Tracker" }]);

    const res = await GET();
    const json = (await res.json()) as { rules: Array<{ id: string }> };

    expect(res.status).toBe(200);
    expect(json.rules).toHaveLength(1);
    expect(mockRuleFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "user-1" } }),
    );
  });

  it("creates a new Life-Ops rule with CSRF and validation", async () => {
    mockRuleCreate.mockResolvedValue({
      id: "rule-2",
      name: "DEWA Bills",
      trigger: "EMAIL_RECEIVED",
    });

    const req = new NextRequest("http://localhost:3000/api/agent/rules", {
      method: "POST",
      body: JSON.stringify({
        name: "DEWA Bills",
        instruction: "Extract bill amount and create a reminder 3 days before due date.",
        trigger: "EMAIL_RECEIVED",
        filterKeyword: "DEWA",
      }),
    });
    const res = await POST(req);

    expect(res.status).toBe(201);
    expect(mockRuleCreate).toHaveBeenCalledTimes(1);
    expect(mockAuditLog).toHaveBeenCalledTimes(1);
  });
});
