import { prisma } from "@/lib/prisma";
import { buildEmailAttachmentR2Key, isR2Configured, uploadToR2 } from "@/lib/storage/r2";

export interface EmailAttachmentInput {
  filename: string;
  mimeType: string;
  sizeBytes?: number;
  contentId?: string | null;
  isInline?: boolean;
  providerAttachmentId?: string | null;
  data?: Buffer;
}

export interface PersistEmailMessageInput {
  ownerId: string;
  emailMessageId: string;
  threadId?: string | null;
  sourceProvider: "GMAIL" | "OUTLOOK" | "FORWARDING";
  from: string;
  to?: string[];
  cc?: string[];
  bcc?: string[];
  replyTo?: string | null;
  subject?: string | null;
  snippet?: string | null;
  textBody?: string | null;
  htmlBody?: string | null;
  receivedAt: Date;
  isRead?: boolean;
  isStarred?: boolean;
  labels?: string[];
  attachments?: EmailAttachmentInput[];
}

export function parseSenderIdentity(raw: string): {
  fromAddress: string;
  fromName: string | null;
} {
  const trimmed = (raw || "").trim();
  if (!trimmed) return { fromAddress: "unknown", fromName: null };
  const match = trimmed.match(/^(.*?)\s*<([^<>]+)>\s*$/);
  if (match) {
    const name = match[1].trim().replace(/^["']|["']$/g, "");
    const addr = match[2].trim().slice(0, 320);
    return {
      fromAddress: addr || "unknown",
      fromName: name ? name.slice(0, 240) : null,
    };
  }
  return {
    fromAddress: trimmed.slice(0, 320),
    fromName: null,
  };
}

export function parseAddressListHeader(headerValue?: string | null): string[] {
  if (!headerValue?.trim()) return [];
  return headerValue
    .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 50)
    .map((part) => part.slice(0, 320));
}

export async function persistEmailMessage(input: PersistEmailMessageInput): Promise<string> {
  const { fromAddress, fromName } = parseSenderIdentity(input.from);
  const attachments = input.attachments ?? [];
  const hasAttachments = attachments.length > 0;
  const snippet =
    input.snippet?.trim().slice(0, 500) ||
    input.textBody?.replace(/\s+/g, " ").trim().slice(0, 500) ||
    null;

  const email = await prisma.emailMessage.upsert({
    where: {
      ownerId_emailMessageId: {
        ownerId: input.ownerId,
        emailMessageId: input.emailMessageId,
      },
    },
    create: {
      ownerId: input.ownerId,
      emailMessageId: input.emailMessageId,
      threadId: input.threadId || null,
      sourceProvider: input.sourceProvider,
      fromAddress,
      fromName,
      toAddresses: input.to ?? [],
      ccAddresses: input.cc ?? [],
      bccAddresses: input.bcc ?? [],
      replyTo: input.replyTo ? input.replyTo.slice(0, 320) : null,
      subject: input.subject ? input.subject.slice(0, 500) : null,
      snippet,
      textBody: input.textBody || null,
      htmlBody: input.htmlBody || null,
      receivedAt: input.receivedAt,
      isRead: input.isRead ?? false,
      isStarred: input.isStarred ?? false,
      labels: input.labels ?? [],
      hasAttachments,
    },
    update: {
      // Only update metadata if new info was provided; preserve user's local read/star/archive state
      hasAttachments: hasAttachments || undefined,
      htmlBody: input.htmlBody ?? undefined,
      textBody: input.textBody ?? undefined,
      toAddresses: input.to && input.to.length > 0 ? input.to : undefined,
      ccAddresses: input.cc && input.cc.length > 0 ? input.cc : undefined,
      bccAddresses: input.bcc && input.bcc.length > 0 ? input.bcc : undefined,
    },
    select: { id: true },
  });

  if (attachments.length > 0) {
    const existingCount = await prisma.emailAttachment.count({
      where: { emailId: email.id },
    });

    if (existingCount === 0) {
      const r2Enabled = isR2Configured();

      for (let i = 0; i < attachments.length; i++) {
        const att = attachments[i];
        const createdAtt = await prisma.emailAttachment.create({
          data: {
            ownerId: input.ownerId,
            emailId: email.id,
            filename: (att.filename || `attachment_${i + 1}`).slice(0, 255),
            mimeType: (att.mimeType || "application/octet-stream").slice(0, 128),
            sizeBytes: att.data ? att.data.length : (att.sizeBytes ?? 0),
            contentId: att.contentId ? att.contentId.slice(0, 255) : null,
            isInline: att.isInline ?? false,
            providerAttachmentId: att.providerAttachmentId
              ? att.providerAttachmentId.slice(0, 255)
              : null,
          },
          select: { id: true },
        });

        if (r2Enabled && att.data && att.data.length > 0) {
          try {
            const key = buildEmailAttachmentR2Key(
              input.ownerId,
              email.id,
              createdAtt.id,
              att.filename || `attachment_${i + 1}`,
            );
            const uploaded = await uploadToR2(
              key,
              att.data,
              att.mimeType || "application/octet-stream",
            );
            await prisma.emailAttachment.update({
              where: { id: createdAtt.id },
              data: {
                r2Key: uploaded.key,
                r2Bucket: uploaded.bucket,
              },
            });
          } catch (r2Err) {
            console.warn(
              `[email-message-persistence] Failed uploading attachment ${createdAtt.id} to R2:`,
              r2Err instanceof Error ? r2Err.message : r2Err,
            );
          }
        }
      }
    }
  }

  return email.id;
}
