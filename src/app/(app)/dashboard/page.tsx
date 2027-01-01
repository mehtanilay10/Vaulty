import { unstable_cache } from "next/cache";
import { Suspense } from "react";

import { auth } from "@/auth";
import { DashboardOverviewClient } from "@/components/dashboard/DashboardOverviewClient";
import { summarizeNoteForDashboard } from "@/lib/note-summary";
import { prisma } from "@/lib/prisma";
import { calculateWealthSummary, getUpcomingReminders, isPhysicalAssetType } from "@/lib/wealth";
import type { User } from "@/types";

const getCachedDashboardData = unstable_cache(
  async (userId: string) => {
    const now = new Date();
    const ninetyDaysFromNow = new Date();
    ninetyDaysFromNow.setDate(now.getDate() + 90);

    const [
      recentDocuments,
      totalDocuments,
      totalFolders,
      aiCompletedCount,
      expiringDocuments,
      vault,
      authenticatorCount,
      sharedVaultCount,
      allWealthAccounts,
      upcomingCustomReminders,
      driveConnection,
      userRecord,
      totalRemindersCount,
      familyMemberCount,
      familyInviteCount,
      totalNotesCount,
      pinnedNotesCount,
      recentNotes,
      pendingEmailDocsCount,
      pendingEmailTxCount,
      pendingEmailRemCount,
    ] = await Promise.all([
      prisma.document.findMany({
        where: { ownerId: userId },
        select: {
          id: true,
          name: true,
          createdAt: true,
          folder: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 3,
      }),
      prisma.document.count({ where: { ownerId: userId } }),
      prisma.folder.count({ where: { ownerId: userId } }),
      prisma.aiProcessing.count({
        where: { document: { ownerId: userId }, status: "COMPLETED" },
      }),
      prisma.document.findMany({
        where: {
          ownerId: userId,
          expiryDate: {
            not: null,
            lte: ninetyDaysFromNow,
          },
        },
        orderBy: { expiryDate: "asc" },
        take: 4,
        select: {
          id: true,
          name: true,
          expiryDate: true,
          folder: { select: { id: true, name: true } },
        },
      }),
      prisma.passwordVault.findUnique({
        where: { userId },
        select: {
          id: true,
          isConfigured: true,
          appLockPinHash: true,
          recoveryKeyId: true,
          _count: { select: { appCredentials: true, bankCredentials: true } },
          appCredentials: {
            where: { isFavorite: true },
            select: { id: true },
          },
          bankCredentials: {
            where: { isFavorite: true },
            select: { id: true },
          },
        },
      }),
      prisma.appCredential.count({
        where: {
          vault: { userId },
          totpSecret: { not: null },
          NOT: { totpSecret: "" },
        },
      }),
      prisma.vaultShare.count({ where: { sharedWithId: userId } }),
      prisma.wealthAccount.findMany({
        where: { ownerId: userId },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          name: true,
          type: true,
          status: true,
          currentBalance: true,
          currency: true,
          creditLimit: true,
          category: true,
          dueDate: true,
          expiryDate: true,
        },
      }),
      prisma.reminder.findMany({
        where: { userId, isActive: true, isCompleted: false, dueAt: { lte: ninetyDaysFromNow } },
        orderBy: { dueAt: "asc" },
        take: 5,
        select: { id: true, title: true, category: true, dueAt: true, recurrence: true },
      }),
      prisma.storageConnection.findFirst({
        where: { userId, provider: "GOOGLE_DRIVE", status: "CONNECTED" },
        select: { id: true },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { onboardingCompletedAt: true },
      }),
      prisma.reminder.count({ where: { userId } }),
      prisma.familyMembership.count({ where: { ownerId: userId } }),
      prisma.familyInvitation.count({
        where: { ownerId: userId, status: { in: ["PENDING", "ACCEPTED"] } },
      }),
      prisma.notePage.count({ where: { userId, isArchived: false } }),
      prisma.notePage.count({ where: { userId, isArchived: false, isPinned: true } }),
      prisma.notePage.findMany({
        where: { userId, isArchived: false },
        orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
        take: 3,
        select: {
          id: true,
          title: true,
          content: true,
          todos: true,
          color: true,
          isPinned: true,
          updatedAt: true,
        },
      }),
      prisma.emailDocumentImport.count({ where: { ownerId: userId, status: "PENDING" } }),
      prisma.emailTransactionImport.count({ where: { ownerId: userId, status: "PENDING" } }),
      prisma.emailReminderImport.count({ where: { ownerId: userId, status: "PENDING" } }),
    ]);

    const activeWealthAccounts = allWealthAccounts.filter((account) => account.status === "ACTIVE");
    const dashboardWealthAccounts = activeWealthAccounts.filter(
      (account) => (account.currency || "").toUpperCase() !== "USD",
    );
    const recentWealthAccounts = activeWealthAccounts
      .filter(
        (account) =>
          !isPhysicalAssetType(account.type) && (account.currency || "").toUpperCase() !== "USD",
      )
      .slice(0, 3)
      .map((account) => ({
        id: account.id,
        name: account.name,
        type: account.type,
        status: account.status,
        currentBalance: Number(account.currentBalance),
        currency: account.currency,
      }));
    const favoriteCount =
      (vault?.appCredentials?.length ?? 0) + (vault?.bankCredentials?.length ?? 0);

    const { summary, currency } = calculateWealthSummary(dashboardWealthAccounts);
    const reminders = getUpcomingReminders(activeWealthAccounts).map((reminder) => ({
      ...reminder,
      dueDate: reminder.dueDate instanceof Date ? reminder.dueDate.toISOString() : reminder.dueDate,
    }));

    return {
      documents: {
        total: totalDocuments,
        folders: totalFolders,
        aiSummaries: aiCompletedCount,
        recent: recentDocuments.map((doc) => ({
          ...doc,
          createdAt: doc.createdAt.toISOString(),
        })),
        expiring: expiringDocuments.map((doc) => ({
          ...doc,
          expiryDate: doc.expiryDate?.toISOString() || null,
        })),
      },
      credentials: {
        hasVault: Boolean(vault?.isConfigured),
        hasAppLock: Boolean(vault?.appLockPinHash),
        appCount: vault?._count.appCredentials ?? 0,
        bankCount: vault?._count.bankCredentials ?? 0,
        authenticatorCount,
        favoriteCount,
        sharedCount: sharedVaultCount,
      },
      wealth: {
        summary: { ...summary, currency },
        accounts: recentWealthAccounts,
        reminders,
      },
      customReminders: upcomingCustomReminders.map((item) => ({
        ...item,
        dueAt: item.dueAt.toISOString(),
      })),
      notes: {
        total: totalNotesCount,
        pinnedCount: pinnedNotesCount,
        recent: recentNotes.map((note) => summarizeNoteForDashboard(note)),
      },
      initialDriveConnected: Boolean(driveConnection),
      emailImports: {
        documents: pendingEmailDocsCount,
        transactions: pendingEmailTxCount,
        reminders: pendingEmailRemCount,
      },
      readiness: {
        onboardingCompletedAt: userRecord?.onboardingCompletedAt?.toISOString() ?? null,
        hasRecovery: Boolean(vault?.recoveryKeyId),
        totalReminders: totalRemindersCount,
        familyCount: familyMemberCount + familyInviteCount,
      },
    };
  },
  ["dashboard-overview"],
  { revalidate: 30, tags: ["dashboard"] },
);

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const data = await getCachedDashboardData(session.user.id);

  return (
    <>
      <Suspense fallback={null}>
        <DashboardOverviewClient
          user={session.user as User}
          documents={data.documents}
          credentials={data.credentials}
          wealth={data.wealth}
          customReminders={data.customReminders}
          notes={data.notes}
          emailImports={data.emailImports}
          initialDriveConnected={data.initialDriveConnected}
          readiness={data.readiness}
        />
      </Suspense>
    </>
  );
}
