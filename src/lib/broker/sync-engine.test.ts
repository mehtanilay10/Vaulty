import { beforeEach, describe, expect, it, vi } from "vitest";

import { encryptBrokerSecret } from "./crypto";

const mockPrisma = vi.hoisted(() => ({
  brokerConnection: {
    findUnique: vi.fn(),
    update: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
  },
  wealthAccount: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  brokerHolding: {
    deleteMany: vi.fn(),
    createMany: vi.fn(),
    aggregate: vi.fn(),
  },
  wealthTransaction: {
    findMany: vi.fn(),
    createMany: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
  $executeRaw: vi.fn(),
  $transaction: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/notifications", () => ({
  createNotification: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("./zerodha", () => ({
  fetchZerodhaEquityHoldings: vi.fn().mockResolvedValue([
    {
      assetClass: "EQUITY",
      symbol: "INFY",
      isin: "INE009A01021",
      exchange: "NSE",
      instrumentName: "INFY",
      folio: null,
      quantity: 10,
      t1Quantity: 0,
      averagePrice: 1400,
      lastPrice: 1600,
      investedValue: 14000,
      currentValue: 16000,
      pnl: 2000,
      dayChange: null,
      dayChangePct: null,
    },
  ]),
  fetchZerodhaMfHoldings: vi.fn().mockResolvedValue([]),
  fetchZerodhaDailyTrades: vi.fn().mockResolvedValue([
    {
      externalTradeId: "zerodha:eq:T1",
      brokerSource: "ZERODHA_API",
      assetClass: "EQUITY",
      type: "PURCHASE",
      date: new Date("2026-11-30T05:00:00.000Z"),
      symbol: "INFY",
      isin: null,
      exchange: "NSE",
      units: 10,
      price: 1400,
      amount: 14000,
      description: "Bought 10 INFY (NSE)",
      referenceNumber: "O1",
    },
  ]),
  fetchZerodhaMfOrders: vi.fn().mockResolvedValue([]),
}));

import { createNotification } from "@/lib/notifications";

import { syncBrokerConnection } from "./sync-engine";

describe("broker sync engine", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUTH_SECRET = "0123456789abcdef0123456789abcdef";
    mockPrisma.$transaction.mockImplementation(async (cb: (tx: typeof mockPrisma) => unknown) =>
      cb(mockPrisma),
    );
  });

  it("marks expired OAuth connections as RECONNECT_REQUIRED and notifies without API calls", async () => {
    mockPrisma.brokerConnection.findUnique.mockResolvedValue({
      id: "conn-1",
      ownerId: "user-1",
      label: "Zerodha",
      provider: "ZERODHA",
      authMode: "OAUTH_DAILY",
      status: "CONNECTED",
      apiKeyEncrypted: encryptBrokerSecret("k"),
      accessTokenEncrypted: encryptBrokerSecret("t"),
      tokenExpiresAt: new Date(Date.now() - 60_000),
      syncStocks: true,
      syncMutualFunds: false,
    });

    const result = await syncBrokerConnection("conn-1");
    expect(result.status).toBe("RECONNECT_REQUIRED");
    expect(mockPrisma.brokerConnection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "RECONNECT_REQUIRED" }),
      }),
    );
    expect(createNotification).toHaveBeenCalledWith(
      expect.objectContaining({ type: "BROKER_RECONNECT_REQUIRED" }),
    );
  });

  it("reconciles holdings, sets authoritative market balance, and skips duplicate trades", async () => {
    mockPrisma.brokerConnection.findUnique.mockResolvedValue({
      id: "conn-2",
      ownerId: "user-1",
      label: "Zerodha",
      provider: "ZERODHA",
      authMode: "OAUTH_DAILY",
      status: "CONNECTED",
      brokerUserId: "AB1234",
      apiKeyEncrypted: encryptBrokerSecret("k"),
      accessTokenEncrypted: encryptBrokerSecret("t"),
      tokenExpiresAt: new Date(Date.now() + 3_600_000),
      syncStocks: true,
      syncMutualFunds: false,
      stockAccountId: "acc-1",
      mfAccountId: null,
      historicalBackfilledAt: null,
    });

    mockPrisma.wealthAccount.findFirst.mockResolvedValue({ id: "acc-1" });
    mockPrisma.brokerConnection.count.mockResolvedValue(0);
    mockPrisma.brokerHolding.aggregate.mockResolvedValue({
      _sum: { currentValue: "16000.00" },
    });
    mockPrisma.wealthTransaction.findMany.mockResolvedValue([
      {
        externalTradeId: "zerodha:eq:T1",
        amount: "14000.00",
        currency: "INR",
        type: "PURCHASE",
        date: new Date("2026-11-30T05:00:00.000Z"),
        referenceNumber: "O1",
        description: "Bought 10 INFY (NSE)",
      },
    ]);

    const result = await syncBrokerConnection("conn-2");
    expect(result.status).toBe("CONNECTED");
    expect(result.summary).toMatchObject({
      equityHoldingsCount: 1,
      equityPortfolioValue: 16000,
      tradesImported: 0,
      tradesSkippedDuplicate: 1,
    });
    expect(mockPrisma.wealthAccount.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "acc-1" },
        data: expect.objectContaining({ currentBalance: "16000.00" }),
      }),
    );
    expect(mockPrisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 10_000,
      timeout: 30_000,
    });
    expect(mockPrisma.wealthTransaction.createMany).not.toHaveBeenCalled();
  });
});
