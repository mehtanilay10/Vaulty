import { notFound } from "next/navigation";

import { auth } from "@/auth";
import { DocumentDetailClient } from "@/components/my-vault/documents/DocumentDetailClient";
import { checkDocumentAccess } from "@/lib/authz";
import { prisma } from "@/lib/prisma";

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ documentId: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) return null;

  const { documentId } = await params;
  const access = await checkDocumentAccess(session.user.id, documentId);

  if (!access.hasAccess) {
    notFound();
  }

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      owner: { select: { id: true, name: true, email: true, image: true } },
      folder: {
        select: {
          id: true,
          name: true,
          parent: { select: { id: true, name: true } },
        },
      },
      tags: { include: { tag: true } },
      aiProcessing: true,
      ...(access.isOwner
        ? {
            wealthAccounts: {
              orderBy: { createdAt: "desc" as const },
              include: {
                account: {
                  select: {
                    id: true,
                    name: true,
                    type: true,
                    currency: true,
                    currentBalance: true,
                  },
                },
              },
            },
            wealthTransactions: {
              orderBy: { date: "desc" as const },
              take: 10,
              select: {
                id: true,
                accountId: true,
                type: true,
                amount: true,
                currency: true,
                description: true,
                date: true,
                account: { select: { id: true, name: true } },
              },
            },
            reminders: {
              where: { userId: session.user.id, isActive: true },
              orderBy: { dueAt: "asc" as const },
              select: {
                id: true,
                title: true,
                category: true,
                dueAt: true,
                isCompleted: true,
              },
            },
          }
        : {}),
    },
  });

  if (!document) {
    notFound();
  }

  // Fetch owned folders for move dropdown
  const folders = await prisma.folder.findMany({
    where: { ownerId: session.user.id },
    select: { id: true, name: true, parentId: true },
    orderBy: { name: "asc" },
  });

  const familyOwner = document.ownerId !== session.user.id ? document.owner : null;

  return (
    <DocumentDetailClient
      document={JSON.parse(JSON.stringify(document))}
      folders={JSON.parse(JSON.stringify(folders))}
      isOwner={access.isOwner}
      familyOwner={familyOwner}
    />
  );
}
