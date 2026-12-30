import { randomBytes } from "node:crypto";

import { Mail } from "lucide-react";

import { auth } from "@/auth";
import { T } from "@/components/i18n/T";
import { PageHeader } from "@/components/shell/PageHeader";
import { K, TranslationKey } from "@/i18n";
import { prisma } from "@/lib/prisma";

import { EmailSyncClient } from "./EmailSyncClient";

export default async function EmailSyncPage({
  searchParams,
}: {
  searchParams?: Promise<{
    gmail_connected?: string;
    gmail_error?: string;
    outlook_connected?: string;
    outlook_error?: string;
  }>;
}) {
  const session = await auth();
  if (!session?.user?.id) return null;

  const resolvedParams = searchParams ? await searchParams : {};
  let initialMessage: TranslationKey | undefined;
  let initialError: TranslationKey | undefined;

  if (resolvedParams.gmail_connected === "true") {
    initialMessage = K.emailSync.gmailConnectedMsg;
  } else if (resolvedParams.gmail_error) {
    initialError = K.emailSync.gmailErrorMsg;
  } else if (resolvedParams.outlook_connected === "true") {
    initialMessage = K.emailSync.outlookConnectedMsg;
  } else if (resolvedParams.outlook_error) {
    initialError = K.emailSync.outlookErrorMsg;
  }

  const [
    userRecord,
    gmailConnection,
    outlookConnection,
    accounts,
    folders,
    txCount,
    docCount,
    remCount,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        email: true,
        inboundEmailSlug: true,
        inboundEmailToken: true,
        inboundEmailEnabled: true,
      },
    }),
    prisma.gmailConnection.findUnique({
      where: { ownerId: session.user.id },
      select: {
        emailAddress: true,
        status: true,
        lastSyncedAt: true,
        connectedAt: true,
        syncPageToken: true,
        syncLookbackDays: true,
      },
    }),
    prisma.outlookConnection.findUnique({
      where: { ownerId: session.user.id },
      select: {
        emailAddress: true,
        status: true,
        lastSyncedAt: true,
        connectedAt: true,
        syncPageToken: true,
      },
    }),
    prisma.wealthAccount.findMany({
      where: { ownerId: session.user.id, status: "ACTIVE" },
      select: { id: true, name: true, bankName: true, type: true, currency: true },
      orderBy: { name: "asc" },
    }),
    prisma.folder.findMany({
      where: { ownerId: session.user.id },
      select: { id: true, name: true, parentId: true },
      orderBy: { name: "asc" },
    }),
    prisma.emailTransactionImport.count({
      where: { ownerId: session.user.id, status: "PENDING" },
    }),
    prisma.emailDocumentImport.count({
      where: { ownerId: session.user.id, status: "PENDING" },
    }),
    prisma.emailReminderImport.count({
      where: { ownerId: session.user.id, status: "PENDING" },
    }),
  ]);

  const domain = process.env.INBOUND_EMAIL_DOMAIN || "inbound.example.com";
  const defaultSlug =
    userRecord?.inboundEmailSlug ||
    userRecord?.email
      ?.split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "") ||
    "user";

  let token = userRecord?.inboundEmailToken;
  if (!token) {
    token = randomBytes(4).toString("hex");
    await prisma.user.update({
      where: { id: session.user.id },
      data: { inboundEmailToken: token, inboundEmailSlug: defaultSlug },
    });
  }

  const initialInboundConfig = {
    forwardingAddress: `${defaultSlug}+${token}@${domain}`,
    enabled: userRecord?.inboundEmailEnabled ?? true,
  };

  return (
    <>
      <PageHeader title={<T k={K.emailSync.title} />} icon={<Mail className="h-5 w-5" />} />

      <EmailSyncClient
        initialInboundConfig={initialInboundConfig}
        initialGmailConnection={
          gmailConnection
            ? JSON.parse(
                JSON.stringify({
                  emailAddress: gmailConnection.emailAddress,
                  status: gmailConnection.status,
                  lastSyncedAt: gmailConnection.lastSyncedAt,
                  connectedAt: gmailConnection.connectedAt,
                  syncLookbackDays: gmailConnection.syncLookbackDays,
                }),
              )
            : null
        }
        initialGmailHasMore={Boolean(gmailConnection?.syncPageToken)}
        initialGmailLookbackDays={gmailConnection?.syncLookbackDays || 7}
        initialOutlookConnection={
          outlookConnection
            ? JSON.parse(
                JSON.stringify({
                  emailAddress: outlookConnection.emailAddress,
                  status: outlookConnection.status,
                  lastSyncedAt: outlookConnection.lastSyncedAt,
                  connectedAt: outlookConnection.connectedAt,
                }),
              )
            : null
        }
        initialOutlookHasMore={Boolean(outlookConnection?.syncPageToken)}
        initialOutlookLookbackDays={7}
        accounts={accounts}
        folders={folders}
        initialCounts={{
          transactions: txCount,
          documents: docCount,
          reminders: remCount,
        }}
        initialMessage={initialMessage}
        initialError={initialError}
      />
    </>
  );
}
