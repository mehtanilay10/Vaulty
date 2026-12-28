import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetCurrentUser,
  mockValidateCSRFRequest,
  mockUserRateLimitResponse,
  mockExecuteAgentActionRecord,
  mockRejectAgentActionRecord,
} = vi.hoisted(() => ({
  mockGetCurrentUser: vi.fn(),
  mockValidateCSRFRequest: vi.fn(),
  mockUserRateLimitResponse: vi.fn(),
  mockExecuteAgentActionRecord: vi.fn(),
  mockRejectAgentActionRecord: vi.fn(),
}));

vi.mock("@/auth", () => ({
  getCurrentUser: mockGetCurrentUser,
}));

vi.mock("@/lib/csrf", () => ({
  validateCSRFRequest: mockValidateCSRFRequest,
}));

vi.mock("@/lib/security-rate-limit", () => ({
  userRateLimitResponse: mockUserRateLimitResponse,
}));

vi.mock("@/lib/agent/tools", () => ({
  executeAgentActionRecord: mockExecuteAgentActionRecord,
  rejectAgentActionRecord: mockRejectAgentActionRecord,
}));

import { POST } from "@/app/api/agent/actions/[id]/route";

describe("POST /api/agent/actions/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockValidateCSRFRequest.mockReturnValue(true);
    mockUserRateLimitResponse.mockResolvedValue(null);
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const req = new NextRequest("http://localhost/api/agent/actions/a1", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "approve" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: "a1" }) });
    expect(res.status).toBe(401);
  });

  it("returns 403 when CSRF fails", async () => {
    mockValidateCSRFRequest.mockReturnValue(false);
    const req = new NextRequest("http://localhost/api/agent/actions/a1", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "approve" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: "a1" }) });
    expect(res.status).toBe(403);
  });

  it("executes action on approve and returns 200", async () => {
    mockExecuteAgentActionRecord.mockResolvedValue({
      id: "a1",
      status: "EXECUTED",
      title: "Reminder: Renew Ejari",
    });
    const req = new NextRequest("http://localhost/api/agent/actions/a1", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "approve" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: "a1" }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.action.status).toBe("EXECUTED");
    expect(mockExecuteAgentActionRecord).toHaveBeenCalledWith("a1", "user-1");
  });

  it("rejects action on reject and returns 200", async () => {
    mockRejectAgentActionRecord.mockResolvedValue({
      id: "a1",
      status: "REJECTED",
      title: "Reminder: Renew Ejari",
    });
    const req = new NextRequest("http://localhost/api/agent/actions/a1", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "reject" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: "a1" }) });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.action.status).toBe("REJECTED");
    expect(mockRejectAgentActionRecord).toHaveBeenCalledWith("a1", "user-1");
  });
});
