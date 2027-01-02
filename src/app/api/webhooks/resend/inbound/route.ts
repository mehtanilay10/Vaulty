import { isIP } from "node:net";

import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";

import {
  ALLOWED_RESEND_ATTACHMENT_HOSTS,
  MAX_INBOUND_ATTACHMENT_BYTES,
  MAX_INBOUND_ATTACHMENTS,
  RESEND_ID_PATTERN,
} from "@/lib/constants";
import { consumeSecurityAttempt } from "@/lib/security-rate-limit";
import { sha256Hex } from "@/lib/server-crypto";
import { cleanAddress } from "@/lib/sync/email-sync-engine";
import {
  type InboundEmailAttachmentInput,
  processInboundEmail,
  resolveUserForInboundEmail,
} from "@/lib/sync/inbound-email-service";
import { verifyResendWebhookSignature } from "@/lib/sync/resend-webhook-verifier";

function resolveTrustedAttachmentUrl(rawUrl: string): URL | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    return null;
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !hostname ||
    !ALLOWED_RESEND_ATTACHMENT_HOSTS.has(hostname) ||
    isIP(hostname) !== 0 ||
    hostname === "localhost" ||
    hostname.endsWith(".local")
  ) {
    return null;
  }

  return parsed;
}

async function getResendReceivedEmailContent(
  emailId: string,
): Promise<{ text?: string | null; html?: string | null } | null> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.receiving.get(emailId);
    if (error || !data) return null;
    return { text: data.text, html: data.html };
  } catch {
    console.warn("[resend-inbound-webhook] Failed to fetch received email body.");
    return null;
  }
}

async function getResendAttachmentDownloadUrl(
  emailId: string,
  attachmentId: string,
): Promise<string | null> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return null;

  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.receiving.attachments.get({
      emailId,
      id: attachmentId,
    });
    if (error || !data?.download_url) return null;
    return data.download_url;
  } catch {
    console.warn("[resend-inbound-webhook] Failed to fetch attachment metadata.");
    return null;
  }
}

