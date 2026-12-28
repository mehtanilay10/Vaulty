import type { BrokerConnection, Prisma } from "@prisma/client";

import { decryptBrokerSecret } from "@/lib/broker/crypto";
import {
  BrokerAuthExpiredError,
  type BrokerSyncSummary,
  type NormalizedBrokerHolding,
  type NormalizedBrokerTrade,
} from "@/lib/broker/types";
import {
  fetchUpstoxEquityHoldings,
  fetchUpstoxHistoricalTrades,
  fetchUpstoxMfHoldings,
  fetchUpstoxMfOrders,
} from "@/lib/broker/upstox";
import {
  fetchZerodhaDailyTrades,
  fetchZerodhaEquityHoldings,
  fetchZerodhaMfHoldings,
  fetchZerodhaMfOrders,
} from "@/lib/broker/zerodha";
import { removeDuplicateTransactions } from "@/lib/gmail/dedupe-transactions";
import { createNotification } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";

export interface SyncBrokerConnectionResult {
  connectionId: string;
  provider: "ZERODHA" | "UPSTOX";
  status: "CONNECTED" | "RECONNECT_REQUIRED" | "DISCONNECTED";
  summary?: BrokerSyncSummary;
  error?: string;
}

async function notifyReconnectRequired(connection: BrokerConnection, message: string) {
  const dayKey = new Date().toISOString().slice(0, 10);
  const providerLabel = connection.provider === "ZERODHA" ? "Zerodha" : "Upstox";
  await createNotification({
    userId: connection.ownerId,
    type: "BROKER_RECONNECT_REQUIRED",
    title: `${providerLabel} session expired`,
    message: `${connection.label}: ${message}`,
    actionUrl: "/my-vault/wealth/brokers",
    idempotencyKey: `broker-reconnect:${connection.ownerId}:${connection.id}:${dayKey}`,
    metadata: {
      connectionId: connection.id,
      provider: connection.provider,
    },
  });
}

async function markReconnectRequired(connection: BrokerConnection, message: string) {
  await prisma.brokerConnection.update({
    where: { id: connection.id },
    data: {
      status: "RECONNECT_REQUIRED",
      accessTokenEncrypted: null,
      lastSyncError: message,
    },
  });
  await notifyReconnectRequired(connection, message).catch((err) => {
    console.error("[broker-sync] Failed to create reconnect notification:", err);
  });
}

async function ensureLinkedAccount(
  connection: BrokerConnection,
  kind: "STOCK" | "MF",
): Promise<string> {
  const existingId = kind === "STOCK" ? connection.stockAccountId : connection.mfAccountId;
  if (existingId) {
    const owned = await prisma.wealthAccount.findFirst({
      where: { id: existingId, ownerId: connection.ownerId },
      select: { id: true },
    });
    if (owned) return owned.id;
  }

  const providerName = connection.provider === "ZERODHA" ? "Zerodha" : "Upstox";
  const account = await prisma.wealthAccount.create({
    data: {
      ownerId: connection.ownerId,
      name: kind === "STOCK" ? `${connection.label} Equity` : `${connection.label} Mutual Funds`,
      type: kind === "STOCK" ? "STOCK_PORTFOLIO" : "MUTUAL_FUND",
      status: "ACTIVE",
      currentBalance: "0.00",
      currency: "INR",
      broker: providerName,
      dematAccount: connection.brokerUserId || null,
      notes: `Auto-synced from ${providerName} (${connection.label}).`,
    },
  });

  await prisma.brokerConnection.update({
    where: { id: connection.id },
    data: kind === "STOCK" ? { stockAccountId: account.id } : { mfAccountId: account.id },
  });

  return account.id;
}

interface PreparedSegment {
  accountId: string;
  assetClass: "EQUITY" | "MUTUAL_FUND";
  holdings: NormalizedBrokerHolding[];
  uniqueTrades: NormalizedBrokerTrade[];
  totalTradesCount: number;
  segmentMarketValue: number;
  hasOtherConnections: boolean;
}

