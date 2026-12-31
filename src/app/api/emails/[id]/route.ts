import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { createAuditLog } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { deleteFromR2 } from "@/lib/storage/r2";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const updateEmailSchema = z
  .object({
    isRead: z.boolean().optional(),
    isStarred: z.boolean().optional(),
    isArchived: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.isRead !== undefined || data.isStarred !== undefined || data.isArchived !== undefined,
    { message: "At least one field must be provided." },
  );

export async function GET(_req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const email = await prisma.emailMessage.findUnique({
      where: { id },
      include: {
        attachments: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            filename: true,
            mimeType: true,
            sizeBytes: true,
            contentId: true,
            isInline: true,
            r2Key: true,
          },
        },
      },
    });

    if (!email || email.ownerId !== user.id) {
      return NextResponse.json({ error: "Email not found." }, { status: 404 });
    }

    // Fetch linked extracted items across Wealth, Documents, and Reminders
    const [transactions, documents, reminders] = await Promise.all([
      prisma.emailTransactionImport.findMany({
        where: { ownerId: user.id, emailMessageId: email.emailMessageId },
        select: {
          id: true,
          description: true,
          amount: true,
          currency: true,
          type: true,
          status: true,
          date: true,
          accountId: true,
        },
      }),
      prisma.emailDocumentImport.findMany({
        where: { ownerId: user.id, emailMessageId: email.emailMessageId },
        select: {
          id: true,
          documentTitle: true,
          documentType: true,
          status: true,
          importedDocumentId: true,
        },
      }),
      prisma.emailReminderImport.findMany({
        where: { ownerId: user.id, emailMessageId: email.emailMessageId },
        select: {
          id: true,
          title: true,
          category: true,
          dueAt: true,
          status: true,
          importedReminderId: true,
        },
      }),
    ]);

    return NextResponse.json(
      {
        email: {
          ...email,
          attachments: email.attachments.map((att) => ({
            id: att.id,
            filename: att.filename,
            mimeType: att.mimeType,
            sizeBytes: att.sizeBytes,
            contentId: att.contentId,
            isInline: att.isInline,
            storedInR2: Boolean(att.r2Key),
          })),
        },
        linkedItems: {
          transactions: transactions.map((tx) => ({
            ...tx,
            amount: Number(tx.amount),
          })),
          documents,
          reminders,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("GET /api/emails/[id] error:", error);
    return NextResponse.json({ error: "Failed to load email." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.emailMessage.findUnique({
      where: { id },
      select: { id: true, ownerId: true },
    });

    if (!existing || existing.ownerId !== user.id) {
      return NextResponse.json({ error: "Email not found." }, { status: 404 });
    }

    const body = await req.json().catch(() => null);
    const parsed = updateEmailSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request body." },
        { status: 400 },
      );
    }

    const updated = await prisma.emailMessage.update({
      where: { id },
      data: parsed.data,
      select: {
        id: true,
        isRead: true,
        isStarred: true,
        isArchived: true,
      },
    });

    return NextResponse.json(
      { email: updated },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("PATCH /api/emails/[id] error:", error);
    return NextResponse.json({ error: "Failed to update email." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.emailMessage.findUnique({
      where: { id },
      include: {
        attachments: {
          select: { r2Key: true },
        },
      },
    });

    if (!existing || existing.ownerId !== user.id) {
      return NextResponse.json({ error: "Email not found." }, { status: 404 });
    }

    // Best-effort delete attachments from Cloudflare R2
    await Promise.allSettled(
      existing.attachments
        .map((att) => att.r2Key)
        .filter((key): key is string => Boolean(key))
        .map((key) => deleteFromR2(key)),
    );

    await prisma.emailMessage.delete({ where: { id } });

    await createAuditLog({
      userId: user.id,
      action: "EMAIL_DELETE",
      metadata: {
        emailId: id,
        sourceProvider: existing.sourceProvider,
      },
    });

    return NextResponse.json(
      { deleted: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("DELETE /api/emails/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete email." }, { status: 500 });
  }
}
