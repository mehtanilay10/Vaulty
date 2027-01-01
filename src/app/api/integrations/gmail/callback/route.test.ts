import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetCurrentUser,
  mockVerifyGmailOAuthState,
  mockExchangeGmailCode,
  mockDecryptGmailRefreshToken,
  mockEncryptGmailRefreshToken,
  mockFindUnique,
  mockUpsert,
} = vi.hoisted(() => ({
  mockGetCurrentUser: vi.fn(),
  mockVerifyGmailOAuthState: vi.fn(),
  mockExchangeGmailCode: vi.fn(),
  mockDecryptGmailRefreshToken: vi.fn(),
  mockEncryptGmailRefreshToken: vi.fn(),
  mockFindUnique: vi.fn(),
  mockUpsert: vi.fn(),
}));

vi.mock("@/auth", () => ({
  getCurrentUser: mockGetCurrentUser,
}));

vi.mock("@/lib/gmail/oauth", () => ({
  verifyGmailOAuthState: mockVerifyGmailOAuthState,
  exchangeGmailCode: mockExchangeGmailCode,
  decryptGmailRefreshToken: mockDecryptGmailRefreshToken,
  encryptGmailRefreshToken: mockEncryptGmailRefreshToken,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: async (
      fn: (tx: {
        gmailConnection: { findUnique: typeof mockFindUnique; upsert: typeof mockUpsert };
      }) => Promise<void>,
    ) => fn({ gmailConnection: { findUnique: mockFindUnique, upsert: mockUpsert } }),
  },
}));

import { GET } from "@/app/api/integrations/gmail/callback/route";

describe("GET /api/integrations/gmail/callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockVerifyGmailOAuthState.mockReturnValue("user-1");
    mockEncryptGmailRefreshToken.mockReturnValue("v1.new.tag.ct");
    mockUpsert.mockResolvedValue({});
  });

  it("connects cleanly with a fresh refreshToken even when existing DB token cannot be decrypted", async () => {
    mockExchangeGmailCode.mockResolvedValue({
      email: "user@example.com",
      refreshToken: "fresh-refresh-token",
    });
    mockFindUnique.mockResolvedValue({
      ownerId: "user-1",
      emailAddress: "user@example.com",
      refreshTokenEncrypted: "v1.old.badtag.oldct",
    });
    mockDecryptGmailRefreshToken.mockImplementation(() => {
      throw new Error("Unsupported state or unable to authenticate data");
    });

    const req = new NextRequest(
      "http://localhost:3000/api/integrations/gmail/callback?code=abc&state=valid",
    );
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("gmail_connected=true");
    expect(mockDecryptGmailRefreshToken).not.toHaveBeenCalled();
    expect(mockUpsert).toHaveBeenCalledTimes(1);
  });

  it("redirects with connection_failed when no fresh refreshToken and existing token fails decryption", async () => {
    mockExchangeGmailCode.mockResolvedValue({
      email: "user@example.com",
      refreshToken: null,
    });
    mockFindUnique.mockResolvedValue({
      ownerId: "user-1",
      emailAddress: "user@example.com",
      refreshTokenEncrypted: "v1.old.badtag.oldct",
    });
    mockDecryptGmailRefreshToken.mockImplementation(() => {
      throw new Error("Unsupported state or unable to authenticate data");
    });

    const req = new NextRequest(
      "http://localhost:3000/api/integrations/gmail/callback?code=abc&state=valid",
    );
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("gmail_error=connection_failed");
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it("rejects callback when active session user does not match OAuth state userId", async () => {
    mockGetCurrentUser.mockResolvedValue({ id: "other-user" });

    const req = new NextRequest(
      "http://localhost:3000/api/integrations/gmail/callback?code=abc&state=valid",
    );
    const res = await GET(req);

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("gmail_error=invalid_callback");
    expect(mockExchangeGmailCode).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});
