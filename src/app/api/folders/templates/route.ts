import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { resolveFolderTemplatePack, resolveFolderTemplates } from "@/lib/folder-templates";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";

const TemplatesBodySchema = z
  .object({
    templateIds: z.array(z.string().trim().min(1).max(64)).min(1).max(20).optional(),
    pack: z.enum(["global", "regional", "india", "all"]).optional(),
  })
  .strict();

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.foldersTemplates,
    });
    if (rateLimited) return rateLimited;

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const rawBody = await req.json().catch(() => ({}));
    const parsed = TemplatesBodySchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid folder template selection." }, { status: 400 });
    }

    const { templates, invalidIds } = parsed.data.templateIds
      ? resolveFolderTemplates(parsed.data.templateIds)
      : parsed.data.pack
        ? { templates: resolveFolderTemplatePack(parsed.data.pack), invalidIds: [] }
        : resolveFolderTemplates(undefined);
    if (invalidIds.length > 0 || templates.length === 0) {
      return NextResponse.json(
        { error: "One or more folder template IDs are invalid." },
        { status: 400 },
      );
    }

    const [existingRootFolders, userRecord] = await Promise.all([
      prisma.folder.findMany({
        where: { ownerId: user.id, parentId: null },
        select: { id: true, name: true },
      }),
      prisma.user.findUnique({
        where: { id: user.id },
        select: { defaultStorageProvider: true },
      }),
    ]);

    const existingNames = new Set(existingRootFolders.map((f) => f.name.trim().toLowerCase()));
    const toCreate = templates.filter((t) => !existingNames.has(t.name.trim().toLowerCase()));
    const skippedCount = templates.length - toCreate.length;

    if (toCreate.length > 0) {
      const storageProvider = userRecord?.defaultStorageProvider || "GOOGLE_DRIVE";
      await prisma.folder.createMany({
        data: toCreate.map((template) => ({
          name: template.name,
          ownerId: user.id,
          parentId: null,
          storageProvider,
          storageFolderId: null,
        })),
      });

      await createAuditLog({
        userId: user.id,
        action: "FOLDER_CREATE",
        metadata: {
          source: "household_templates",
          templateIds: toCreate.map((t) => t.id),
          createdNames: toCreate.map((t) => t.name),
        },
        ipAddress: extractIpAddress(req),
        userAgent: extractUserAgent(req),
      });
    }

    const folders = await prisma.folder.findMany({
      where: { ownerId: user.id, parentId: null },
      include: {
        _count: { select: { documents: true, children: true } },
        shares: { select: { id: true, sharedWith: { select: { name: true, email: true } } } },
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json(
      {
        createdCount: toCreate.length,
        skippedCount,
        folders,
      },
      { status: toCreate.length > 0 ? 201 : 200 },
    );
  } catch (error) {
    console.error("POST /api/folders/templates error:", error);
    return NextResponse.json({ error: "Failed to apply folder templates." }, { status: 500 });
  }
}
