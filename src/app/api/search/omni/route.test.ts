import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authModule from "@/auth";
import { prisma } from "@/lib/prisma";
import * as rateLimitModule from "@/lib/security-rate-limit";

import { GET } from "./route";

vi.mock("@/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/security-rate-limit", () => ({
  userRateLimitResponse: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    folderShare: { findFirst: vi.fn() },
    document: { findMany: vi.fn() },
    folder: { findMany: vi.fn() },
    wealthAccount: { findMany: vi.fn() },
    wealthTransaction: { findMany: vi.fn() },
    appCredential: { findMany: vi.fn() },
    bankCredential: { findMany: vi.fn() },
    reminder: { findMany: vi.fn() },
    notePage: { findMany: vi.fn() },
  },
}));

describe("GET /api/search/omni", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimitModule.userRateLimitResponse).mockResolvedValue(null);
    vi.mocked(prisma.folderShare.findFirst).mockResolvedValue(null);
    vi.mocked(prisma.document.findMany).mockResolvedValue([]);
    vi.mocked(prisma.folder.findMany).mockResolvedValue([]);
    vi.mocked(prisma.wealthAccount.findMany).mockResolvedValue([]);
    vi.mocked(prisma.wealthTransaction.findMany).mockResolvedValue([]);
    vi.mocked(prisma.appCredential.findMany).mockResolvedValue([]);
    vi.mocked(prisma.bankCredential.findMany).mockResolvedValue([]);
    vi.mocked(prisma.reminder.findMany).mockResolvedValue([]);
    vi.mocked(prisma.notePage.findMany).mockResolvedValue([]);
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce(null);
    const req = new NextRequest("http://localhost:3000/api/search/omni?q=passport");
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("returns notes and transactions alongside existing modules", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({
      id: "user-1",
      email: "user@example.com",
    } as never);

    vi.mocked(prisma.notePage.findMany).mockResolvedValueOnce([
      {
        id: "note-1",
        title: "Tax Checklist",
        content: "# Filing\nGather **W2** and interest certificates",
        isPinned: true,
        updatedAt: new Date(),
      },
    ] as never);

    vi.mocked(prisma.wealthTransaction.findMany).mockResolvedValueOnce([
      {
        id: "tx-1",
        accountId: "acc-1",
        type: "PAYMENT",
        amount: -1250,
        currency: "INR",
        description: "Tax Consultant Fee",
        date: new Date("2026-11-20T00:00:00Z"),
        category: "Taxes",
        account: { name: "HDFC Savings" },
      },
    ] as never);

    const req = new NextRequest("http://localhost:3000/api/search/omni?q=tax");
    const res = await GET(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.totalCount).toBe(2);
    expect(json.results.notes).toHaveLength(1);
    expect(json.results.notes[0]).toMatchObject({
      id: "note-1",
      title: "Tax Checklist",
      url: "/my-vault/notes?noteId=note-1",
      type: "note",
      meta: "Pinned Note",
    });
    expect(json.results.transactions).toHaveLength(1);
    expect(json.results.transactions[0]).toMatchObject({
      id: "tx-1",
      title: "Tax Consultant Fee",
      url: "/my-vault/wealth/accounts/acc-1",
      type: "transaction",
      meta: "Taxes",
    });
  });
});
