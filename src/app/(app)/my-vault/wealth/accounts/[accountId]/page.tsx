import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { sanitizeBrokerConnection } from "@/lib/broker/crypto";
import { prisma } from "@/lib/prisma";
import { withDecryptedPin } from "@/lib/server-crypto";

import { AccountDetailClient } from "./AccountDetailClient";

export default async function AccountDetailPage({
  params,
}: {
  params: Promise<{ accountId: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) return null;

  const { accountId } = await params;

  const [account, totalTransactions] = await Promise.all([
    prisma.wealthAccount.findFirst({
      where: { id: accountId, ownerId: session.user.id },
      include: {
        holdings: {
          orderBy: { currentValue: "desc" },
        },
        stockBrokerConnections: true,
        mfBrokerConnections: true,
        transactions: {
          orderBy: { date: "desc" },
          take: 25,
          include: {
            document: { select: { id: true, name: true, mimeType: true } },
          },
        },
        linkedDocuments: {
          orderBy: { createdAt: "desc" },
          include: {
            document: {
              select: {
                id: true,
                name: true,
                mimeType: true,
                expiryDate: true,
                folder: { select: { id: true, name: true } },
              },
            },
          },
        },
        reminders: {
          where: { isActive: true },
          orderBy: { dueAt: "asc" },
          select: {
            id: true,
            title: true,
            category: true,
            dueAt: true,
            isCompleted: true,
          },
        },
      },
    }),
    prisma.wealthTransaction.count({
      where: { accountId },
    }),
  ]);

  if (!account) {
    notFound();
  }

  const linkedBrokers = [...account.stockBrokerConnections, ...account.mfBrokerConnections].map(
    sanitizeBrokerConnection,
  );

  return (
    <AccountDetailClient
      account={JSON.parse(JSON.stringify(withDecryptedPin(account)))}
      linkedBrokers={JSON.parse(JSON.stringify(linkedBrokers))}
      initialTotal={totalTransactions}
    />
  );
}
