import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { prisma } from "@/lib/prisma";
import { downloadFromR2 } from "@/lib/storage/r2";

interface RouteParams {
  params: Promise<{ id: string; attachmentId: string }>;
}

const SAFE_INLINE_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "text/plain",
]);

function safeFilenameHeader(filename: string): string {
  return filename.replace(/["\\\r\n]/g, "_").slice(0, 180) || "attachment";
}

export async function GET(req: NextRequest, { params }: RouteParams) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id, attachmentId } = await params;
    const attachment = await prisma.emailAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        email: {
          select: { id: true, ownerId: true, emailMessageId: true },
        },
      },
    });

    if (
      !attachment ||
      attachment.emailId !== id ||
      attachment.ownerId !== user.id ||
      attachment.email.ownerId !== user.id
    ) {
      return NextResponse.json({ error: "Attachment not found." }, { status: 404 });
    }

    let fileBuffer: Buffer | null = null;
    let contentType = attachment.mimeType || "application/octet-stream";

    if (attachment.r2Key) {
      const downloaded = await downloadFromR2(attachment.r2Key);
      fileBuffer = downloaded.data;
      if (downloaded.contentType) {
        contentType = downloaded.contentType;
      }
    } else {
      // Fallback for inbound attachments staged in PostgreSQL if R2 wasn't active
      const inboundFallback = await prisma.inboundEmailAttachment.findFirst({
        where: {
          userId: user.id,
          emailMessageId: attachment.email.emailMessageId,
          filename: attachment.filename,
        },
        select: { data: true, mimeType: true },
      });
      if (inboundFallback) {
        fileBuffer = Buffer.from(inboundFallback.data);
        contentType = inboundFallback.mimeType || contentType;
      }
    }

    if (!fileBuffer) {
      return NextResponse.json(
        { error: "Attachment binary is not available in storage." },
        { status: 404 },
      );
    }

    const inlineRequested = new URL(req.url).searchParams.get("inline") === "true";
    const disposition =
      inlineRequested && SAFE_INLINE_TYPES.has(contentType.toLowerCase()) ? "inline" : "attachment";

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(fileBuffer.length),
        "Content-Disposition": `${disposition}; filename="${safeFilenameHeader(attachment.filename)}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/emails/[id]/attachments/[attachmentId] error:", error);
    return NextResponse.json({ error: "Failed to download attachment." }, { status: 500 });
  }
}
