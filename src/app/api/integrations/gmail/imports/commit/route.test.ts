import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockGetCurrentUser,
  mockValidateCSRFRequest,
  mockEmailTxFindMany,
  mockWealthAccountFindMany,
  mockCreateAuditLog,
  mockTxWealthAccountFindMany,
  mockTxQueryRaw,
  mockTxCreateMany,
  mockTxExecuteRaw,
} = vi.hoisted(() => ({
  mockGetCurrentUser: vi.fn(),
  mockValidateCSRFRequest: vi.fn(),
  mockEmailTxFindMany: vi.fn(),
  mockWealthAccountFindMany: vi.fn(),
  mockCreateAuditLog: vi.fn(),
  mockTxWealthAccountFindMany: vi.fn(),
  mockTxQueryRaw: vi.fn(),
  mockTxCreateMany: vi.fn(),
  mockTxExecuteRaw: vi.fn(),
}));

vi.mock("@/auth", () => ({
  getCurrentUser: mockGetCurrentUser,
}));

vi.mock("@/lib/csrf", () => ({
  validateCSRFRequest: mockValidateCSRFRequest,
}));

vi.mock("@/lib/audit-log", () => ({
  createAuditLog: mockCreateAuditLog,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailTransactionImport: { findMany: mockEmailTxFindMany },
    wealthAccount: { findMany: mockWealthAccountFindMany },
    $transaction: async (
      fn: (tx: {
        wealthAccount: { findMany: typeof mockTxWealthAccountFindMany };
        $queryRaw: typeof mockTxQueryRaw;
        wealthTransaction: { createMany: typeof mockTxCreateMany };
        $executeRaw: typeof mockTxExecuteRaw;
      }) => Promise<number>,
    ) =>
      fn({
        wealthAccount: { findMany: mockTxWealthAccountFindMany },
        $queryRaw: mockTxQueryRaw,
        wealthTransaction: { createMany: mockTxCreateMany },
        $executeRaw: mockTxExecuteRaw,
      }),
  },
}));

import { POST } from "@/app/api/integrations/gmail/imports/commit/route";

describe("POST /api/integrations/gmail/imports/commit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentUser.mockResolvedValue({ id: "user-1" });
    mockValidateCSRFRequest.mockReturnValue(true);
    mockCreateAuditLog.mockResolvedValue(undefined);
  });

  it("atomically claims candidates via UNNEST and bulk-creates transactions", async () => {
    const candidates = [
      {
        id: "cand-1",
        ownerId: "user-1",
        type: "WITHDRAWAL",
        amount: 250,
        currency: "AED",
        description: "DEWA Bill",
        referenceNumber: "REF1",
        date: new Date("2026-12-20T00:00:00Z"),
        sourceProvider: "GMAIL",
        fromAddress: "alerts@emiratesnbd.com",
      },
      {
        id: "cand-2",
        ownerId: "user-1",
        type: "DEPOSIT",
        amount: 1000,
        currency: "AED",
        description: "Salary",
        referenceNumber: "REF2",
        date: new Date("2026-12-22T00:00:00Z"),
        sourceProvider: "GMAIL",
        fromAddress: "alerts@emiratesnbd.com",
      },
    ];
    mockEmailTxFindMany.mockResolvedValue(candidates);
    const acc = {
      id: "acc-1",
      ownerId: "user-1",
      name: "ENBD Checking",
      type: "SAVINGS_ACCOUNT",
      status: "ACTIVE",
      currency: "AED",
      currentBalance: 5000,
    };
    mockWealthAccountFindMany.mockResolvedValue([acc]);
    mockTxWealthAccountFindMany.mockResolvedValue([acc]);
    mockTxQueryRaw.mockResolvedValue([{ id: "cand-1" }, { id: "cand-2" }]);
    mockTxCreateMany.mockResolvedValue({ count: 2 });
    mockTxExecuteRaw.mockResolvedValue(1);

    const req = new NextRequest("http://localhost/api/integrations/gmail/imports/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [
          { candidateId: "cand-1", accountId: "acc-1" },
          { candidateId: "cand-2", accountId: "acc-1" },
        ],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ success: true, importedCount: 2, skippedCount: 0 });
    expect(mockTxCreateMany).toHaveBeenCalledTimes(1);
    const createCall = mockTxCreateMany.mock.calls[0][0];
    expect(createCall.data).toHaveLength(2);
    expect(createCall.data[0].balanceAfter).toBe("4750.00");
    expect(createCall.data[1].balanceAfter).toBe("5750.00");
    expect(mockTxExecuteRaw).toHaveBeenCalledTimes(1);
  });
});
