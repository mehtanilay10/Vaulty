import { Suspense } from "react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { PHYSICAL_ASSET_TYPES, withoutPin } from "@/lib/wealth";
import type { WealthAccountType } from "@prisma/client";
import { AssetsClient } from "./AssetsClient";

export default async function WealthAssetsPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const assets = await prisma.wealthAccount.findMany({
    where: {
      ownerId: session.user.id,
      type: { in: [...PHYSICAL_ASSET_TYPES] as WealthAccountType[] },
    },
    include: {
      _count: { select: { transactions: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <Suspense fallback={null}>
      <AssetsClient assets={JSON.parse(JSON.stringify(assets.map(withoutPin)))} />
    </Suspense>
  );
}
