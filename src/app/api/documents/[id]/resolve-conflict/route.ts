import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { readJsonRecord } from "@/lib/api-validation";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { getProviderForDocument } from "@/lib/storage/factory";

const ResolveSchema = z.object({
  resolution: z.enum(["drive", "vaulty"]),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { id } = await params;
    const raw = await readJsonRecord(req);
    const parsed = ResolveSchema.safeParse(raw ?? {});
    if (!parsed.success) {
      return NextResponse.json(
        { error: "resolution must be 'drive' or 'vaulty'." },
        { status: 400 },
      );
    }
    const { resolution } = parsed.data;

    const document = await prisma.document.findFirst({
      where: { id, ownerId: user.id },
      include: { folder: { select: { storageFolderId: true } } },
    });

    if (!document) {
      return NextResponse.json({ error: "Document not found." }, { status: 404 });
    }
    if (document.storageStatus !== "CONFLICT") {
      return NextResponse.json(
        { error: "This document has no pending sync conflict." },
        { status: 409 },
      );
    }
    if (!document.storageFileId) {
      return NextResponse.json(
        { error: "Document has no linked Drive file to resolve." },
        { status: 400 },
      );
    }

    const { provider } = await getProviderForDocument({
      id: document.id,
      storageProvider: document.storageProvider,
      storageFileId: document.storageFileId,
      ownerId: document.ownerId,
      folderId: document.folderId,
    });

    if (resolution === "drive") {
      // Accept the Drive version: pull fresh metadata and mark the document active.
      const driveFile = await provider.getFile(document.storageFileId);
      if (!driveFile) {
        await prisma.document.update({
          where: { id: document.id },
          data: { storageStatus: "DELETED_EXTERNALLY" },
        });
        return NextResponse.json({
          success: true,
          resolution: "drive",
          storageStatus: "DELETED_EXTERNALLY",
        });
      }

      await prisma.document.update({
        where: { id: document.id },
        data: {
          name: driveFile.name,
          storageFileId: driveFile.id,
          storageParentId: driveFile.parentId ?? null,
          storageModifiedAt: driveFile.modifiedAt,
          storageChecksum: driveFile.checksum || null,
          storageVersion: driveFile.version,
          storageWebViewLink: driveFile.webViewLink || null,
          storageStatus: "ACTIVE",
        },
      });
    } else {
      // Keep the Vaulty version: push Vaulty metadata (name + folder location)
      // to Drive, then adopt the resulting Drive file state.
      const folderDriveId = document.folder?.storageFolderId ?? undefined;
      await provider.updateFile(document.storageFileId, {
        name: document.name,
        ...(folderDriveId ? { parentId: folderDriveId } : {}),
      });

      const driveFile = await provider.getFile(document.storageFileId);
      await prisma.document.update({
        where: { id: document.id },
        data: {
          ...(driveFile
            ? {
                storageFileId: driveFile.id,
                storageParentId: driveFile.parentId ?? null,
                storageModifiedAt: driveFile.modifiedAt,
                storageChecksum: driveFile.checksum || null,
                storageVersion: driveFile.version,
                storageWebViewLink: driveFile.webViewLink || null,
              }
            : {}),
          storageStatus: "ACTIVE",
        },
      });
    }

    await prisma.syncEvent.create({
      data: {
        userId: user.id,
        provider: document.storageProvider,
        documentId: document.id,
        operation: "CONFLICT",
        status: "SUCCESS",
        metadata: JSON.stringify({ resolution, resolvedBy: user.id }),
        completedAt: new Date(),
      },
    });

    return NextResponse.json({ success: true, resolution });
  } catch (error) {
    console.error("POST /api/documents/[id]/resolve-conflict error:", error);
    const message = error instanceof Error ? error.message : "Failed to resolve conflict.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
