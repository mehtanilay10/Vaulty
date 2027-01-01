import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authModule from "@/auth";
import * as csrfModule from "@/lib/csrf";
import * as rateLimitModule from "@/lib/security-rate-limit";

import { POST } from "./route";

vi.mock("@/auth", () => ({
  auth: vi.fn(),
}));

vi.mock("@/lib/csrf", () => ({
  validateCSRFRequest: vi.fn(),
}));

vi.mock("@/lib/security-rate-limit", () => ({
  userRateLimitResponse: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    passwordVault: {
      findUnique: vi.fn(),
    },
  },
}));

describe("POST /api/passwords/change-master-password", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimitModule.userRateLimitResponse).mockResolvedValue(null);
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const req = new NextRequest("http://localhost:3000/api/passwords/change-master-password", {
      method: "POST",
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("returns 403 when CSRF validation fails", async () => {
    vi.mocked(authModule.auth).mockResolvedValueOnce({ user: { id: "user-1" } } as never);
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(false);
    const req = new NextRequest("http://localhost:3000/api/passwords/change-master-password", {
      method: "POST",
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("returns 400 when required fields are missing", async () => {
    vi.mocked(authModule.auth).mockResolvedValueOnce({ user: { id: "user-1" } } as never);
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(true);
    const req = new NextRequest("http://localhost:3000/api/passwords/change-master-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword: "old" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
