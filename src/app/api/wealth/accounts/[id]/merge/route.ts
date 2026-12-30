import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { readJsonRecord } from "@/lib/api-validation";
import { createAuditLog } from "@/lib/audit-log";
import { WEALTH_MERGE_MAX_ATTEMPTS } from "@/lib/constants";
import { validateCSRFRequest } from "@/lib/csrf";
import { createNotification, type NotificationType } from "@/lib/notifications";
import { prisma } from "@/lib/prisma";
import { getBalanceDelta } from "@/lib/wealth";
import { recalculateAccountRunningBalances } from "@/lib/wealth-balance";

function isTransactionTimeoutError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P2028" || error.code === "P2034")
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { id: sourceAccountId } = await params;
    const body = await readJsonRecord(req);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const targetAccountId =
      typeof body.targetAccountId === "string" ? body.targetAccountId.trim() : "";
    if (!targetAccountId) {
      return NextResponse.json({ error: "Target account ID is required." }, { status: 400 });
    }

    if (sourceAccountId === targetAccountId) {
      return NextResponse.json({ error: "Cannot merge an account into itself." }, { status: 400 });
    }

    let lastError: unknown;
    for (let attempt = 1; attempt <= WEALTH_MERGE_MAX_ATTEMPTS; attempt++) {
      try {
        const result = await performMerge(user.id, sourceAccountId, targetAccountId);
        if (!result) {
          return NextResponse.json({ error: "Source account not found." }, { status: 404 });
        }
        if (!result.targetAccount) {
          return NextResponse.json({ error: "Target account not found." }, { status: 404 });
        }

        const { sourceAccount, targetAccount, transactionCount } = result;

        await createAuditLog({
          userId: user.id,
          action: "WEALTH_ACCOUNT_MERGE",
          metadata: {
            sourceAccountId: sourceAccount.id,
            targetAccountId: targetAccount.id,
            sourceName: sourceAccount.name,
            targetName: targetAccount.name,
            transactionsTransferred: transactionCount,
          },
        });

        await createNotification({
          userId: user.id,
          type: "WEALTH_ACCOUNT_MERGED" as NotificationType,
          title: "Accounts Merged Successfully",
          message: `Merged "${sourceAccount.name}" into "${targetAccount.name}". ${transactionCount} transaction(s) were transferred.`,
          actionUrl: `/my-vault/wealth/accounts/${targetAccount.id}`,
        });

        return NextResponse.json({
          success: true,
          message: `Successfully merged "${sourceAccount.name}" into "${targetAccount.name}".`,
          targetAccountId: targetAccount.id,
          transactionsTransferred: transactionCount,
        });
      } catch (error) {
        lastError = error;
        if (!isTransactionTimeoutError(error) || attempt === WEALTH_MERGE_MAX_ATTEMPTS) break;
        await sleep(250 * attempt);
      }
    }

    throw lastError;
  } catch (error) {
    if (error instanceof MergeValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("POST /api/wealth/accounts/[id]/merge error:", error);
    const message = error instanceof Error ? error.message : "Failed to merge accounts.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Merge is split into short transactions plus an untransacted, chunked balance
 * recalculation so large accounts cannot exceed the interactive-transaction
 * timeout (P2028). Every step is idempotent, so retrying the whole flow after
 * a timeout is safe.
 */
async function performMerge(userId: string, sourceAccountId: string, targetAccountId: string) {
  const [sourceAccount, targetAccount] = await Promise.all([
    prisma.wealthAccount.findFirst({
      where: { id: sourceAccountId, ownerId: userId },
      include: { _count: { select: { transactions: true } } },
    }),
    prisma.wealthAccount.findFirst({
      where: { id: targetAccountId, ownerId: userId },
    }),
  ]);

  if (!sourceAccount) return null;
  if (!targetAccount) return { sourceAccount, targetAccount: null, transactionCount: 0 };

  if (sourceAccount.currency !== targetAccount.currency) {
    throw new MergeValidationError(
      `Cannot merge accounts with different currencies (${sourceAccount.currency} and ${targetAccount.currency}).`,
    );
  }

  const transactionCount = sourceAccount._count.transactions;

  // Phase 1 (short tx): move all references and reassign transactions.
  // Also compute the pre-merge opening balances for both accounts.
  const baseBalances = await prisma.$transaction(
    async (tx) => {
      await tx.emailTransactionImport.updateMany({
        where: { accountId: sourceAccount.id },
        data: { accountId: targetAccount.id },
      });
      await tx.reminder.updateMany({
        where: { wealthAccountId: sourceAccount.id },
        data: { wealthAccountId: targetAccount.id },
      });

      const [sourceDocLinks, targetDocLinks] = await Promise.all([
        tx.wealthAccountDocument.findMany({
          where: { accountId: sourceAccount.id },
          select: { documentId: true },
        }),
        tx.wealthAccountDocument.findMany({
          where: { accountId: targetAccount.id },
          select: { documentId: true },
        }),
      ]);
      const targetDocIds = new Set(targetDocLinks.map((l) => l.documentId));
      const missingDocIds = sourceDocLinks
        .map((l) => l.documentId)
        .filter((docId) => !targetDocIds.has(docId));
      if (missingDocIds.length > 0) {
        await tx.wealthAccountDocument.createMany({
          data: missingDocIds.map((documentId) => ({
            accountId: targetAccount.id,
            documentId,
          })),
          skipDuplicates: true,
        });
      }

      const [sourceTxs, targetTxs] = await Promise.all([
        tx.wealthTransaction.findMany({
          where: { accountId: sourceAccount.id },
          select: { id: true, type: true, amount: true, externalTradeId: true },
        }),
        tx.wealthTransaction.findMany({
          where: { accountId: targetAccount.id },
          select: { id: true, type: true, amount: true, externalTradeId: true },
        }),
      ]);

      const sourceDeltaSum = sourceTxs.reduce(
        (sum, t) => sum + getBalanceDelta(sourceAccount.type, t.type, Number(t.amount)),
        0,
      );
      const targetDeltaSum = targetTxs.reduce(
        (sum, t) => sum + getBalanceDelta(targetAccount.type, t.type, Number(t.amount)),
        0,
      );

      const combinedBaseBalance =
        Number(sourceAccount.currentBalance) -
        sourceDeltaSum +
        (Number(targetAccount.currentBalance) - targetDeltaSum);

      // Drop duplicate externalTradeIds before reassigning wealth transactions
      if (sourceTxs.length > 0) {
        const targetExternalIds = new Set(
          targetTxs
            .map((t) => t.externalTradeId)
            .filter((val): val is string => typeof val === "string" && val.length > 0),
        );
        const duplicateIds = sourceTxs
          .filter((t) => t.externalTradeId && targetExternalIds.has(t.externalTradeId))
          .map((t) => t.id);

        if (duplicateIds.length > 0) {
          await tx.wealthTransaction.deleteMany({
            where: { id: { in: duplicateIds } },
          });
        }

        await tx.wealthTransaction.updateMany({
          where: { accountId: sourceAccount.id },
          data: { accountId: targetAccount.id },
        });
      }

      return combinedBaseBalance;
    },
    { maxWait: 10_000, timeout: 30_000 },
  );

  // Phase 2 (no transaction): chronologically recalculate running balances in
  // chunked UPDATE ... FROM UNNEST batches. Runs outside an interactive
  // transaction so it cannot hit the transaction timeout on large accounts.
  const { finalBalance } = await recalculateAccountRunningBalances(
    prisma,
    targetAccount.id,
    targetAccount.type,
    baseBalances,
  );

  // Phase 3 (short tx): persist the merged balance and remove the source account.
  await prisma.$transaction(
    async (tx) => {
      const stillExists = await tx.wealthAccount.findUnique({
        where: { id: sourceAccount.id },
        select: { id: true },
      });
      if (stillExists) {
        await tx.wealthAccount.update({
          where: { id: targetAccount.id },
          data: { currentBalance: finalBalance.toFixed(2) },
        });
        await tx.wealthAccount.delete({
          where: { id: sourceAccount.id },
        });
      }
    },
    { maxWait: 10_000, timeout: 15_000 },
  );

  const mergedTarget = await prisma.wealthAccount.findUnique({
    where: { id: targetAccount.id },
  });

  return {
    sourceAccount,
    targetAccount: mergedTarget ?? targetAccount,
    transactionCount,
  };
}

class MergeValidationError extends Error {}
