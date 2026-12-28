import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authModule from "@/auth";
import * as csrfModule from "@/lib/csrf";
import * as sessionValidation from "@/lib/session-validation";

import { POST } from "./route";

vi.mock("@/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/csrf", () => ({
  validateCSRFRequest: vi.fn(),
}));

vi.mock("@/lib/session-validation", () => ({
  invalidateUserSessions: vi.fn(),
}));

describe("POST /api/user/sessions/revoke", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce(null);
    const req = new NextRequest("http://localhost:3000/api/user/sessions/revoke", {
      method: "POST",
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("returns 403 when CSRF validation fails", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({ id: "user-1" } as never);
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(false);
    const req = new NextRequest("http://localhost:3000/api/user/sessions/revoke", {
      method: "POST",
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(sessionValidation.invalidateUserSessions).not.toHaveBeenCalled();
  });

  it("calls invalidateUserSessions to increment version and clear cache", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({ id: "user-1" } as never);
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(true);
    vi.mocked(sessionValidation.invalidateUserSessions).mockResolvedValueOnce();

    const req = new NextRequest("http://localhost:3000/api/user/sessions/revoke", {
      method: "POST",
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(sessionValidation.invalidateUserSessions).toHaveBeenCalledWith("user-1");
  });
});
