import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { createAuditLog } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { getBalanceDelta } from "@/lib/wealth";

const commitItemSchema = z.object({
  candidateId: z.string().min(1, "Candidate ID is required."),
  accountId: z.string().min(1, "Account ID is required."),
});

const commitRequestSchema = z.object({
  items: z
    .array(commitItemSchema)
    .min(1, "Select between 1 and 100 transactions to import.")
    .max(100, "Select between 1 and 100 transactions to import."),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!validateCSRFRequest(req))
    return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });

  const rawBody = await req.json().catch(() => null);
  const parsed = commitRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message || "Select between 1 and 100 transactions to import.",
      },
      { status: 400 },
    );
  }

  const { items } = parsed.data;

  const candidateIds = items.map((item) => item.candidateId);
  if (new Set(candidateIds).size !== candidateIds.length) {
    return NextResponse.json({ error: "Duplicate transaction selection." }, { status: 400 });
  }

  const candidates = await prisma.emailTransactionImport.findMany({
    where: { id: { in: candidateIds }, ownerId: user.id, status: "PENDING" },
  });
  if (candidates.length !== items.length) {
    return NextResponse.json(
      { error: "One or more transactions are no longer pending." },
      { status: 409 },
    );
  }

  const itemByCandidate = new Map(items.map((item) => [item.candidateId, item]));
  const accountIds = [...new Set(items.map((item) => item.accountId))];
  const accounts = await prisma.wealthAccount.findMany({
    where: { id: { in: accountIds }, ownerId: user.id, status: "ACTIVE" },
  });
  if (accounts.length !== accountIds.length) {
    return NextResponse.json(
      { error: "One or more selected accounts are unavailable." },
      { status: 404 },
    );
  }

  const accountById = new Map(accounts.map((account) => [account.id, account]));
  for (const candidate of candidates) {
    const accountId = itemByCandidate.get(candidate.id)!.accountId;
    const account = accountById.get(accountId)!;
    if (candidate.currency !== account.currency) {
      return NextResponse.json(
        {
          error: `${candidate.description} is in ${candidate.currency}, but ${account.name} uses ${account.currency}. Choose an account with a matching currency.`,
        },
        { status: 400 },
      );
    }
  }

  try {
    const importedCount = await prisma.$transaction(
      async (tx) => {
        // 1. Batch fetch all selected active accounts inside the transaction
        const activeAccounts = await tx.wealthAccount.findMany({
          where: { id: { in: accountIds }, ownerId: user.id, status: "ACTIVE" },
        });
        if (activeAccounts.length !== accountIds.length) {
          throw new Error("A selected wealth account is no longer active or available.");
        }
        const activeAccountById = new Map(activeAccounts.map((acc) => [acc.id, acc]));

        // 2. Atomically claim all PENDING candidates in a single round-trip via UNNEST
        const claimIds = candidates.map((c) => c.id);
        const claimAccountIds = candidates.map((c) => itemByCandidate.get(c.id)!.accountId);
        const claimedRows = await tx.$queryRaw<Array<{ id: string }>>`
          UPDATE "EmailTransactionImport" AS eti
          SET "status" = 'IMPORTED',
              "accountId" = v.account_id,
              "importedAt" = NOW(),
              "updatedAt" = NOW()
          FROM UNNEST(${claimIds}::text[], ${claimAccountIds}::text[]) AS v(id, account_id)
          WHERE eti."id" = v.id
            AND eti."ownerId" = ${user.id}
            AND eti."status" = 'PENDING'
          RETURNING eti."id"
        `;
        const claimedIdSet = new Set(claimedRows.map((row) => row.id));
        if (claimedIdSet.size === 0) return 0;

        // 3. Group claimed candidates by account and compute chronological running balances in memory
        const grouped = new Map<string, typeof candidates>();
        for (const candidate of candidates) {
          if (!claimedIdSet.has(candidate.id)) continue;
          const accountId = itemByCandidate.get(candidate.id)!.accountId;
          const group = grouped.get(accountId) || [];
          group.push(candidate);
          grouped.set(accountId, group);
        }

        const txRows: Prisma.WealthTransactionCreateManyInput[] = [];
        const updatedAccountIds: string[] = [];
        const updatedBalances: string[] = [];

        for (const [accountId, accountCandidates] of grouped) {
          const account = activeAccountById.get(accountId);
          if (!account) {
            throw new Error("A selected wealth account is no longer active or available.");
          }

          let currentRunning = Number(account.currentBalance);
          const ordered = [...accountCandidates].sort(
            (a, b) => a.date.getTime() - b.date.getTime(),
          );
          for (const candidate of ordered) {
            const delta = getBalanceDelta(account.type, candidate.type, Number(candidate.amount));
            currentRunning += delta;

            txRows.push({
              accountId,
              type: candidate.type,
              amount: Number(candidate.amount),
              currency: candidate.currency,
              description: candidate.description,
              referenceNumber: candidate.referenceNumber,
              date: candidate.date,
              balanceAfter: currentRunning.toFixed(2),
              notes: `Imported from ${candidate.sourceProvider === "FORWARDING" ? "forwarded email" : candidate.sourceProvider === "OUTLOOK" ? "Outlook" : "Gmail"} alert (${candidate.fromAddress}).`,
            });
          }

          updatedAccountIds.push(accountId);
          updatedBalances.push(currentRunning.toFixed(2));
        }

        // 4. Bulk insert all WealthTransaction rows and batch update all WealthAccount balances
        if (txRows.length > 0) {
          await tx.wealthTransaction.createMany({ data: txRows });
        }

        if (updatedAccountIds.length > 0) {
          await tx.$executeRaw`
            UPDATE "WealthAccount" AS wa
            SET "currentBalance" = v.balance::decimal(18, 2),
                "updatedAt" = NOW()
            FROM UNNEST(${updatedAccountIds}::text[], ${updatedBalances}::text[]) AS v(id, balance)
            WHERE wa."id" = v.id AND wa."ownerId" = ${user.id}
          `;
        }

        return txRows.length;
      },
      { timeout: 20000, maxWait: 5000 },
    );

    await createAuditLog({
      userId: user.id,
      action: "EMAIL_TRANSACTION_IMPORT",
      metadata: {
        importedCount,
        skippedCount: candidates.length - importedCount,
        sources: [...new Set(candidates.map((candidate) => candidate.sourceProvider))],
      },
    });
    return NextResponse.json({
      success: true,
      importedCount,
      skippedCount: candidates.length - importedCount,
    });
  } catch (error) {
    console.error("POST /api/integrations/gmail/imports/commit error:", error);
    const message = error instanceof Error ? error.message : "Failed to import transactions.";
    const status = message.includes("no longer active or available") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
