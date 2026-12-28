import { strFromU8, unzipSync } from "fflate";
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

vi.mock("@/lib/storage/factory", () => ({
  getProviderForDocument: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    wealthAccount: { findMany: vi.fn() },
    passwordVault: { findUnique: vi.fn() },
    reminder: { findMany: vi.fn() },
    notePage: { findMany: vi.fn() },
    document: { findMany: vi.fn() },
  },
}));

describe("GET /api/user/takeout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(rateLimitModule.userRateLimitResponse).mockResolvedValue(null);
  });

  it("returns 401 when unauthenticated", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce(null);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("includes notes and broker holdings in the generated ZIP archive", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({
      id: "user-1",
      email: "user@example.com",
    } as never);
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "user-1",
      name: "Test User",
      email: "user@example.com",
    } as never);
    vi.mocked(prisma.wealthAccount.findMany).mockResolvedValueOnce([
      {
        id: "acc-1",
        name: "Zerodha Stocks",
        type: "STOCK_PORTFOLIO",
        status: "ACTIVE",
        bankName: null,
        accountNumber: null,
        currentBalance: 150000,
        currency: "INR",
        creditLimit: null,
        dueDate: null,
        category: null,
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-02T00:00:00Z"),
        transactions: [],
        holdings: [
          {
            id: "hold-1",
            assetClass: "EQUITY",
            symbol: "INFY",
            isin: "INE009A01021",
            exchange: "NSE",
            instrumentName: "Infosys Ltd",
            folio: null,
            quantity: 10,
            t1Quantity: 0,
            averagePrice: 1400,
            lastPrice: 1500,
            investedValue: 14000,
            currentValue: 15000,
            pnl: 1000,
            dayChange: 100,
            dayChangePct: 0.67,
            lastSyncedAt: new Date("2026-11-30T00:00:00Z"),
          },
        ],
      },
    ] as never);
    vi.mocked(prisma.passwordVault.findUnique).mockResolvedValueOnce(null);
    vi.mocked(prisma.reminder.findMany).mockResolvedValueOnce([]);
    vi.mocked(prisma.notePage.findMany).mockResolvedValueOnce([
      {
        id: "note12345678",
        userId: "user-1",
        title: "Insurance Notes",
        content: "Policy renewal details",
        todos: [{ id: "t1", text: "Call agent", completed: true }],
        images: null,
        color: null,
        isPinned: true,
        isArchived: false,
        createdAt: new Date("2026-05-01T00:00:00Z"),
        updatedAt: new Date("2026-05-02T00:00:00Z"),
      },
    ] as never);
    vi.mocked(prisma.document.findMany).mockResolvedValueOnce([]);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/zip");

    const buf = new Uint8Array(await res.arrayBuffer());
    const files = unzipSync(buf);

    expect(files["wealth/broker-holdings.csv"]).toBeDefined();
    expect(strFromU8(files["wealth/broker-holdings.csv"])).toContain("INFY");
    expect(strFromU8(files["wealth/broker-holdings.csv"])).toContain("Infosys Ltd");

    expect(files["notes/notes.json"]).toBeDefined();
    expect(strFromU8(files["notes/notes.json"])).toContain("Insurance Notes");

    expect(files["notes/note1234_Insurance Notes.md"]).toBeDefined();
    const md = strFromU8(files["notes/note1234_Insurance Notes.md"]);
    expect(md).toContain("# Insurance Notes");
    expect(md).toContain("Policy renewal details");
    expect(md).toContain("- [x] Call agent");
  });

  it("neutralizes CSV formula injection payloads while preserving negative numbers", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({
      id: "user-1",
      email: "user@example.com",
    } as never);
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "user-1",
      name: "Test User",
      email: "user@example.com",
    } as never);
    vi.mocked(prisma.wealthAccount.findMany).mockResolvedValueOnce([
      {
        id: "acc-1",
        name: "=CMD('calc')",
        type: "CREDIT_CARD",
        status: "ACTIVE",
        bankName: null,
        accountNumber: null,
        currentBalance: -1250.5,
        currency: "INR",
        creditLimit: null,
        dueDate: null,
        category: "+SUM(A1:A2)",
        createdAt: new Date("2026-01-01T00:00:00Z"),
        updatedAt: new Date("2026-01-02T00:00:00Z"),
        transactions: [
          {
            id: "tx-1",
            date: new Date("2026-01-02T00:00:00Z"),
            type: "PAYMENT",
            amount: 500,
            currency: "INR",
            description: '@HYPERLINK("https://evil.example")',
            balanceAfter: -750.5,
            category: "-1+1",
            subcategory: "\t=2+2",
            referenceNumber: " =3+3",
            notes: null,
          },
        ],
        holdings: [],
      },
    ] as never);
    vi.mocked(prisma.passwordVault.findUnique).mockResolvedValueOnce(null);
    vi.mocked(prisma.reminder.findMany).mockResolvedValueOnce([]);
    vi.mocked(prisma.notePage.findMany).mockResolvedValueOnce([]);
    vi.mocked(prisma.document.findMany).mockResolvedValueOnce([]);

    const res = await GET();
    expect(res.status).toBe(200);
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));

    const accountsCsv = strFromU8(files["wealth/accounts.csv"]);
    expect(accountsCsv).toContain(`"'=CMD('calc')"`);
    expect(accountsCsv).toContain(`"'+SUM(A1:A2)"`);
    expect(accountsCsv).toContain(`"-1250.5"`);

    const txCsv = strFromU8(files["wealth/transactions.csv"]);
    expect(txCsv).toContain(`"'@HYPERLINK(""https://evil.example"")"`);
    expect(txCsv).toContain(`"'-1+1"`);
    expect(txCsv).toContain(`"'\t=2+2"`);
    expect(txCsv).toContain(`"' =3+3"`);
    expect(txCsv).toContain(`"-750.5"`);
  });
});
