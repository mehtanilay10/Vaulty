import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authModule from "@/auth";
import * as csrfModule from "@/lib/csrf";
import * as familyRateLimit from "@/lib/family-rate-limit";
import * as familyService from "@/lib/family-service";

import { PATCH } from "./route";

vi.mock("@/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/csrf", () => ({
  validateCSRFRequest: vi.fn(),
}));

vi.mock("@/lib/family-rate-limit", () => ({
  rateLimit: vi.fn(),
  createRateLimitResponse: vi.fn(),
}));

vi.mock("@/lib/family-service", () => ({
  updateFamilyMembership: vi.fn(),
  revokeFamilyMembership: vi.fn(),
}));

vi.mock("@/lib/audit-log", () => ({
  createAuditLog: vi.fn().mockResolvedValue(undefined),
}));

describe("PATCH /api/family/members/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(familyRateLimit.rateLimit).mockResolvedValue({ allowed: true } as never);
  });

  it("accepts shareNotes as the sole shared module flag", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({ id: "owner-1" } as never);
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(true);
    vi.mocked(familyService.updateFamilyMembership).mockResolvedValueOnce({
      id: "mem-1",
      shareDocuments: false,
      shareWealth: false,
      shareCredentials: false,
      shareReminders: false,
      shareNotes: true,
    } as never);

    const req = new NextRequest("http://localhost:3000/api/family/members/mem-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shareNotes: true }),
    });

    const res = await PATCH(req, { params: Promise.resolve({ id: "mem-1" }) });
    expect(res.status).toBe(200);
    expect(familyService.updateFamilyMembership).toHaveBeenCalledWith({
      ownerId: "owner-1",
      membershipId: "mem-1",
      flags: {
        shareDocuments: false,
        shareWealth: false,
        shareCredentials: false,
        shareReminders: false,
        shareNotes: true,
        shareEmails: false,
      },
    });
  });
});
