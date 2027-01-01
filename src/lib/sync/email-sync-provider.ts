import type { GmailEmailForClassification } from "@/lib/gmail/classify-transaction-emails";
import { createAuthorizedGmail, decryptGmailRefreshToken } from "@/lib/gmail/oauth";
import {
  extractGmailMessageHtml,
  extractGmailMessageText,
} from "@/lib/gmail/parse-transaction-email";
import {
  encryptOutlookRefreshToken,
  getOutlookAllAttachments,
  getOutlookMessages,
  getOutlookPdfAttachments,
  normalizeOutlookBody,
  type OutlookMessage,
  type OutlookRecipient,
  refreshOutlookAccessToken,
} from "@/lib/outlook/oauth";
import { prisma } from "@/lib/prisma";
import {
  type EmailAttachmentInput,
  parseAddressListHeader,
} from "@/lib/sync/email-message-persistence";

export type EmailProviderName = "GMAIL" | "OUTLOOK";

export interface ProviderConnection {
  emailAddress: string | null;
  syncPageToken: string | null;
  lastSyncedAt: Date | null;
  refreshTokenEncrypted: string;
  status: string;
}

export interface ProviderPage {
  /** Provider-native message ids when message content must be fetched separately. */
  messageIds?: string[];
  /** Classification-ready emails when the provider returns full content inline. */
  emails?: GmailEmailForClassification[];
  nextCursor: string | null;
  scannedCount: number;
  empty: boolean;
}

export interface StatementAttachment {
  id: string;
  filename: string;
  mimeType: string;
  data: Buffer;
}

export interface EmailSyncProvider {
  provider: EmailProviderName;
  /** Human-readable provider name used in logs and user-facing messages. */
  label: string;
  findConnection(userId: string): Promise<ProviderConnection | null>;
  /**
   * Establish an authenticated session. On token failure the provider must mark
   * the connection RECONNECT_REQUIRED and return `{ error }`.
   */
  authenticate(
    userId: string,
    connection: ProviderConnection,
  ): Promise<{ session: unknown } | { error: string }>;
  listPage(
    session: unknown,
    args: {
      cursor: string | null;
      lookbackDays?: number;
      isIncremental: boolean;
      lastSyncedAt: Date | null;
      connectionEmail: string | null;
      pageSize?: number;
    },
  ): Promise<ProviderPage>;
  /** Fetch classification-ready content for provider-native message ids. */
  fetchEmails(session: unknown, messageIds: string[]): Promise<GmailEmailForClassification[]>;
  /** Convert a classification messageId back to the provider-native id. */
  nativeMessageId(classificationId: string): string;
  getStatementAttachments(
    session: unknown,
    email: GmailEmailForClassification,
  ): Promise<StatementAttachment[]>;
  getAllAttachments?(
    session: unknown,
    email: GmailEmailForClassification,
  ): Promise<EmailAttachmentInput[]>;
  /**
   * Persist the pagination cursor. `lastSyncedAt === undefined` leaves the
   * timestamp untouched; a Date stamps the sync time.
   */
  saveCursor(userId: string, cursor: string | null, lastSyncedAt?: Date): Promise<void>;
}

export function cleanAddress(value: string): string {
  if (typeof value !== "string") return "unknown";
  const trimmed = value.trim();
  if (!trimmed) return "unknown";
  const lt = trimmed.indexOf("<");
  const gt = lt >= 0 ? trimmed.indexOf(">", lt + 1) : -1;
  const candidate = (lt >= 0 && gt > lt ? trimmed.slice(lt + 1, gt) : trimmed).trim();
  const emailRegex =
    /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  if (candidate.length <= 320 && emailRegex.test(candidate)) {
    return candidate;
  }
  return candidate.replace(/[\r\n\x00]/g, "").slice(0, 320) || "unknown";
}

type GmailClient = ReturnType<typeof createAuthorizedGmail>["gmail"];

interface GmailSession {
  gmail: GmailClient;
}

function headerValue(
  headers: Array<{ name?: string | null; value?: string | null }> | null | undefined,
  name: string,
): string {
  return headers?.find((header) => header.name?.toLowerCase() === name.toLowerCase())?.value || "";
}

