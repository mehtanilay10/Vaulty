import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { readJsonRecord } from "@/lib/api-validation";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { encryptBrokerSecret, sanitizeBrokerConnection } from "@/lib/broker/crypto";
import { syncBrokerConnection } from "@/lib/broker/sync-engine";
import { BrokerApiError, BrokerAuthExpiredError } from "@/lib/broker/types";
import { validateUpstoxAnalyticsToken } from "@/lib/broker/upstox";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";
import { normalizeOptionalString } from "@/lib/wealth";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [connections, investmentAccounts] = await Promise.all([
      prisma.brokerConnection.findMany({
        where: { ownerId: user.id },
        include: {
          stockAccount: {
            select: { id: true, name: true, currentBalance: true, currency: true },
          },
          mfAccount: {
            select: { id: true, name: true, currentBalance: true, currency: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.wealthAccount.findMany({
        where: {
          ownerId: user.id,
          type: { in: ["STOCK_PORTFOLIO", "MUTUAL_FUND"] },
        },
        select: {
          id: true,
          name: true,
          type: true,
          broker: true,
          currentBalance: true,
          currency: true,
        },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      connections: connections.map(sanitizeBrokerConnection),
      investmentAccounts,
    });
  } catch (error) {
    console.error("GET /api/integrations/brokers error:", error);
    return NextResponse.json({ error: "Failed to load broker connections." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.brokerConnect,
    });
    if (rateLimited) return rateLimited;

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const body = await readJsonRecord(req);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const id = normalizeOptionalString(body.id, 64);
    const providerRaw = String(body.provider || "").toUpperCase();
    if (providerRaw !== "ZERODHA" && providerRaw !== "UPSTOX") {
      return NextResponse.json({ error: "Provider must be ZERODHA or UPSTOX." }, { status: 400 });
    }
    const provider = providerRaw as "ZERODHA" | "UPSTOX";

    const authModeRaw = String(body.authMode || "OAUTH_DAILY").toUpperCase();
    if (authModeRaw !== "OAUTH_DAILY" && authModeRaw !== "ANALYTICS_TOKEN") {
      return NextResponse.json({ error: "Invalid authentication mode." }, { status: 400 });
    }
    if (provider === "ZERODHA" && authModeRaw === "ANALYTICS_TOKEN") {
      return NextResponse.json(
        { error: "Zerodha Kite Connect only supports daily OAuth login." },
        { status: 400 },
      );
    }
    const authMode = authModeRaw as "OAUTH_DAILY" | "ANALYTICS_TOKEN";

    const label =
      normalizeOptionalString(body.label, 120) || (provider === "ZERODHA" ? "Zerodha" : "Upstox");
    const syncStocks = body.syncStocks === undefined ? true : Boolean(body.syncStocks);
    const syncMutualFunds =
      body.syncMutualFunds === undefined ? true : Boolean(body.syncMutualFunds);

    if (!syncStocks && !syncMutualFunds) {
      return NextResponse.json(
        { error: "Select at least one portfolio segment (Stocks or Mutual Funds) to sync." },
        { status: 400 },
      );
    }

    const stockAccountId = normalizeOptionalString(body.stockAccountId, 64);
    const mfAccountId = normalizeOptionalString(body.mfAccountId, 64);

    if (stockAccountId) {
      const stockAcc = await prisma.wealthAccount.findFirst({
        where: { id: stockAccountId, ownerId: user.id, type: "STOCK_PORTFOLIO" },
        select: { id: true },
      });
      if (!stockAcc) {
        return NextResponse.json(
          { error: "Selected Stock Portfolio account was not found." },
          { status: 400 },
        );
      }
    }

    if (mfAccountId) {
      const mfAcc = await prisma.wealthAccount.findFirst({
        where: { id: mfAccountId, ownerId: user.id, type: "MUTUAL_FUND" },
        select: { id: true },
      });
      if (!mfAcc) {
        return NextResponse.json(
          { error: "Selected Mutual Fund account was not found." },
          { status: 400 },
        );
      }
    }

    const apiKey = normalizeOptionalString(body.apiKey, 256);
    const apiSecret = normalizeOptionalString(body.apiSecret, 512);
    const analyticsToken = normalizeOptionalString(body.analyticsToken, 4096);

    const existing = id
      ? await prisma.brokerConnection.findFirst({
          where: { id, ownerId: user.id },
        })
      : null;

    if (id && !existing) {
      return NextResponse.json({ error: "Broker connection not found." }, { status: 404 });
    }
    if (existing && existing.provider !== provider) {
      return NextResponse.json(
        { error: "Cannot change provider on an existing connection." },
        { status: 400 },
      );
    }

    if (authMode === "ANALYTICS_TOKEN") {
      if (!analyticsToken && !existing?.accessTokenEncrypted) {
        return NextResponse.json({ error: "Upstox Analytics Token is required." }, { status: 400 });
      }

      let validatedProfile: {
        brokerUserId: string | null;
        brokerUserName: string | null;
        expiresAt: Date;
      } | null = null;

      if (analyticsToken) {
        try {
          validatedProfile = await validateUpstoxAnalyticsToken(analyticsToken);
        } catch (err) {
          if (err instanceof BrokerAuthExpiredError || err instanceof BrokerApiError) {
            return NextResponse.json({ error: err.message }, { status: 400 });
          }
          return NextResponse.json(
            { error: "Failed to validate Upstox Analytics Token." },
            { status: 400 },
          );
        }
      }

      const saved = existing
        ? await prisma.brokerConnection.update({
            where: { id: existing.id },
            data: {
              label,
              authMode,
              syncStocks,
              syncMutualFunds,
              stockAccountId: syncStocks ? stockAccountId : null,
              mfAccountId: syncMutualFunds ? mfAccountId : null,
              ...(analyticsToken
                ? {
                    accessTokenEncrypted: encryptBrokerSecret(analyticsToken),
                    tokenExpiresAt: validatedProfile?.expiresAt ?? null,
                    brokerUserId: validatedProfile?.brokerUserId ?? existing.brokerUserId,
                    brokerUserName: validatedProfile?.brokerUserName ?? existing.brokerUserName,
                    status: "CONNECTED",
                    lastSyncError: null,
                  }
                : {}),
            },
            include: {
              stockAccount: {
                select: { id: true, name: true, currentBalance: true, currency: true },
              },
              mfAccount: {
                select: { id: true, name: true, currentBalance: true, currency: true },
              },
            },
          })
        : await prisma.brokerConnection.create({
            data: {
              ownerId: user.id,
              label,
              provider,
              authMode,
              status: "CONNECTED",
              brokerUserId: validatedProfile?.brokerUserId ?? null,
              brokerUserName: validatedProfile?.brokerUserName ?? null,
              accessTokenEncrypted: encryptBrokerSecret(analyticsToken!),
              tokenExpiresAt: validatedProfile?.expiresAt ?? null,
              syncStocks,
              syncMutualFunds,
              stockAccountId: syncStocks ? stockAccountId : null,
              mfAccountId: syncMutualFunds ? mfAccountId : null,
            },
            include: {
              stockAccount: {
                select: { id: true, name: true, currentBalance: true, currency: true },
              },
              mfAccount: {
                select: { id: true, name: true, currentBalance: true, currency: true },
              },
            },
          });

      await createAuditLog({
        userId: user.id,
        action: "BROKER_CONNECT",
        ipAddress: extractIpAddress(req),
        userAgent: extractUserAgent(req),
        metadata: {
          provider,
          connectionId: saved.id,
          authMode,
          created: !existing,
        },
      });

      const syncResult = await syncBrokerConnection(saved.id);
      const refreshed = await prisma.brokerConnection.findUnique({
        where: { id: saved.id },
        include: {
          stockAccount: {
            select: { id: true, name: true, currentBalance: true, currency: true },
          },
          mfAccount: {
            select: { id: true, name: true, currentBalance: true, currency: true },
          },
        },
      });

      return NextResponse.json(
        {
          connection: sanitizeBrokerConnection(refreshed ?? saved),
          syncResult,
        },
        { status: existing ? 200 : 201 },
      );
    }

    // OAUTH_DAILY mode (Zerodha or Upstox)
    const hasKey = Boolean(apiKey || existing?.apiKeyEncrypted);
    const hasSecret = Boolean(apiSecret || existing?.apiSecretEncrypted);
    if (!hasKey || !hasSecret) {
      return NextResponse.json(
        { error: "Both API Key and API Secret are required." },
        { status: 400 },
      );
    }

    const saved = existing
      ? await prisma.brokerConnection.update({
          where: { id: existing.id },
          data: {
            label,
            authMode,
            syncStocks,
            syncMutualFunds,
            stockAccountId: syncStocks ? stockAccountId : null,
            mfAccountId: syncMutualFunds ? mfAccountId : null,
            ...(apiKey ? { apiKeyEncrypted: encryptBrokerSecret(apiKey) } : {}),
            ...(apiSecret ? { apiSecretEncrypted: encryptBrokerSecret(apiSecret) } : {}),
            // Reset access token if API key changed
            ...(apiKey
              ? {
                  accessTokenEncrypted: null,
                  tokenExpiresAt: null,
                  status: "DISCONNECTED",
                }
              : {}),
          },
          include: {
            stockAccount: {
              select: { id: true, name: true, currentBalance: true, currency: true },
            },
            mfAccount: {
              select: { id: true, name: true, currentBalance: true, currency: true },
            },
          },
        })
      : await prisma.brokerConnection.create({
          data: {
            ownerId: user.id,
            label,
            provider,
            authMode,
            status: "DISCONNECTED",
            apiKeyEncrypted: encryptBrokerSecret(apiKey!),
            apiSecretEncrypted: encryptBrokerSecret(apiSecret!),
            syncStocks,
            syncMutualFunds,
            stockAccountId: syncStocks ? stockAccountId : null,
            mfAccountId: syncMutualFunds ? mfAccountId : null,
          },
          include: {
            stockAccount: {
              select: { id: true, name: true, currentBalance: true, currency: true },
            },
            mfAccount: {
              select: { id: true, name: true, currentBalance: true, currency: true },
            },
          },
        });

    const connectUrl =
      provider === "ZERODHA"
        ? `/api/integrations/brokers/zerodha/connect?connectionId=${encodeURIComponent(saved.id)}`
        : `/api/integrations/brokers/upstox/connect?connectionId=${encodeURIComponent(saved.id)}`;

    return NextResponse.json(
      {
        connection: sanitizeBrokerConnection(saved),
        connectUrl,
      },
      { status: existing ? 200 : 201 },
    );
  } catch (error) {
    console.error("POST /api/integrations/brokers error:", error);
    return NextResponse.json({ error: "Failed to save broker connection." }, { status: 500 });
  }
}
