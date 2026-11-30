import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { withDecryptedPin } from "@/lib/server-crypto";
import { sanitizeBrokerConnection } from "@/lib/broker/crypto";
import { notFound } from "next/navigation";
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