async function prepareSegment(params: {
  connection: BrokerConnection;
  accountId: string;
  assetClass: "EQUITY" | "MUTUAL_FUND";
  holdings: NormalizedBrokerHolding[];
  trades: NormalizedBrokerTrade[];
}): Promise<PreparedSegment> {
  const { connection, accountId, assetClass, holdings, trades } = params;
  const segmentMarketValue = Number(
    holdings.reduce((sum, h) => sum + Number(h.currentValue || 0), 0).toFixed(2),
  );

  const otherConnCount = await prisma.brokerConnection.count({
    where: {
      id: { not: connection.id },
      OR: [{ stockAccountId: accountId }, { mfAccountId: accountId }],
    },
  });

  let uniqueTrades: NormalizedBrokerTrade[] = [];
  if (trades.length > 0) {
    const minTradeTime = Math.min(...trades.map((t) => t.date.getTime())) - 48 * 60 * 60 * 1000;
    const maxTradeTime = Math.max(...trades.map((t) => t.date.getTime())) + 48 * 60 * 60 * 1000;

    const existingRecent = await prisma.wealthTransaction.findMany({
      where: {
        accountId,
        date: {
          gte: new Date(minTradeTime),
          lte: new Date(maxTradeTime),
        },
      },
      select: {
        externalTradeId: true,
        amount: true,
        currency: true,
        type: true,
        date: true,
        referenceNumber: true,
        description: true,
      },
    });

    const existingExternalIds = new Set(
      existingRecent.map((row) => row.externalTradeId).filter((id): id is string => Boolean(id)),
    );
    const notExactDupes = trades.filter((t) => !existingExternalIds.has(t.externalTradeId));
    uniqueTrades = removeDuplicateTransactions(
      notExactDupes.map((t) => ({ ...t, currency: "INR" })),
      existingRecent,
    );
  }

  return {
    accountId,
    assetClass,
    holdings,
    uniqueTrades,
    totalTradesCount: trades.length,
    segmentMarketValue,
    hasOtherConnections: otherConnCount > 0,
  };
}

