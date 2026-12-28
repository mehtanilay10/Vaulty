import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

import type { BrokerConnection, WealthAccount } from "@prisma/client";

import type { BrokerConnectionDTO } from "@/types";

function getBrokerEncryptionKey(): Buffer {
  const secret = process.env.BROKER_TOKEN_SECRET?.trim() || process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      "A dedicated BROKER_TOKEN_SECRET (32+ characters) or AUTH_SECRET is required to protect broker credentials.",
    );
  }
  return createHash("sha256").update(`vaulty:broker-token:v1:${secret}`).digest();
}

export function encryptBrokerSecret(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error("Cannot encrypt an empty broker credential.");
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getBrokerEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptBrokerSecret(stored: string | null | undefined): string {
  if (!stored) {
    throw new Error("Stored broker credential is missing.");
  }
  const [version, ivValue, tagValue, encryptedValue, extra] = stored.split(".");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue || extra) {
    throw new Error("Stored broker credential has an unsupported format.");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    getBrokerEncryptionKey(),
    Buffer.from(ivValue, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

type ConnectionWithAccounts = BrokerConnection & {
  stockAccount?: Pick<WealthAccount, "id" | "name" | "currentBalance" | "currency"> | null;
  mfAccount?: Pick<WealthAccount, "id" | "name" | "currentBalance" | "currency"> | null;
};

export function sanitizeBrokerConnection(conn: ConnectionWithAccounts): BrokerConnectionDTO {
  return {
    id: conn.id,
    label: conn.label,
    provider: conn.provider,
    authMode: conn.authMode,
    status: conn.status,
    brokerUserId: conn.brokerUserId,
    brokerUserName: conn.brokerUserName,
    hasApiKey: Boolean(conn.apiKeyEncrypted),
    hasApiSecret: Boolean(conn.apiSecretEncrypted),
    hasAccessToken: Boolean(conn.accessTokenEncrypted),
    isTokenExpired: Boolean(
      conn.authMode === "OAUTH_DAILY" &&
      conn.tokenExpiresAt &&
      conn.tokenExpiresAt.getTime() <= Date.now(),
    ),
    tokenExpiresAt: conn.tokenExpiresAt,
    syncStocks: conn.syncStocks,
    syncMutualFunds: conn.syncMutualFunds,
    stockAccountId: conn.stockAccountId,
    mfAccountId: conn.mfAccountId,
    stockAccount: conn.stockAccount
      ? {
          id: conn.stockAccount.id,
          name: conn.stockAccount.name,
          currentBalance: conn.stockAccount.currentBalance.toString(),
          currency: conn.stockAccount.currency,
        }
      : null,
    mfAccount: conn.mfAccount
      ? {
          id: conn.mfAccount.id,
          name: conn.mfAccount.name,
          currentBalance: conn.mfAccount.currentBalance.toString(),
          currency: conn.mfAccount.currency,
        }
      : null,
    lastSyncedAt: conn.lastSyncedAt,
    lastTradeSyncedAt: conn.lastTradeSyncedAt,
    historicalBackfilledAt: conn.historicalBackfilledAt,
    lastSyncError: conn.lastSyncError,
    lastSyncSummary:
      conn.lastSyncSummary && typeof conn.lastSyncSummary === "object"
        ? (conn.lastSyncSummary as Record<string, unknown>)
        : null,
    createdAt: conn.createdAt,
    updatedAt: conn.updatedAt,
  };
}
