import { NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const documents = await prisma.document.findMany({
      where: {
        ownerId: user.id,
        storageStatus: "CONFLICT",
      },
      orderBy: { updatedAt: "desc" },
      take: 100,
      select: {
        id: true,
        name: true,
        mimeType: true,
        sizeBytes: true,
        updatedAt: true,
        storageFileId: true,
        storageModifiedAt: true,
        storageWebViewLink: true,
        folder: { select: { id: true, name: true } },
      },
    });

    const documentIds = documents.map((d) => d.id);
    const conflictEvents = documentIds.length
      ? await prisma.syncEvent.findMany({
          where: {
            userId: user.id,
            documentId: { in: documentIds },
            operation: "CONFLICT",
          },
          orderBy: { createdAt: "desc" },
          select: { documentId: true, metadata: true, createdAt: true },
        })
      : [];

    const latestByDocument = new Map<string, { metadata: string | null; createdAt: Date }>();
    for (const event of conflictEvents) {
      if (event.documentId && !latestByDocument.has(event.documentId)) {
        latestByDocument.set(event.documentId, {
          metadata: event.metadata,
          createdAt: event.createdAt,
        });
      }
    }

    const items = documents.map((doc) => {
      let conflictMeta: { vaultyModified?: string; driveModified?: string } = {};
      const raw = latestByDocument.get(doc.id)?.metadata;
      if (raw) {
        try {
          conflictMeta = JSON.parse(raw);
        } catch {
          // ignore malformed metadata
        }
      }
      return {
        ...doc,
        conflictDetectedAt: latestByDocument.get(doc.id)?.createdAt ?? null,
        conflictMeta,
      };
    });

    return NextResponse.json(
      { conflicts: items },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("GET /api/documents/conflicts error:", error);
    return NextResponse.json({ error: "Failed to fetch sync conflicts." }, { status: 500 });
  }
}
