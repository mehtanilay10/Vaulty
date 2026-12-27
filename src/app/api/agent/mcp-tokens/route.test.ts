import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const {
  mockGetCurrentUser,
  mockValidateCSRFRequest,
  mockUserRateLimitResponse,
  mockMcpTokenCount,
  mockMcpTokenCreate,
  mockMcpTokenFindMany,
  mockCreateAuditLog,
} = vi.hoisted(() => ({
  mockGetCurrentUser: vi.fn(),
  mockValidateCSRFRequest: vi.fn(),
  mockUserRateLimitResponse: vi.fn(),
  mockMcpTokenCount: vi.fn(),
  mockMcpTokenCreate: vi.fn(),
  mockMcpTokenFindMany: vi.fn(),
  mockCreateAuditLog: vi.fn(),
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

vi.mock("@/lib/audit-log", () => ({
  createAuditLog: mockCreateAuditLog,
  extractIpAddress: () => "127.0.0.1",
  extractUserAgent: () => "vitest",
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    mcpToken: {
      count: mockMcpTokenCount,
      create: mockMcpTokenCreate,
      findMany: mockMcpTokenFindMany,
    },
  },
}));

import { GET, POST } from "@/app/api/agent/mcp-tokens/route";

describe("/api/agent/mcp-tokens", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockValidateCSRFRequest.mockReturnValue(true);
    mockUserRateLimitResponse.mockResolvedValue(null);
    mockCreateAuditLog.mockResolvedValue(undefined);
  });

  it("returns 401 on GET when unauthenticated", async () => {
    mockGetCurrentUser.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("returns 403 on POST when CSRF check fails", async () => {
    mockValidateCSRFRequest.mockReturnValue(false);
    const req = new NextRequest("http://localhost/api/agent/mcp-tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Claude", scopes: ["documents:read"] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("creates a scoped SHA-256 hashed MCP token and returns plaintext once", async () => {
    mockMcpTokenCount.mockResolvedValue(0);
    mockMcpTokenCreate.mockImplementation(async ({ data }) => ({
      id: "mcp-1",
      name: data.name,
      tokenPrefix: data.tokenPrefix,
      scopes: data.scopes,
      expiresAt: data.expiresAt,
      lastUsedAt: null,
      lastUsedIp: null,
      revokedAt: null,
      createdAt: new Date("2026-12-27T00:00:00Z"),
    }));

    const req = new NextRequest("http://localhost/api/agent/mcp-tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Claude Desktop",
        scopes: ["documents:read", "wealth:read"],
        expiresInDays: 90,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.token).toMatch(/^vlt_mcp_/);
    expect(json.record.name).toBe("Claude Desktop");
    expect(json.record.tokenHash).toBeUndefined();
    expect(mockMcpTokenCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tokenHash: expect.stringMatching(/^[0-9a-f]{64}$/),
        }),
      }),
    );
  });
});
