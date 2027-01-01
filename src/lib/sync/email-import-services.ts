import { Prisma, StorageConnectionStatus } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import {
  fetchEmailDocumentAttachment,
  uploadEmailDocumentToDrive,
} from "@/lib/sync/email-attachment-fetcher";
import { getBalanceDelta } from "@/lib/wealth";

export interface EmailImportCommitItem {
  candidateId: string;
  accountId: string;
}

/**
 * Commit pending EmailTransactionImport candidates into WealthTransactions.
 * Shared by POST /api/integrations/gmail/imports/commit and the Vaulty agent's
 * approve_email_transaction_import tool. Throws Error with a user-safe message
 * on validation or concurrency failures.
 */
export async function commitEmailTransactionImports(
  userId: string,
  items: EmailImportCommitItem[],
): Promise<{ importedCount: number; skippedCount: number }> {
  const candidateIds = items.map((item) => item.candidateId);
  if (new Set(candidateIds).size !== candidateIds.length) {
    throw new Error("Duplicate transaction selection.");
  }

  const candidates = await prisma.emailTransactionImport.findMany({
    where: { id: { in: candidateIds }, ownerId: userId, status: "PENDING" },
  });
  if (candidates.length !== items.length) {
    throw new Error("One or more transactions are no longer pending.");
  }

  const itemByCandidate = new Map(items.map((item) => [item.candidateId, item]));
  const accountIds = [...new Set(items.map((item) => item.accountId))];
  const accounts = await prisma.wealthAccount.findMany({
    where: { id: { in: accountIds }, ownerId: userId, status: "ACTIVE" },
  });
  if (accounts.length !== accountIds.length) {
    throw new Error("One or more selected accounts are unavailable.");
  }

  const accountById = new Map(accounts.map((account) => [account.id, account]));
  for (const candidate of candidates) {
    const accountId = itemByCandidate.get(candidate.id)!.accountId;
    const account = accountById.get(accountId)!;
    if (candidate.currency !== account.currency) {
      throw new Error(
        `${candidate.description} is in ${candidate.currency}, but ${account.name} uses ${account.currency}. Choose an account with a matching currency.`,
      );
    }
  }

  const importedCount = await prisma.$transaction(
    async (tx) => {
      const activeAccounts = await tx.wealthAccount.findMany({
        where: { id: { in: accountIds }, ownerId: userId, status: "ACTIVE" },
      });
      if (activeAccounts.length !== accountIds.length) {
        throw new Error("A selected wealth account is no longer active or available.");
      }
      const activeAccountById = new Map(activeAccounts.map((acc) => [acc.id, acc]));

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
          AND eti."ownerId" = ${userId}
          AND eti."status" = 'PENDING'
        RETURNING eti."id"
      `;
      const claimedIdSet = new Set(claimedRows.map((row) => row.id));
      if (claimedIdSet.size === 0) return 0;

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
        const ordered = [...accountCandidates].sort((a, b) => a.date.getTime() - b.date.getTime());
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

      if (txRows.length > 0) {
        await tx.wealthTransaction.createMany({ data: txRows });
      }

      if (updatedAccountIds.length > 0) {
        await tx.$executeRaw`
          UPDATE "WealthAccount" AS wa
          SET "currentBalance" = v.balance::decimal(18, 2),
              "updatedAt" = NOW()
          FROM UNNEST(${updatedAccountIds}::text[], ${updatedBalances}::text[]) AS v(id, balance)
          WHERE wa."id" = v.id AND wa."ownerId" = ${userId}
        `;
      }

      return txRows.length;
    },
    { timeout: 20000, maxWait: 5000 },
  );

  return { importedCount, skippedCount: candidates.length - importedCount };
}

/**
 * Resolve the target folder for email document imports: an explicitly owned
 * folderId, or the user's root "Documents" folder (created when missing).
 */
export async function resolveEmailImportFolderId(
  userId: string,
  folderId?: string,
): Promise<string> {
  if (folderId) {
    const folder = await prisma.folder.findFirst({
      where: { id: folderId, ownerId: userId },
    });
    if (folder) return folder.id;
  }

  let rootFolder = await prisma.folder.findFirst({
    where: { ownerId: userId, parentId: null },
  });
  if (!rootFolder) {
    rootFolder = await prisma.folder.create({
      data: { name: "Documents", ownerId: userId },
    });
  }
  return rootFolder.id;
}

export async function hasGoogleDriveConnection(userId: string): Promise<boolean> {
  const connection = await prisma.storageConnection.findFirst({
    where: {
      userId,
      provider: "GOOGLE_DRIVE",
      status: StorageConnectionStatus.CONNECTED,
    },
    select: { id: true },
  });
  return Boolean(connection);
}

/**
 * Import a single pending EmailDocumentImport: fetch the attachment from the
 * provider, upload it to Google Drive, create the Document row, and mark the
 * import IMPORTED. Shared by the documents/import route and the agent tool.
 */
export async function importEmailDocumentCandidate(params: {
  userId: string;
  importId: string;
  folderId?: string;
}): Promise<{ documentId: string; name: string }> {
  const item = await prisma.emailDocumentImport.findFirst({
    where: { id: params.importId, ownerId: params.userId, status: "PENDING" },
  });
  if (!item) {
    throw new Error("Pending email document import not found.");
  }

  const targetFolderId = await resolveEmailImportFolderId(params.userId, params.folderId);

  const attachmentData = await fetchEmailDocumentAttachment(
    params.userId,
    item.sourceProvider as "GMAIL" | "OUTLOOK" | "FORWARDING",
    item.emailMessageId,
    item.filename,
  );

  const uploadedDoc = await uploadEmailDocumentToDrive({
    userId: params.userId,
    folderId: targetFolderId,
    documentTitle: item.documentTitle,
    filename: item.filename,
    mimeType: item.mimeType,
    expiryDate: item.expiryDate,
    attachmentData,
    emailDetails: {
      subject: item.subject,
      fromAddress: item.fromAddress,
      receivedAt: item.receivedAt,
      extractedSummary: item.extractedSummary,
    },
  });

  await prisma.emailDocumentImport.update({
    where: { id: item.id },
    data: {
      status: "IMPORTED",
      importedDocumentId: uploadedDoc.documentId,
      importedAt: new Date(),
    },
  });

  if (item.sourceProvider === "FORWARDING") {
    await prisma.inboundEmailAttachment
      .deleteMany({
        where: {
          userId: params.userId,
          emailMessageId: {
            in: [item.emailMessageId, item.emailMessageId.replace(/^forwarding:/i, "")],
          },
        },
      })
      .catch(() => {});
  }

  return { documentId: uploadedDoc.documentId, name: uploadedDoc.name };
}

export type EmailImportKind = "transaction" | "document" | "reminder";

/** Dismiss a single pending email import of the given kind. */
export async function dismissEmailImport(
  userId: string,
  kind: EmailImportKind,
  importId: string,
): Promise<{ dismissed: boolean }> {
  const where = { id: importId, ownerId: userId, status: "PENDING" as const };
  const data = { status: "DISMISSED" as const };
  const result =
    kind === "transaction"
      ? await prisma.emailTransactionImport.updateMany({ where, data })
      : kind === "document"
        ? await prisma.emailDocumentImport.updateMany({ where, data })
        : await prisma.emailReminderImport.updateMany({ where, data });
  return { dismissed: result.count > 0 };
}
