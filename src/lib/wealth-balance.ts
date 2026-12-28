import type { Prisma } from "@prisma/client";

import { getBalanceDelta } from "@/lib/wealth";

/**
 * Recalculate chronological running `balanceAfter` values across all transactions of an account
 * and persist changed rows in chunked `UPDATE ... FROM UNNEST` batches (avoiding N+1 updates inside
 * interactive Prisma transactions).
 */
export async function recalculateAccountRunningBalances(
  tx: Prisma.TransactionClient,
  accountId: string,
  accountType: string,
  baseBalance: number,
) {
  const allTransactions = await tx.wealthTransaction.findMany({
    where: { accountId },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });

  let running = baseBalance;
  const updates: Array<{ id: string; balanceAfter: string }> = [];
  const recalculated: Array<{
    row: (typeof allTransactions)[number];
    balanceAfter: string;
  }> = [];

  for (const item of allTransactions) {
    running += getBalanceDelta(accountType, item.type, Number(item.amount));
    const newBalanceAfter = running.toFixed(2);

    if (Number(item.balanceAfter).toFixed(2) !== newBalanceAfter) {
      updates.push({ id: item.id, balanceAfter: newBalanceAfter });
    }
    recalculated.push({ row: item, balanceAfter: newBalanceAfter });
  }

  const CHUNK_SIZE = 500;
  for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
    const chunk = updates.slice(i, i + CHUNK_SIZE);
    const ids = chunk.map((u) => u.id);
    const balances = chunk.map((u) => u.balanceAfter);
    await tx.$executeRaw`
      UPDATE "WealthTransaction" AS wt
      SET "balanceAfter" = v.balance_after::decimal(18, 2),
          "updatedAt" = NOW()
      FROM UNNEST(${ids}::text[], ${balances}::text[]) AS v(id, balance_after)
      WHERE wt.id = v.id AND wt."accountId" = ${accountId}
    `;
  }

  return { finalBalance: running, recalculated };
}
