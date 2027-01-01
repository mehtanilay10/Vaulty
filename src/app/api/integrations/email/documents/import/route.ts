import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import {
  hasGoogleDriveConnection,
  importEmailDocumentCandidate,
  resolveEmailImportFolderId,
} from "@/lib/sync/email-import-services";

const importSchema = z.object({
  id: z.string().optional(),
  ids: z.array(z.string()).optional(),
  all: z.boolean().optional(),
  folderId: z.string().optional(),
  folderMapping: z.record(z.string(), z.string()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    // Verify Google Drive connection is active for storing documents
    if (!(await hasGoogleDriveConnection(user.id))) {
      return NextResponse.json(
        {
          error:
            "Google Drive is not connected. Please connect your Google Drive in Settings before importing documents.",
        },
        { status: 400 },
      );
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsed = importSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }
    const { id, ids, all, folderId, folderMapping } = parsed.data;

    const targetFolderId = await resolveEmailImportFolderId(user.id, folderId);

    const candidateFilter = all
      ? {}
      : ids && ids.length > 0
        ? { id: { in: ids } }
        : { id: id ? id : "" };

    const candidates = await prisma.emailDocumentImport.findMany({
      where: {
        ownerId: user.id,
        status: "PENDING",
        ...candidateFilter,
      },
      take: 100,
    });

    if (candidates.length === 0) {
      return NextResponse.json({ error: "No pending documents found to import." }, { status: 404 });
    }

    const importedDocs: Array<{ id: string; name: string }> = [];

    for (const item of candidates) {
      const specificFolderId = (folderMapping && folderMapping[item.id]) || targetFolderId;
      const uploadedDoc = await importEmailDocumentCandidate({
        userId: user.id,
        importId: item.id,
        folderId: specificFolderId,
      });
      importedDocs.push({ id: uploadedDoc.documentId, name: uploadedDoc.name });
    }

    await createAuditLog({
      userId: user.id,
      action: "EMAIL_DOCUMENT_IMPORT",
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
      metadata: {
        importedCount: importedDocs.length,
        documentIds: importedDocs.map((d) => d.id),
      },
    });

    return NextResponse.json({
      success: true,
      count: importedDocs.length,
      documents: importedDocs,
    });
  } catch (error) {
    console.error("POST /api/integrations/email/documents/import error:", error);
    return NextResponse.json({ error: "Failed to import documents." }, { status: 500 });
  }
}
