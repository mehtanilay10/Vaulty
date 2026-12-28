import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { readJsonRecord } from "@/lib/api-validation";
import { validateLinkedDocumentId } from "@/lib/cross-module-links";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";

const LinkDocumentSchema = z
  .object({
    documentId: z.string().trim().min(1).max(128),
  })
  .strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { id: accountId } = await params;
    const account = await prisma.wealthAccount.findFirst({
      where: { id: accountId, ownerId: user.id },
      select: { id: true },
    });
    if (!account) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const body = await readJsonRecord(req);
    const parsed = LinkDocumentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "A valid documentId is required." }, { status: 400 });
    }

    const docCheck = await validateLinkedDocumentId(user.id, parsed.data.documentId);
    if (!docCheck.ok || !docCheck.documentId) {
      return NextResponse.json(
        { error: docCheck.ok ? "A valid documentId is required." : docCheck.error },
        { status: docCheck.ok ? 400 : docCheck.status },
      );
    }

    const link = await prisma.wealthAccountDocument.upsert({
      where: {
        accountId_documentId: {
          accountId,
          documentId: docCheck.documentId,
        },
      },
      create: {
        accountId,
        documentId: docCheck.documentId,
      },
      update: {},
      include: {
        document: {
          select: {
            id: true,
            name: true,
            mimeType: true,
            expiryDate: true,
            folder: { select: { id: true, name: true } },
          },
        },
      },
    });

    return NextResponse.json({ link }, { status: 201 });
  } catch (error) {
    console.error("POST /api/wealth/accounts/[id]/documents error:", error);
    return NextResponse.json({ error: "Failed to link document." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { id: accountId } = await params;
    const documentId = new URL(req.url).searchParams.get("documentId")?.trim();
    if (!documentId) {
      return NextResponse.json({ error: "documentId is required." }, { status: 400 });
    }

    const account = await prisma.wealthAccount.findFirst({
      where: { id: accountId, ownerId: user.id },
      select: { id: true },
    });
    if (!account) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    await prisma.wealthAccountDocument.deleteMany({
      where: { accountId, documentId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/wealth/accounts/[id]/documents error:", error);
    return NextResponse.json({ error: "Failed to unlink document." }, { status: 500 });
  }
}
