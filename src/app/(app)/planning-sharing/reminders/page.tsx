import { Suspense } from "react";

import { auth } from "@/auth";
import { RemindersClient } from "@/components/planning-sharing/reminders/RemindersClient";
import { prisma } from "@/lib/prisma";

export default async function RemindersPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const [reminders, sharedFamilyCount] = await Promise.all([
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
  ]);

  return (
    <>
      <Suspense fallback={null}>
        <RemindersClient
          initialReminders={JSON.parse(JSON.stringify(reminders))}
          hasFamilyReminders={sharedFamilyCount > 0}
        />
      </Suspense>
    </>
  );
}