async function persistSegmentInTx(
  dbTx: Prisma.TransactionClient,
  connection: BrokerConnection,
  segment: PreparedSegment,
  syncedAt: Date,
): Promise<{ portfolioValue: number; tradesImported: number; tradesSkippedDuplicate: number }> {
  const { accountId, assetClass, holdings, uniqueTrades, totalTradesCount, segmentMarketValue } =
    segment;

  // Replace holdings snapshot for this (account, connection, assetClass)
  await dbTx.brokerHolding.deleteMany({
    where: { accountId, connectionId: connection.id, assetClass },
  });

  if (holdings.length > 0) {
    await dbTx.brokerHolding.createMany({
      data: holdings.map((h) => ({
        accountId,
        connectionId: connection.id,
        assetClass: h.assetClass,
        symbol: h.symbol.slice(0, 80),
        isin: h.isin ? h.isin.slice(0, 32) : null,
        exchange: (h.exchange || "").slice(0, 24),
        instrumentName: h.instrumentName.slice(0, 240),
        folio: h.folio ? h.folio.slice(0, 64) : null,
        quantity: h.quantity.toFixed(4),
        t1Quantity: h.t1Quantity.toFixed(4),
        averagePrice: h.averagePrice.toFixed(4),
        lastPrice: h.lastPrice.toFixed(4),
        investedValue: h.investedValue.toFixed(2),
        currentValue: h.currentValue.toFixed(2),
        pnl: h.pnl.toFixed(2),
        dayChange: h.dayChange === null ? null : h.dayChange.toFixed(2),
        dayChangePct: h.dayChangePct === null ? null : h.dayChangePct.toFixed(4),
        lastSyncedAt: syncedAt,
      })),
      skipDuplicates: true,
    });
  }

  let totalMarketValue = segmentMarketValue;
  if (segment.hasOtherConnections) {
    const aggregate = await dbTx.brokerHolding.aggregate({
      where: { accountId },
      _sum: { currentValue: true },
    });
    totalMarketValue = Number(aggregate._sum.currentValue ?? 0);
  }

  await dbTx.wealthAccount.update({
    where: { id: accountId },
    data: {
      currentBalance: totalMarketValue.toFixed(2),
      holdingsLastSyncedAt: syncedAt,
      ...(connection.brokerUserId ? { dematAccount: connection.brokerUserId } : {}),
    },
  });

  let insertedCount = 0;
  if (uniqueTrades.length > 0) {
    const result = await dbTx.wealthTransaction.createMany({
      data: uniqueTrades.map((t) => ({
        accountId,
        type: t.type,
        amount: t.amount.toFixed(2),
        currency: "INR",
        description: t.description.slice(0, 240),
        referenceNumber: t.referenceNumber,
        externalTradeId: t.externalTradeId,
        brokerSource: t.brokerSource,
        date: t.date,
        balanceAfter: totalMarketValue.toFixed(2),
        category: assetClass === "MUTUAL_FUND" ? "Mutual Fund" : "Equity",
        subcategory: t.exchange,
        units: t.units > 0 ? t.units.toFixed(4) : null,
        navPrice: t.price > 0 ? t.price.toFixed(4) : null,
        notes: t.isin ? `ISIN: ${t.isin}` : null,
      })),
      skipDuplicates: true,
    });
    insertedCount = result.count;
  }

  return {
    portfolioValue: totalMarketValue,
    tradesImported: insertedCount,
    tradesSkippedDuplicate: totalTradesCount - insertedCount,
  };
}

