import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { readJsonRecord } from "@/lib/api-validation";
import { parseBrokerTradebookCsv } from "@/lib/broker/csv-import";
import { MAX_BROKER_CSV_BYTES } from "@/lib/constants";
import { validateCSRFRequest } from "@/lib/csrf";
import { removeDuplicateTransactions } from "@/lib/gmail/dedupe-transactions";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";
import { normalizeOptionalString } from "@/lib/wealth";

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.brokerImport,
    });
    if (rateLimited) return rateLimited;

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const body = await readJsonRecord(req);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const accountId = normalizeOptionalString(body.accountId, 64);
    const csvText = typeof body.csvText === "string" ? body.csvText : "";
    const providerRaw = normalizeOptionalString(body.provider, 24)?.toUpperCase();
    const provider =
      providerRaw === "ZERODHA" || providerRaw === "UPSTOX" ? providerRaw : undefined;

    if (!accountId) {
      return NextResponse.json({ error: "Target account is required." }, { status: 400 });
    }
    if (!csvText.trim() || Buffer.byteLength(csvText, "utf8") > MAX_BROKER_CSV_BYTES) {
      return NextResponse.json(
        { error: "CSV content is required and must be under 5 MB." },
        { status: 400 },
      );
    }

    const account = await prisma.wealthAccount.findFirst({
      where: {
        id: accountId,
        ownerId: user.id,
        type: { in: ["STOCK_PORTFOLIO", "MUTUAL_FUND"] },
      },
    });

    if (!account) {
      return NextResponse.json({ error: "Investment account not found." }, { status: 404 });
    }

    const hintAssetClass = account.type === "MUTUAL_FUND" ? "MUTUAL_FUND" : "EQUITY";
    const parsed = parseBrokerTradebookCsv(csvText, provider, hintAssetClass);
    if (parsed.trades.length === 0) {
      return NextResponse.json(
        { error: "No valid buy/sell trade rows were found in this CSV." },
        { status: 400 },
      );
    }

    const imported = await prisma.$transaction(
      async (dbTx) => {
        await dbTx.$executeRaw`SELECT 1 FROM "WealthAccount" WHERE "id" = ${account.id} FOR UPDATE`;

        const existing = await dbTx.wealthTransaction.findMany({
          where: { accountId: account.id },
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

        const existingIds = new Set(
          existing.map((row) => row.externalTradeId).filter((id): id is string => Boolean(id)),
        );
        const notExactDupes = parsed.trades.filter((t) => !existingIds.has(t.externalTradeId));
        const uniqueTrades = removeDuplicateTransactions(
          notExactDupes.map((t) => ({ ...t, currency: account.currency })),
          existing,
        );

        let insertedCount = 0;
        if (uniqueTrades.length > 0) {
          const res = await dbTx.wealthTransaction.createMany({
            data: uniqueTrades.map((t) => ({
              accountId: account.id,
              type: t.type,
              amount: t.amount.toFixed(2),
              currency: account.currency,
              description: t.description.slice(0, 240),
              referenceNumber: t.referenceNumber,
              externalTradeId: t.externalTradeId,
              brokerSource: t.brokerSource,
              date: t.date,
              balanceAfter: Number(account.currentBalance).toFixed(2),
              category: t.assetClass === "MUTUAL_FUND" ? "Mutual Fund" : "Equity",
              subcategory: t.exchange,
              units: t.units > 0 ? t.units.toFixed(4) : null,
              navPrice: t.price > 0 ? t.price.toFixed(4) : null,
              notes: t.isin ? `ISIN: ${t.isin}` : null,
            })),
            skipDuplicates: true,
          });
          insertedCount = res.count;
        }

        await dbTx.auditLog.create({
          data: {
            action: "BROKER_CSV_IMPORT",
            userId: user.id,
            metadata: JSON.stringify({
              accountId: account.id,
              detectedFormat: parsed.detectedFormat,
              totalParsed: parsed.trades.length,
              importedCount: insertedCount,
              skippedRows: parsed.skippedRows,
            }),
          },
        });

        return insertedCount;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    return NextResponse.json({
      detectedFormat: parsed.detectedFormat,
      totalParsed: parsed.trades.length,
      importedCount: imported,
      skippedDuplicates: parsed.trades.length - imported,
      skippedInvalidRows: parsed.skippedRows,
    });
  } catch (error) {
    console.error("POST /api/integrations/brokers/import-csv error:", error);
    const message = error instanceof Error ? error.message : "Failed to import tradebook CSV.";
    return NextResponse.json(
      { error: message.includes("CSV") ? message : "Failed to import tradebook CSV." },
      { status: 400 },
    );
  }
}