async function loadGmailBatch(
  gmail: GmailClient,
  messageIds: string[],
): Promise<GmailEmailForClassification[]> {
  const emails: GmailEmailForClassification[] = [];
  for (let offset = 0; offset < messageIds.length; offset += 10) {
    const fetched = await Promise.all(
      messageIds.slice(offset, offset + 10).map(async (messageId) => {
        const response = await gmail.users.messages.get({
          userId: "me",
          id: messageId,
          format: "full",
        });
        const message = response.data;
        const headers = message.payload?.headers;
        const receivedAt = new Date(Number(message.internalDate || Date.now()));
        const labelIds = (message.labelIds || []).filter((l): l is string => Boolean(l));
        const textBody =
          extractGmailMessageText(
            message.payload as Parameters<typeof extractGmailMessageText>[0],
          ) ||
          message.snippet ||
          "";
        const htmlBody = extractGmailMessageHtml(
          message.payload as Parameters<typeof extractGmailMessageHtml>[0],
        );
        return {
          messageId,
          threadId: message.threadId || null,
          from: headerValue(headers, "from"),
          to: parseAddressListHeader(headerValue(headers, "to")),
          cc: parseAddressListHeader(headerValue(headers, "cc")),
          bcc: parseAddressListHeader(headerValue(headers, "bcc")),
          replyTo: headerValue(headers, "reply-to") || null,
          subject: headerValue(headers, "subject").slice(0, 500),
          snippet: message.snippet || null,
          body: textBody,
          htmlBody,
          isRead: !labelIds.includes("UNREAD"),
          isStarred: labelIds.includes("STARRED"),
          labels: labelIds,
          receivedAt,
        } satisfies GmailEmailForClassification;
      }),
    );
    emails.push(...fetched);
  }
  return emails;
}

export async function loadGmailAllAttachments(
  gmail: GmailClient,
  messageId: string,
): Promise<EmailAttachmentInput[]> {
  const response = await gmail.users.messages.get({ userId: "me", id: messageId, format: "full" });
  const attachments: EmailAttachmentInput[] = [];
  const visit = async (part: NonNullable<typeof response.data.payload>) => {
    if (attachments.length >= 15) return;
    const filename = part.filename || "";
    const mimeType = part.mimeType || "application/octet-stream";
    const attachmentId = part.body?.attachmentId;
    const contentId = headerValue(part.headers, "content-id").replace(/^<|>$/g, "") || null;
    const isInline =
      headerValue(part.headers, "content-disposition").toLowerCase().startsWith("inline") ||
      Boolean(contentId && !filename);

    if ((filename || attachmentId) && Number(part.body?.size || 0) <= 20 * 1024 * 1024) {
      if (attachmentId) {
        const item = await gmail.users.messages.attachments.get({
          userId: "me",
          messageId,
          id: attachmentId,
        });
        if (item.data.data) {
          const data = Buffer.from(item.data.data, "base64url");
          if (data.length > 0 && data.length <= 20 * 1024 * 1024) {
            attachments.push({
              providerAttachmentId: attachmentId,
              filename: filename || `attachment_${attachments.length + 1}`,
              mimeType,
              sizeBytes: data.length,
              contentId,
              isInline,
              data,
            });
          }
        }
      } else if (part.body?.data && filename) {
        const data = Buffer.from(part.body.data, "base64url");
        if (data.length > 0 && data.length <= 20 * 1024 * 1024) {
          attachments.push({
            providerAttachmentId: `${messageId}-inline-${attachments.length}`,
            filename,
            mimeType,
            sizeBytes: data.length,
            contentId,
            isInline,
            data,
          });
        }
      }
    }
    for (const child of part.parts || []) await visit(child);
  };
  if (response.data.payload) await visit(response.data.payload);
  return attachments;
}

export async function loadGmailPdfAttachments(
  gmail: GmailClient,
  messageId: string,
): Promise<StatementAttachment[]> {
  const response = await gmail.users.messages.get({ userId: "me", id: messageId, format: "full" });
  const attachments: StatementAttachment[] = [];
  const visit = async (part: NonNullable<typeof response.data.payload>) => {
    const filename = part.filename || "";
    const mimeType = part.mimeType || "";
    const attachmentId = part.body?.attachmentId;
    if (
      (filename.toLowerCase().endsWith(".pdf") || mimeType.toLowerCase() === "application/pdf") &&
      Number(part.body?.size || 0) <= 20 * 1024 * 1024
    ) {
      if (attachmentId) {
        const item = await gmail.users.messages.attachments.get({
          userId: "me",
          messageId,
          id: attachmentId,
        });
        if (item.data.data) {
          const data = Buffer.from(item.data.data, "base64url");
          if (data.length <= 20 * 1024 * 1024) {
            attachments.push({
              id: attachmentId,
              filename: filename || "statement.pdf",
              mimeType: "application/pdf",
              data,
            });
          }
        }
      } else if (part.body?.data) {
        const data = Buffer.from(part.body.data, "base64url");
        if (data.length <= 20 * 1024 * 1024) {
          attachments.push({
            id: `${messageId}-inline-${attachments.length}`,
            filename: filename || "statement.pdf",
            mimeType: "application/pdf",
            data,
          });
        }
      }
    }
    for (const child of part.parts || []) await visit(child);
  };
  if (response.data.payload) await visit(response.data.payload);
  return attachments;
}

