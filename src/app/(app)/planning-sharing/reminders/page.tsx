import { Suspense } from "react";

import { auth } from "@/auth";
import { RemindersClient } from "@/components/planning-sharing/reminders/RemindersClient";
import { prisma } from "@/lib/prisma";
import { detectRecurringSubscriptions } from "@/lib/recurring-detector";
import { serializePrisma } from "@/lib/serialize";

export default async function RemindersPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

  const [reminders, sharedFamilyCount, recentTransactions, pendingEmailReminders] =
    await Promise.all([
      prisma.reminder.findMany({
        where: { userId: session.user.id, isActive: true },
        orderBy: [{ isCompleted: "asc" }, { dueAt: "asc" }],
        include: {
          document: { select: { id: true, name: true, mimeType: true } },
          wealthAccount: { select: { id: true, name: true, type: true } },
        },
      }),
      prisma.familyMembership.count({
        where: { memberId: session.user.id, shareReminders: true },
      }),
      prisma.wealthTransaction.findMany({
        where: {
          account: { ownerId: session.user.id },
          date: { gte: sixMonthsAgo },
          type: { in: ["WITHDRAWAL", "PURCHASE", "FEE", "PAYMENT"] },
        },
        orderBy: { date: "desc" },
        take: 300,
        select: {
          id: true,
          description: true,
          amount: true,
          currency: true,
          type: true,
          date: true,
          category: true,
          accountId: true,
          account: { select: { name: true } },
        },
      }),
      prisma.emailReminderImport.findMany({
        where: {
          ownerId: session.user.id,
          status: "PENDING",
          category: { in: ["SUBSCRIPTION", "PAYMENT"] },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          title: true,
          category: true,
          dueAt: true,
          fromAddress: true,
        },
      }),
    ]);

  const detectedRecurring = detectRecurringSubscriptions(
    recentTransactions.map((tx) => ({
      id: tx.id,
      description: tx.description,
      amount: Number(tx.amount),
      currency: tx.currency,
      type: tx.type,
      date: tx.date.toISOString(),
      accountId: tx.accountId,
      accountName: tx.account.name,
      category: tx.category,
    })),
    pendingEmailReminders.map((er) => ({
      id: er.id,
      title: er.title,
      category: er.category,
      dueAt: er.dueAt ? er.dueAt.toISOString() : null,
      recurrence: "MONTHLY",
      sourceFrom: er.fromAddress,
    })),
  );

  return (
    <>
      <Suspense fallback={null}>
        <RemindersClient
          initialReminders={serializePrisma(reminders)}
          hasFamilyReminders={sharedFamilyCount > 0}
          detectedRecurring={detectedRecurring}
        />
      </Suspense>
    </>
  );
}
