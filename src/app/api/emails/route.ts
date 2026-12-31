import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim();
    const folder = searchParams.get("folder") || "inbox";
    const provider = (searchParams.get("provider") || "ALL").toUpperCase();
    const unreadOnly = searchParams.get("unread") === "true";
    const hasAttachmentsOnly = searchParams.get("hasAttachments") === "true";
    const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
    const limit = Math.min(50, Math.max(10, Number(searchParams.get("limit") || "25") || 25));

    const where: Prisma.EmailMessageWhereInput = {
      ownerId: user.id,
    };

    if (folder === "inbox") {
      where.isArchived = false;
    } else if (folder === "starred") {
      where.isStarred = true;
    } else if (folder === "archived") {
      where.isArchived = true;
    }

    if (provider === "GMAIL" || provider === "OUTLOOK" || provider === "FORWARDING") {
      where.sourceProvider = provider;
    }

    if (unreadOnly) {
      where.isRead = false;
    }

    if (hasAttachmentsOnly) {
      where.hasAttachments = true;
    }

    if (q) {
      where.OR = [
        { subject: { contains: q, mode: "insensitive" } },
        { fromAddress: { contains: q, mode: "insensitive" } },
        { fromName: { contains: q, mode: "insensitive" } },
        { snippet: { contains: q, mode: "insensitive" } },
        { textBody: { contains: q, mode: "insensitive" } },
        { toAddresses: { has: q } },
      ];
    }

    const [emails, total, unreadCount, totalInbox] = await Promise.all([
      prisma.emailMessage.findMany({
        where,
        orderBy: { receivedAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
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
          _count: {
            select: { attachments: true },
          },
        },
      }),
      prisma.emailMessage.count({ where }),
      prisma.emailMessage.count({
        where: { ownerId: user.id, isArchived: false, isRead: false },
      }),
      prisma.emailMessage.count({
        where: { ownerId: user.id, isArchived: false },
      }),
    ]);

    return NextResponse.json(
      {
        emails: emails.map((e) => ({
          ...e,
          attachmentCount: e._count.attachments,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
        counts: {
          unread: unreadCount,
          inbox: totalInbox,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("GET /api/emails error:", error);
    return NextResponse.json({ error: "Failed to load emails." }, { status: 500 });
  }
}