export const gmailSyncProvider: EmailSyncProvider = {
  provider: "GMAIL",
  label: "Gmail",

  async findConnection(userId) {
    return prisma.gmailConnection.findUnique({ where: { ownerId: userId } });
  },

  async authenticate(userId, connection) {
    let refreshToken: string;
    try {
      refreshToken = decryptGmailRefreshToken(connection.refreshTokenEncrypted);
    } catch {
      await prisma.gmailConnection.update({
        where: { ownerId: userId },
        data: { status: "RECONNECT_REQUIRED" },
      });
      console.error(`[GMAIL] Token decryption failed for user ${userId}. Reconnect required.`);
      return { error: "Gmail token decryption failed. Reconnect required." };
    }

    if (!refreshToken?.trim()) {
      console.error(`[GMAIL] Invalid or empty refresh token for user ${userId}.`);
      return { error: "Invalid refresh token." };
    }

    const { gmail } = createAuthorizedGmail(refreshToken);
    return { session: { gmail } satisfies GmailSession };
  },

  async listPage(session, args) {
    const { gmail } = session as GmailSession;

    let dateFilter = "";
    if (args.lookbackDays) {
      dateFilter = `newer_than:${args.lookbackDays}d`;
    } else if (args.isIncremental && args.lastSyncedAt) {
      const lastDate = new Date(args.lastSyncedAt);
      const bufferDate = new Date(lastDate.getTime() - 24 * 60 * 60 * 1000);
      const yyyy = bufferDate.getUTCFullYear();
      const mm = String(bufferDate.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(bufferDate.getUTCDate()).padStart(2, "0");
      dateFilter = `after:${yyyy}/${mm}/${dd}`;
    }

    const query = [dateFilter, "-in:sent", "-in:drafts"].filter(Boolean).join(" ");

    const listResponse = await gmail.users.messages.list({
      userId: "me",
      q: query,
      maxResults: args.pageSize ?? 30,
      ...(args.cursor ? { pageToken: args.cursor } : {}),
    });

    const messageIds = (listResponse.data.messages || [])
      .map((message) => message.id)
      .filter((id): id is string => Boolean(id));

    return {
      messageIds,
      nextCursor: listResponse.data.nextPageToken || null,
      scannedCount: messageIds.length,
      empty: messageIds.length === 0,
    };
  },

  fetchEmails(session, messageIds) {
    return loadGmailBatch((session as GmailSession).gmail, messageIds);
  },

  nativeMessageId: (id) => id,

  getStatementAttachments(session, email) {
    return loadGmailPdfAttachments((session as GmailSession).gmail, email.messageId);
  },

  getAllAttachments(session, email) {
    return loadGmailAllAttachments((session as GmailSession).gmail, email.messageId);
  },

  async saveCursor(userId, cursor, lastSyncedAt) {
    await prisma.gmailConnection.update({
      where: { ownerId: userId },
      data: {
        syncPageToken: cursor,
        ...(lastSyncedAt !== undefined ? { lastSyncedAt } : {}),
      },
    });
  },
};

function formatOutlookRecipients(recipients?: OutlookRecipient[]): string[] {
  return (recipients || [])
    .map((r) => {
      const addr = r.emailAddress?.address?.trim();
      const name = r.emailAddress?.name?.trim();
      if (!addr) return "";
      return name ? `${name} <${addr}>` : addr;
    })
    .filter(Boolean);
}

export function toOutlookClassificationEmail(message: OutlookMessage): GmailEmailForClassification {
  const addr = message.from?.emailAddress?.address || "unknown";
  const name = message.from?.emailAddress?.name?.trim();
  const from = name ? `${name} <${addr}>` : addr;
  const receivedAt = new Date(message.receivedDateTime || Date.now());
  const messageId = `outlook:${message.id}`;
  const isHtml = message.body?.contentType?.toLowerCase() === "html";
  return {
    messageId,
    threadId: message.conversationId || null,
    from,
    to: formatOutlookRecipients(message.toRecipients),
    cc: formatOutlookRecipients(message.ccRecipients),
    bcc: formatOutlookRecipients(message.bccRecipients),
    replyTo: formatOutlookRecipients(message.replyTo)[0] || null,
    subject: (message.subject || "").slice(0, 500),
    snippet: message.bodyPreview || null,
    body: normalizeOutlookBody(message),
    htmlBody: isHtml ? message.body?.content || null : null,
    isRead: message.isRead ?? false,
    isStarred: message.flag?.flagStatus === "flagged",
    receivedAt: Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt,
  };
}

interface OutlookSession {
  accessToken: string;
  /** Raw messages from the most recent page, keyed by classification messageId. */
  pageCache: Map<string, OutlookMessage>;
}

export const outlookSyncProvider: EmailSyncProvider = {
  provider: "OUTLOOK",
  label: "Outlook",

  async findConnection(userId) {
    return prisma.outlookConnection.findUnique({ where: { ownerId: userId } });
  },

  async authenticate(userId, connection) {
    let tokens: { accessToken: string; refreshToken: string };
    try {
      tokens = await refreshOutlookAccessToken(connection.refreshTokenEncrypted);
      if (tokens.refreshToken) {
        await prisma.outlookConnection.update({
          where: { ownerId: userId },
          data: { refreshTokenEncrypted: encryptOutlookRefreshToken(tokens.refreshToken) },
        });
      }
    } catch {
      await prisma.outlookConnection.update({
        where: { ownerId: userId },
        data: { status: "RECONNECT_REQUIRED" },
      });
      console.error(`[OUTLOOK] Token refresh failed for user ${userId}. Reconnect required.`);
      return { error: "Outlook token refresh failed. Reconnect required." };
    }

    return { session: { accessToken: tokens.accessToken, pageCache: new Map() } };
  },

  async listPage(session, args) {
    const outlook = session as OutlookSession;

    let graphFilter: string;
    if (args.isIncremental && args.lastSyncedAt) {
      const lastDate = new Date(args.lastSyncedAt);
      const bufferDate = new Date(lastDate.getTime() - 24 * 60 * 60 * 1000);
      graphFilter = `receivedDateTime ge ${bufferDate.toISOString()} and isDraft eq false`;
    } else {
      graphFilter = "isDraft eq false";
    }

    const pageData = await getOutlookMessages(outlook.accessToken, args.cursor, {
      filter: args.cursor ? undefined : graphFilter,
      top: args.pageSize,
    });

    // Filter out drafts and messages sent by the user so we only scan incoming mail.
    const messages = (pageData.messages || []).filter((msg) => {
      if (msg.isDraft) return false;
      const fromAddr = msg.from?.emailAddress?.address?.trim().toLowerCase();
      const connAddr = args.connectionEmail?.trim().toLowerCase();
      if (fromAddr && connAddr && fromAddr === connAddr) return false;
      return true;
    });

    const emails = messages.map(toOutlookClassificationEmail);
    outlook.pageCache = new Map(emails.map((email, index) => [email.messageId, messages[index]]));

    return {
      emails,
      nextCursor: pageData.nextLink,
      scannedCount: messages.length,
      empty: messages.length === 0,
    };
  },

  fetchEmails(session, messageIds) {
    const outlook = session as OutlookSession;
    return Promise.resolve(
      messageIds
        .map((id) => outlook.pageCache.get(id))
        .filter((msg): msg is OutlookMessage => Boolean(msg))
        .map(toOutlookClassificationEmail),
    );
  },

  nativeMessageId: (id) => id.replace(/^outlook:/, ""),

  async getStatementAttachments(session, email) {
    const outlook = session as OutlookSession;
    const rawId = email.messageId.replace(/^outlook:/, "");
    const message = outlook.pageCache.get(email.messageId);
    if (!message?.hasAttachments) return [];
    return getOutlookPdfAttachments(outlook.accessToken, rawId);
  },

  async getAllAttachments(session, email) {
    const outlook = session as OutlookSession;
    const rawId = email.messageId.replace(/^outlook:/, "");
    const message = outlook.pageCache.get(email.messageId);
    if (!message?.hasAttachments) return [];
    return getOutlookAllAttachments(outlook.accessToken, rawId);
  },

  async saveCursor(userId, cursor, lastSyncedAt) {
    await prisma.outlookConnection.update({
      where: { ownerId: userId },
      data: {
        syncPageToken: cursor,
        ...(lastSyncedAt !== undefined ? { lastSyncedAt } : {}),
      },
    });
  },
};
