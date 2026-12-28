import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authModule from "@/auth";
import * as csrfModule from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import * as rateLimitModule from "@/lib/security-rate-limit";
import { sha256Hex } from "@/lib/server-crypto";

import { POST } from "./route";

vi.mock("@/auth", () => ({
  auth: vi.fn(),
}));

vi.mock("@/lib/csrf", () => ({
  validateCSRFRequest: vi.fn(),
}));

vi.mock("@/lib/security-rate-limit", () => ({
  userRateLimitResponse: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    passwordVault: {
      findUnique: vi.fn(),
    },
  },
}));

describe("POST /api/user/app-lock/verify", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValue(true);
    vi.mocked(rateLimitModule.userRateLimitResponse).mockResolvedValue(null);
  });

  it("returns 403 when CSRF fails", async () => {
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(false);
    const req = new NextRequest("http://localhost:3000/api/user/app-lock/verify", {
      method: "POST",
      body: JSON.stringify({ pinHash: "abcd1234" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(authModule.auth).mockResolvedValueOnce(null as never);
    const req = new NextRequest("http://localhost:3000/api/user/app-lock/verify", {
      method: "POST",
      body: JSON.stringify({ pinHash: "abcd1234" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("returns 200 and wrappedKey when pinHash verifier matches", async () => {
    const clientPinHash = sha256Hex("1234");
    const storedVerifier = sha256Hex(`app-lock-verifier:${clientPinHash}`);

    vi.mocked(authModule.auth).mockResolvedValueOnce({
      user: { id: "user-1" },
    } as never);
    vi.mocked(prisma.passwordVault.findUnique).mockResolvedValueOnce({
      appLockPinHash: storedVerifier,
      appLockWrappedKey: "v2:salt:iv:wrapped",
    } as never);

    const req = new NextRequest("http://localhost:3000/api/user/app-lock/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pinHash: clientPinHash }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ valid: true, wrappedKey: "v2:salt:iv:wrapped" });
  });

  it("returns 401 when pinHash does not match", async () => {
    const storedVerifier = sha256Hex(`app-lock-verifier:${sha256Hex("1234")}`);

    vi.mocked(authModule.auth).mockResolvedValueOnce({
      user: { id: "user-1" },
    } as never);
    vi.mocked(prisma.passwordVault.findUnique).mockResolvedValueOnce({
      appLockPinHash: storedVerifier,
      appLockWrappedKey: null,
    } as never);

    const req = new NextRequest("http://localhost:3000/api/user/app-lock/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pinHash: sha256Hex("9999") }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.valid).toBe(false);
  });
});
