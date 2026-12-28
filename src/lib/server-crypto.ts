/**
 * Server-side crypto utilities using bcrypt
 * Used for master password hashing and verification on the server
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

import bcrypt from "bcryptjs";

import { BCRYPT_ROUNDS, FAILED_VERIFY_MIN_DURATION_MS } from "@/lib/constants";

/**
 * Compute SHA-256 hex digest of a string or buffer.
 * Standard helper used across reset tokens, rate-limit keys, and verifiers.
 */
export function sha256Hex(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/**
 * Hash a reset token using SHA-256 for secure database persistence and lookup.
 */
export function hashResetToken(token: string): string {
  return sha256Hex(token);
}

async function padFailedVerification(startedAt: number): Promise<void> {
  const remaining = FAILED_VERIFY_MIN_DURATION_MS - (Date.now() - startedAt);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

/**
 * Hash master password using bcrypt
 */
export async function hashMasterPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/**
 * Verify master password against stored bcrypt hash
 */
export async function verifyMasterPassword(password: string, storedHash: string): Promise<boolean> {
  const startedAt = Date.now();
  let valid = false;

  if (storedHash.startsWith("$2")) {
    try {
      valid = await bcrypt.compare(password, storedHash);
    } catch {
      valid = false;
    }
  }

  if (!valid) {
    await padFailedVerification(startedAt);
  }

  return valid;
}

/**
 * Generate a random token for password reset
 */
export function generateResetToken(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Hash a PIN using bcrypt for secure storage
 */
export async function hashPin(pin: string): Promise<string> {
  return bcrypt.hash(pin, BCRYPT_ROUNDS);
}

/**
 * Verify a PIN against stored hash
 */
export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  return bcrypt.compare(pin, storedHash);
}

function wealthPinEncryptionKey(): Buffer {
  const secret = process.env.WEALTH_PIN_SECRET || process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "A dedicated WEALTH_PIN_SECRET (32+ characters) or AUTH_SECRET is required to protect account PINs.",
    );
  }
  return createHash("sha256").update(`vaulty:wealth-pin:v1:${secret}`).digest();
}

/**
 * Encrypt a wealth account PIN (e.g., voucher PIN) using AES-256-GCM so it can
 * be securely stored at rest and decrypted for authorized owner display.
 */
export function encryptWealthPin(pin: string): string {
  const trimmed = pin.trim();
  if (trimmed.startsWith("enc:v1:")) return trimmed;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", wealthPinEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  return `enc:v1:${iv.toString("base64url")}:${cipher.getAuthTag().toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Decrypt an encrypted wealth account PIN. Returns null for empty or legacy
 * one-way hashed PINs so hashes are never surfaced in the UI.
 */
export function decryptWealthPin(stored: string | null | undefined): string | null {
  if (!stored || !stored.startsWith("enc:v1:")) {
    return null;
  }
  try {
    const [, version, iv, tag, ciphertext] = stored.split(":");
    if (version !== "v1" || !iv || !tag || !ciphertext) {
      return null;
    }
    const decipher = createDecipheriv(
      "aes-256-gcm",
      wealthPinEncryptionKey(),
      Buffer.from(iv, "base64url"),
    );
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch (error) {
    console.error("[wealth-pin] Failed to decrypt wealth PIN:", error);
    return null;
  }
}

export function withDecryptedPin<T extends { pin?: string | null }>(
  account: T,
): Omit<T, "pin"> & { pin: string | null } {
  return {
    ...account,
    pin: decryptWealthPin(account.pin),
  };
}
