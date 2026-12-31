import { Suspense } from "react";

import { auth } from "@/auth";
import { EmailsClient } from "@/components/my-vault/emails/EmailsClient";
import { prisma } from "@/lib/prisma";

export default async function EmailsPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const userId = session.user.id;

  const [emails, total, unreadCount, inboxCount, gmailConn, outlookConn] = await Promise.all([
    prisma.emailMessage.findMany({
      where: { ownerId: userId, isArchived: false },
      orderBy: { receivedAt: "desc" },
      take: 25,
      select: {
        id: true,
        emailMessageId: true,
        threadId: true,
        sourceProvider: true,
        fromAddress: true,
        fromName: true,
        toAddresses: true,
        ccAddresses: true,
        subject: true,
        snippet: true,
        receivedAt: true,
        isRead: true,
        isStarred: true,
        isArchived: true,
        hasAttachments: true,
        _count: { select: { attachments: true } },
      },
    }),
    prisma.emailMessage.count({
      where: { ownerId: userId, isArchived: false },
    }),
    prisma.emailMessage.count({
      where: { ownerId: userId, isArchived: false, isRead: false },
    }),
    prisma.emailMessage.count({
      where: { ownerId: userId, isArchived: false },
    }),
    prisma.gmailConnection.findUnique({
      where: { ownerId: userId },
      select: { status: true },
    }),
    prisma.outlookConnection.findUnique({
      where: { ownerId: userId },
      select: { status: true },
    }),
  ]);

  const serializedEmails = emails.map((e) => ({
    ...e,
    receivedAt: e.receivedAt.toISOString(),
    attachmentCount: e._count.attachments,
  }));

  const hasConnectedAccount =
    gmailConn?.status === "CONNECTED" || outlookConn?.status === "CONNECTED";

  return (
    <Suspense fallback={null}>
      <EmailsClient
        initialEmails={serializedEmails}
        initialTotal={total}
        initialUnreadCount={unreadCount}
        initialInboxCount={inboxCount}
        hasConnectedAccount={hasConnectedAccount}
      />
    </Suspense>
  );
}