async function downloadAttachmentBuffer(downloadUrl: string): Promise<Buffer | null> {
  const safeUrl = resolveTrustedAttachmentUrl(downloadUrl);
  if (!safeUrl) {
    console.warn("[resend-inbound-webhook] Skipped untrusted attachment download URL.");
    return null;
  }

  try {
    const res = await fetch(safeUrl, {
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;

    const contentLength = Number(res.headers.get("content-length") || 0);
    if (contentLength > MAX_INBOUND_ATTACHMENT_BYTES) return null;

    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    return buffer.length <= MAX_INBOUND_ATTACHMENT_BYTES ? buffer : null;
  } catch {
    console.error("[resend-inbound-webhook] Failed downloading attachment.");
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const forwardedFor = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const clientIp = forwardedFor || req.headers.get("x-real-ip") || "unknown";
    const rate = await consumeSecurityAttempt({
      key: `webhook:resend-inbound:${sha256Hex(clientIp)}`,
      limit: 300,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      const retryAfter = rate.retryAfterSeconds ?? 60;
      return NextResponse.json(
        { error: "Too many requests." },
        { status: 429, headers: { "Retry-After": String(retryAfter) } },
      );
    }

    const rawBody = await req.text();
    const webhookSecret = process.env.RESEND_INBOUND_WEBHOOK_SECRET;

    // Fail closed: without a configured secret the endpoint cannot distinguish
    // Resend deliveries from forged requests, so reject everything.
    if (!webhookSecret) {
      console.error(
        "[resend-inbound-webhook] RESEND_INBOUND_WEBHOOK_SECRET is not configured; rejecting request.",
      );
      return NextResponse.json({ error: "Inbound webhook is not configured." }, { status: 500 });
    }

    const svixId = req.headers.get("svix-id");
    const svixTimestamp = req.headers.get("svix-timestamp");
    const svixSignature = req.headers.get("svix-signature");

    const isValid = verifyResendWebhookSignature({
      secret: webhookSecret,
      payload: rawBody,
      svixId,
      svixTimestamp,
      svixSignature,
    });

    if (!isValid) {
      console.error("[resend-inbound-webhook] Invalid signature verification");
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const eventType = (payload.type as string) || "";
    // Resend triggers "email.received" or "inbox.email.received"
    if (eventType && !eventType.includes("received")) {
      return NextResponse.json({ received: true, ignored: `Event ${eventType} not handled` });
    }

    const data = (payload.data as Record<string, unknown>) || payload;
    const emailIdValue =
      typeof data.email_id === "string"
        ? data.email_id
        : typeof data.id === "string"
          ? data.id
          : null;
    const emailId = emailIdValue || `resend_${Date.now()}`;
    const resendEmailId =
      emailIdValue && RESEND_ID_PATTERN.test(emailIdValue) ? emailIdValue : null;
    const from = (data.from as string) || "";
    const toRecipients = Array.isArray(data.to)
      ? (data.to as string[])
      : typeof data.to === "string"
        ? [data.to]
        : [];
    const ccRecipients = Array.isArray(data.cc)
      ? (data.cc as string[])
      : typeof data.cc === "string"
        ? [data.cc]
        : [];
    const bccRecipients = Array.isArray(data.bcc)
      ? (data.bcc as string[])
      : typeof data.bcc === "string"
        ? [data.bcc]
        : [];
    const replyTo =
      Array.isArray(data.reply_to) && typeof data.reply_to[0] === "string"
        ? data.reply_to[0]
        : typeof data.reply_to === "string"
          ? data.reply_to
          : undefined;
    const subject = (data.subject as string) || "No Subject";
    let textBody = (data.text as string) || "";
    let htmlBody = (data.html as string) || "";

    const allRecipients = [...toRecipients, ...ccRecipients, ...bccRecipients].filter(Boolean);
    if (allRecipients.length === 0) {
      return NextResponse.json({ error: "Missing recipient address." }, { status: 400 });
    }

    // Resolve user across To, Cc, and Bcc recipients (not only toRecipients[0])
    let recipient = allRecipients[0];
    let user: Awaited<ReturnType<typeof resolveUserForInboundEmail>> = null;
    for (const candidate of allRecipients) {
      const resolved = await resolveUserForInboundEmail(candidate, from);
      if (resolved) {
        recipient = candidate;
        user = resolved;
        break;
      }
    }

    if (!user) {
      console.warn("[resend-inbound-webhook] No active user matching recipient.");
      return NextResponse.json({
        received: true,
        message: "Recipient not recognized or inbound forwarding disabled for user.",
      });
    }

    if (!textBody && !htmlBody && resendEmailId) {
      const fetchedBody = await getResendReceivedEmailContent(resendEmailId);
      if (fetchedBody) {
        textBody = fetchedBody.text || "";
        htmlBody = fetchedBody.html || "";
      }
    }

    const rawAttachments = Array.isArray(data.attachments)
      ? (data.attachments as Array<Record<string, unknown>>).slice(0, MAX_INBOUND_ATTACHMENTS)
      : [];
    const parsedAttachments: InboundEmailAttachmentInput[] = [];

    for (const att of rawAttachments) {
      const filename = (att.filename as string) || "document.pdf";
      const mimeType =
        (att.content_type as string) || (att.mimeType as string) || "application/pdf";

      let dataBuffer: Buffer | null = null;
      if (typeof att.content === "string" && att.content.length > 0) {
        const estimatedBytes = Math.floor((att.content.length * 3) / 4);
        if (estimatedBytes <= MAX_INBOUND_ATTACHMENT_BYTES) {
          dataBuffer = Buffer.from(att.content, "base64");
        }
      } else if (resendEmailId && typeof att.id === "string" && RESEND_ID_PATTERN.test(att.id)) {
        const downloadUrl = await getResendAttachmentDownloadUrl(resendEmailId, att.id);
        if (downloadUrl) {
          dataBuffer = await downloadAttachmentBuffer(downloadUrl);
        }
      }

      if (
        dataBuffer &&
        dataBuffer.length > 0 &&
        dataBuffer.length <= MAX_INBOUND_ATTACHMENT_BYTES
      ) {
        parsedAttachments.push({
          filename,
          mimeType,
          data: dataBuffer,
        });
      }
    }

    const result = await processInboundEmail({
      userId: user.id,
      from: cleanAddress(from),
      to: recipient,
      toList: toRecipients,
      ccList: ccRecipients,
      bccList: bccRecipients,
      replyTo,
      subject,
      textBody,
      htmlBody,
      messageId: emailId,
      receivedAt: new Date(),
      attachments: parsedAttachments,
    });

    return NextResponse.json({
      received: true,
      status: "PROCESSED",
      result,
    });
  } catch (error) {
    console.error("[resend-inbound-webhook] Processing error:", error);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