export async function syncBrokerConnection(
  connectionId: string,
): Promise<SyncBrokerConnectionResult> {
  const connection = await prisma.brokerConnection.findUnique({
    where: { id: connectionId },
  });

  if (!connection) {
    throw new Error("Broker connection not found.");
  }

  if (connection.status === "DISCONNECTED") {
    return {
      connectionId: connection.id,
      provider: connection.provider,
      status: "DISCONNECTED",
    };
  }

  const now = new Date();
  if (
    !connection.accessTokenEncrypted ||
    (connection.authMode === "OAUTH_DAILY" &&
      connection.tokenExpiresAt &&
      connection.tokenExpiresAt.getTime() <= now.getTime())
  ) {
    const message = "Daily broker access token expired. Click Reconnect to refresh and sync.";
    await markReconnectRequired(connection, message);
    return {
      connectionId: connection.id,
      provider: connection.provider,
      status: "RECONNECT_REQUIRED",
      error: message,
    };
  }

  let accessToken: string;
  let apiKey = "";
  try {
    accessToken = decryptBrokerSecret(connection.accessTokenEncrypted);
    if (connection.provider === "ZERODHA") {
      apiKey = decryptBrokerSecret(connection.apiKeyEncrypted);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Stored credentials could not be read.";
    await markReconnectRequired(connection, message);
    return {
      connectionId: connection.id,
      provider: connection.provider,
      status: "RECONNECT_REQUIRED",
      error: message,
    };
  }

  let equityHoldings: NormalizedBrokerHolding[] = [];
  let mfHoldings: NormalizedBrokerHolding[] = [];
  let equityTrades: NormalizedBrokerTrade[] = [];
  let mfTrades: NormalizedBrokerTrade[] = [];

  try {
    if (connection.provider === "ZERODHA") {
      const [eqH, mfH, eqT, mfT] = await Promise.all([
        connection.syncStocks
          ? fetchZerodhaEquityHoldings(apiKey, accessToken)
          : Promise.resolve([]),
        connection.syncMutualFunds
          ? fetchZerodhaMfHoldings(apiKey, accessToken)
          : Promise.resolve([]),
        connection.syncStocks ? fetchZerodhaDailyTrades(apiKey, accessToken) : Promise.resolve([]),
        connection.syncMutualFunds
          ? fetchZerodhaMfOrders(apiKey, accessToken)
          : Promise.resolve([]),
      ]);
      equityHoldings = eqH;
      mfHoldings = mfH;
      equityTrades = eqT;
      mfTrades = mfT;
    } else {
      // Upstox: initial backfill pulls up to 3 Indian financial years; incremental pulls from lastTradeSyncedAt - 3d
      const lookbackStart = new Date(now);
      if (!connection.historicalBackfilledAt) {
        const istNow = new Date(now.getTime() + 330 * 60 * 1000);
        const currentFyStartYear =
          istNow.getUTCMonth() + 1 >= 4 ? istNow.getUTCFullYear() : istNow.getUTCFullYear() - 1;
        // Start on April 1 two financial years prior (covers current + 2 previous FYs = 3 FY limit).
        lookbackStart.setTime(Date.UTC(currentFyStartYear - 2, 3, 1, 0, 0, 0));
      } else if (connection.lastTradeSyncedAt) {
        lookbackStart.setTime(connection.lastTradeSyncedAt.getTime() - 3 * 24 * 60 * 60 * 1000);
      } else {
        lookbackStart.setUTCDate(lookbackStart.getUTCDate() - 7);
      }

      const [eqH, mfH, histTrades, mfOrders] = await Promise.all([
        connection.syncStocks ? fetchUpstoxEquityHoldings(accessToken) : Promise.resolve([]),
        connection.syncMutualFunds ? fetchUpstoxMfHoldings(accessToken) : Promise.resolve([]),
        connection.syncStocks || connection.syncMutualFunds
          ? fetchUpstoxHistoricalTrades(accessToken, lookbackStart, now)
          : Promise.resolve([]),
        connection.syncMutualFunds ? fetchUpstoxMfOrders(accessToken) : Promise.resolve([]),
      ]);

      equityHoldings = eqH;
      mfHoldings = mfH;
      equityTrades = connection.syncStocks
        ? histTrades.filter((t) => t.assetClass === "EQUITY")
        : [];
      const combinedMf = new Map<string, NormalizedBrokerTrade>();
      if (connection.syncMutualFunds) {
        for (const t of histTrades.filter((item) => item.assetClass === "MUTUAL_FUND")) {
          combinedMf.set(t.externalTradeId, t);
        }
        for (const t of mfOrders) {
          combinedMf.set(t.externalTradeId, t);
        }
      }
      mfTrades = [...combinedMf.values()];
    }
  } catch (err) {
    if (err instanceof BrokerAuthExpiredError) {
      await markReconnectRequired(connection, err.message);
      return {
        connectionId: connection.id,
        provider: connection.provider,
        status: "RECONNECT_REQUIRED",
        error: err.message,
      };
    }

    const message = err instanceof Error ? err.message : "Broker sync failed.";
    await prisma.brokerConnection.update({
      where: { id: connection.id },
      data: { lastSyncError: message },
    });
    return {
      connectionId: connection.id,
      provider: connection.provider,
      status: connection.status,
      error: message,
    };
  }

  const syncedAt = new Date();
  const shouldSyncStockAccount =
    connection.syncStocks &&
    (Boolean(connection.stockAccountId) || equityHoldings.length > 0 || equityTrades.length > 0);
  const shouldSyncMfAccount =
    connection.syncMutualFunds &&
    (Boolean(connection.mfAccountId) || mfHoldings.length > 0 || mfTrades.length > 0);

  const [stockAccountId, mfAccountId] = await Promise.all([
    shouldSyncStockAccount ? ensureLinkedAccount(connection, "STOCK") : Promise.resolve(null),
    shouldSyncMfAccount ? ensureLinkedAccount(connection, "MF") : Promise.resolve(null),
  ]);

  const [preparedStock, preparedMf] = await Promise.all([
    stockAccountId
      ? prepareSegment({
          connection,
          accountId: stockAccountId,
          assetClass: "EQUITY",
          holdings: equityHoldings,
          trades: equityTrades,
        })
      : Promise.resolve(null),
    mfAccountId
      ? prepareSegment({
          connection,
          accountId: mfAccountId,
          assetClass: "MUTUAL_FUND",
          holdings: mfHoldings,
          trades: mfTrades,
        })
      : Promise.resolve(null),
  ]);

  const summary = await prisma.$transaction(
    async (dbTx) => {
      let equityPortfolioValue = 0;
      let mfPortfolioValue = 0;
      let tradesImported = 0;
      let tradesSkippedDuplicate = 0;

      if (preparedStock) {
        const res = await persistSegmentInTx(dbTx, connection, preparedStock, syncedAt);
        equityPortfolioValue = res.portfolioValue;
        tradesImported += res.tradesImported;
        tradesSkippedDuplicate += res.tradesSkippedDuplicate;
      }

      if (preparedMf) {
        const res = await persistSegmentInTx(dbTx, connection, preparedMf, syncedAt);
        mfPortfolioValue = res.portfolioValue;
        tradesImported += res.tradesImported;
        tradesSkippedDuplicate += res.tradesSkippedDuplicate;
      }

      const nextSummary: BrokerSyncSummary = {
        equityHoldingsCount: equityHoldings.length,
        mfHoldingsCount: mfHoldings.length,
        equityPortfolioValue,
        mfPortfolioValue,
        tradesImported,
        tradesSkippedDuplicate,
        syncedAt: syncedAt.toISOString(),
      };

      await dbTx.brokerConnection.update({
        where: { id: connection.id },
        data: {
          status: "CONNECTED",
          lastSyncedAt: syncedAt,
          lastTradeSyncedAt: syncedAt,
          historicalBackfilledAt: connection.historicalBackfilledAt ?? syncedAt,
          lastSyncError: null,
          lastSyncSummary: nextSummary as unknown as Prisma.InputJsonValue,
        },
      });

      await dbTx.auditLog.create({
        data: {
          action: "BROKER_SYNC",
          userId: connection.ownerId,
          metadata: JSON.stringify({
            connectionId: connection.id,
            provider: connection.provider,
            ...nextSummary,
          }),
        },
      });

      return nextSummary;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  return {
    connectionId: connection.id,
    provider: connection.provider,
    status: "CONNECTED",
    summary,
  };
}

export async function syncAllBrokerConnections() {
  const startedAt = new Date();
  const connections = await prisma.brokerConnection.findMany({
    where: { status: "CONNECTED" },
    select: { id: true },
    orderBy: { updatedAt: "asc" },
  });

  const results: SyncBrokerConnectionResult[] = [];
  const concurrency = 3;
  for (let i = 0; i < connections.length; i += concurrency) {
    const batch = connections.slice(i, i + concurrency);
    const settled = await Promise.allSettled(batch.map((conn) => syncBrokerConnection(conn.id)));
    for (const outcome of settled) {
      if (outcome.status === "fulfilled") {
        results.push(outcome.value);
      } else {
        results.push({
          connectionId: "unknown",
          provider: "ZERODHA",
          status: "RECONNECT_REQUIRED",
          error: outcome.reason instanceof Error ? outcome.reason.message : "Sync failed",
        });
      }
    }
  }

  return {
    startedAt,
    completedAt: new Date(),
    connectionsProcessed: results.length,
    synced: results.filter((r) => r.status === "CONNECTED" && !r.error).length,
    reconnectRequired: results.filter((r) => r.status === "RECONNECT_REQUIRED").length,
    errors: results.filter((r) => r.error).map((r) => `${r.provider}: ${r.error}`),
    results,
  };
}
