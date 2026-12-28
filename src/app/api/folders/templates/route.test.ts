import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authModule from "@/auth";
import * as auditLogModule from "@/lib/audit-log";
import * as csrfModule from "@/lib/csrf";
import { HOUSEHOLD_FOLDER_TEMPLATES } from "@/lib/folder-templates";
import { prisma } from "@/lib/prisma";
import * as rateLimitModule from "@/lib/security-rate-limit";

import { POST } from "./route";

vi.mock("@/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/csrf", () => ({
  validateCSRFRequest: vi.fn(),
}));

vi.mock("@/lib/security-rate-limit", () => ({
  userRateLimitResponse: vi.fn(),
}));

vi.mock("@/lib/audit-log", () => ({
  createAuditLog: vi.fn().mockResolvedValue(undefined),
  extractIpAddress: vi.fn(() => "127.0.0.1"),
  extractUserAgent: vi.fn(() => "vitest"),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    folder: {
      findMany: vi.fn(),
      createMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
  },
}));

describe("POST /api/folders/templates", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimitModule.userRateLimitResponse).mockResolvedValue(null);
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce(null);
    const req = new NextRequest("http://localhost:3000/api/folders/templates", {
      method: "POST",
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("returns 403 when CSRF validation fails", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({ id: "u-1" } as never);
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(false);
    const req = new NextRequest("http://localhost:3000/api/folders/templates", {
      method: "POST",
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("returns 400 when unknown template IDs are supplied", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({ id: "u-1" } as never);
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(true);
    const req = new NextRequest("http://localhost:3000/api/folders/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateIds: ["nonexistent-template"] }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
    expect(prisma.folder.createMany).not.toHaveBeenCalled();
  });

  it("creates only missing starter folders idempotently", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({ id: "u-1" } as never);
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValueOnce(true);
    vi.mocked(prisma.folder.findMany)
      .mockResolvedValueOnce([{ id: "f-1", name: "tax & income" }] as never)
      .mockResolvedValueOnce([{ id: "f-1", name: "Tax & Income" }] as never);
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      defaultStorageProvider: "GOOGLE_DRIVE",
    } as never);
    vi.mocked(prisma.folder.createMany).mockResolvedValueOnce({ count: 5 } as never);

    const req = new NextRequest("http://localhost:3000/api/folders/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.createdCount).toBe(HOUSEHOLD_FOLDER_TEMPLATES.length - 1);
    expect(json.skippedCount).toBe(1);
    expect(prisma.folder.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          name: "Identity & Travel",
          ownerId: "u-1",
          parentId: null,
          storageFolderId: null,
        }),
      ]),
    });
    expect(auditLogModule.createAuditLog).toHaveBeenCalledTimes(1);
  });
});
