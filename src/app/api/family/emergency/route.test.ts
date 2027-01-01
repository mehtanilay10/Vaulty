import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetCurrentUser,
  mockValidateCSRFRequest,
  mockUserRateLimitResponse,
  mockMembershipFindUnique,
  mockGrantUpsert,
  mockGrantFindUnique,
  mockGrantUpdate,
  mockNotificationCreate,
  mockAuditLog,
} = vi.hoisted(() => ({
  mockGetCurrentUser: vi.fn(),
  mockValidateCSRFRequest: vi.fn(),
  mockUserRateLimitResponse: vi.fn(),
  mockMembershipFindUnique: vi.fn(),
  mockGrantUpsert: vi.fn(),
  mockGrantFindUnique: vi.fn(),
  mockGrantUpdate: vi.fn(),
  mockNotificationCreate: vi.fn(),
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
    familyMembership: { findUnique: mockMembershipFindUnique },
    emergencyAccessGrant: {
      upsert: mockGrantUpsert,
      findUnique: mockGrantFindUnique,
      update: mockGrantUpdate,
    },
    notification: { create: mockNotificationCreate },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        emergencyAccessGrant: { update: mockGrantUpdate },
        familyMembership: { findUnique: mockMembershipFindUnique, update: vi.fn() },
      }),
  },
}));

import { PATCH, POST } from "@/app/api/family/emergency/route";

describe("/api/family/emergency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue({ id: "owner-1" });
    mockValidateCSRFRequest.mockReturnValue(true);
    mockUserRateLimitResponse.mockResolvedValue(null);
    mockAuditLog.mockResolvedValue(undefined);
    mockNotificationCreate.mockResolvedValue({});
  });

  it("rejects designating a user who is not an active family member", async () => {
    mockMembershipFindUnique.mockResolvedValue(null);

    const req = new NextRequest("http://localhost:3000/api/family/emergency", {
      method: "POST",
      body: JSON.stringify({ contactId: "stranger-1", waitingPeriodDays: 7 }),
    });
    const res = await POST(req);

    expect(res.status).toBe(404);
    expect(mockGrantUpsert).not.toHaveBeenCalled();
  });

  it("allows designated contact to request emergency access and notifies owner", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "contact-1" });
    mockGrantFindUnique.mockResolvedValue({
      id: "grant-1",
      ownerId: "owner-1",
      contactId: "contact-1",
      waitingPeriodDays: 7,
      status: "IDLE",
      owner: { id: "owner-1", name: "Owner", email: "owner@example.com", image: null },
      contact: { id: "contact-1", name: "Contact", email: "contact@example.com", image: null },
    });
    mockGrantUpdate.mockResolvedValue({ id: "grant-1", status: "PENDING" });

    const req = new NextRequest("http://localhost:3000/api/family/emergency", {
      method: "PATCH",
      body: JSON.stringify({ id: "grant-1", action: "request" }),
    });
    const res = await PATCH(req);

    expect(res.status).toBe(200);
    expect(mockGrantUpdate).toHaveBeenCalledTimes(1);
    expect(mockNotificationCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: "owner-1" }),
      }),
    );
  });
});
