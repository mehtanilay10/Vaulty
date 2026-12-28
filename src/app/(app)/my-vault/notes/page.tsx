import { Suspense } from "react";

import { auth } from "@/auth";
import { NotesClient } from "@/components/my-vault/notes/NotesClient";
import { prisma } from "@/lib/prisma";

export default async function NotesPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const [notes, sharedFamilyCount] = await Promise.all([
    prisma.notePage.findMany({
      where: { userId: session.user.id, isArchived: false },
      orderBy: [{ isPinned: "desc" }, { updatedAt: "desc" }],
    }),
    prisma.familyMembership.count({
      where: { memberId: session.user.id, shareNotes: true },
    }),
  ]);

  return (
    <>
      <Suspense fallback={null}>
        <NotesClient
          initialNotes={JSON.parse(JSON.stringify(notes))}
          hasFamilyNotes={sharedFamilyCount > 0}
        />
      </Suspense>
    </>
  );
}
