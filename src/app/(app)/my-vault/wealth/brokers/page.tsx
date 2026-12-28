import { Suspense } from "react";

import { auth } from "@/auth";
import { sanitizeBrokerConnection } from "@/lib/broker/crypto";
import { prisma } from "@/lib/prisma";

import { BrokersClient } from "./BrokersClient";

export default async function BrokersPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const [connections, investmentAccounts] = await Promise.all([
    prisma.brokerConnection.findMany({
      where: { ownerId: session.user.id },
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
        ownerId: session.user.id,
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

  return (
    <Suspense fallback={null}>
      <BrokersClient
        initialConnections={JSON.parse(JSON.stringify(connections.map(sanitizeBrokerConnection)))}
        initialInvestmentAccounts={JSON.parse(JSON.stringify(investmentAccounts))}
      />
    </Suspense>
  );
}
