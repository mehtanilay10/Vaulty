import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

import { TransactionsClient } from "./TransactionsClient";

export default async function WealthTransactionsPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const transactions = await prisma.wealthTransaction.findMany({
    where: {
      account: { ownerId: session.user.id },
    },
    include: {
      account: {
        select: {
          id: true,
          name: true,
          type: true,
        },
      },
    },
    orderBy: { date: "desc" },
    take: 200,
  });

  const serializedTransactions = transactions.map((tx) => ({
    ...tx,
    amount: Number(tx.amount),
    balanceAfter: Number(tx.balanceAfter ?? 0),
    units: tx.units === null ? null : Number(tx.units),
    navPrice: tx.navPrice === null ? null : Number(tx.navPrice),
    date: tx.date.toISOString(),
    createdAt: tx.createdAt.toISOString(),
    updatedAt: tx.updatedAt.toISOString(),
  }));

  return (
    <>
      <TransactionsClient transactions={serializedTransactions} />
    </>
  );
}
