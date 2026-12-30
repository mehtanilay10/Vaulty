import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { INVESTMENT_ACCOUNT_TYPES, WEALTH_ANALYTICS_HISTORY_MONTHS } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { normalizeCurrency } from "@/lib/wealth";
import {
  type AnalyticsAccount,
  type AnalyticsTransaction,
  computeNetWorthSeries,
  computeSpendingByCategory,
  computeXirr,
  detectRecurringTransactions,
} from "@/lib/wealth-analytics";

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const requestedCurrency = req.nextUrl.searchParams.get("currency")?.trim().toUpperCase();

    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - WEALTH_ANALYTICS_HISTORY_MONTHS);

    const [accounts, transactions] = await Promise.all([
      prisma.wealthAccount.findMany({
        where: { ownerId: user.id },
        select: {
          id: true,
          name: true,
          type: true,
          currency: true,
          currentBalance: true,
          status: true,
        },
      }),
      prisma.wealthTransaction.findMany({
        where: {
          account: { ownerId: user.id },
          date: { gte: cutoff },
        },
        select: {
          id: true,
          accountId: true,
          type: true,
          amount: true,
          date: true,
          description: true,
          category: true,
          account: {
            select: { type: true, currency: true, name: true },
          },
        },
        orderBy: { date: "asc" },
      }),
    ]);

    const analyticsAccounts: AnalyticsAccount[] = accounts.map((a) => ({
      id: a.id,
      name: a.name,
      type: a.type,
      currency: a.currency,
      currentBalance: Number(a.currentBalance),
      status: a.status,
    }));

    const analyticsTransactions: AnalyticsTransaction[] = transactions.map((t) => ({
      id: t.id,
      accountId: t.accountId,
      type: t.type,
      amount: Number(t.amount),
      date: t.date,
      description: t.description,
      category: t.category,
      accountType: t.account.type,
      accountCurrency: normalizeCurrency(t.account.currency),
      accountName: t.account.name,
    }));

    const netWorth = computeNetWorthSeries(analyticsAccounts, analyticsTransactions, 12);

    // Pick the spending currency: explicit param, else the currency with the
    // most accounts, else INR.
    const spendingCurrency =
      requestedCurrency &&
      analyticsAccounts.some(
        (a) => normalizeCurrency(a.currency) === requestedCurrency && a.status === "ACTIVE",
      )
        ? requestedCurrency
        : (() => {
            const counts = new Map<string, number>();
            for (const a of analyticsAccounts) {
              if (a.status !== "ACTIVE") continue;
              const c = normalizeCurrency(a.currency);
              counts.set(c, (counts.get(c) ?? 0) + 1);
            }
            const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
            return top?.[0] ?? "INR";
          })();

    const spending = computeSpendingByCategory(
      analyticsAccounts,
      analyticsTransactions,
      spendingCurrency,
      6,
    );

    const recurring = detectRecurringTransactions(analyticsAccounts, analyticsTransactions, 8);

    const xirr = analyticsAccounts
      .filter(
        (a) =>
          a.status === "ACTIVE" && (INVESTMENT_ACCOUNT_TYPES as readonly string[]).includes(a.type),
      )
      .map((account) => {
        const rate = computeXirr(account, analyticsTransactions);
        return rate === null
          ? null
          : {
              accountId: account.id,
              accountName: account.name,
              type: account.type,
              currency: normalizeCurrency(account.currency),
              xirrPercent: rate,
            };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.xirrPercent - a.xirrPercent);

    return NextResponse.json(
      {
        netWorth,
        spending: { currency: spendingCurrency, ...spending },
        recurring,
        xirr,
        generatedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/wealth/analytics error:", error);
    return NextResponse.json({ error: "Failed to compute wealth analytics." }, { status: 500 });
  }
}
