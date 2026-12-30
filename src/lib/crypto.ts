/**
 * Client-side encryption utilities using Web Crypto API
 * All encryption happens client-side; server only stores encrypted data
 */

import {
  CURRENT_PBKDF2_ITERATIONS,
  KEY_LENGTH,
  MAX_PBKDF2_ITERATIONS,
  SALT_LENGTH,
} from "@/lib/constants";
import { getWebCrypto } from "@/lib/web-crypto";

/**
 * Convert string to ArrayBuffer
 */
function stringToArrayBuffer(str: string): ArrayBuffer {
  const encoder = new TextEncoder();
  return encoder.encode(str).buffer;
}

/**
 * Convert ArrayBuffer to Base64
 */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Convert Base64 to ArrayBuffer
 */
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Generate a random salt for key derivation
 */
export async function generateSalt(): Promise<string> {
  const salt = getWebCrypto().getRandomValues(new Uint8Array(SALT_LENGTH));
  return arrayBufferToBase64(salt.buffer);
}

/**
 * Derive encryption key from master password using PBKDF2
 */
export async function deriveKey(
  masterPassword: string,
  salt: string,
  iterations: number = CURRENT_PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const cryptoApi = getWebCrypto();
  const saltBuffer = base64ToArrayBuffer(salt);
  const passwordBuffer = stringToArrayBuffer(masterPassword);

  const keyMaterial = await cryptoApi.subtle.importKey("raw", passwordBuffer, "PBKDF2", false, [
    "deriveKey",
  ]);

  return cryptoApi.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: saltBuffer,
      iterations: Math.max(CURRENT_PBKDF2_ITERATIONS, Math.min(iterations, MAX_PBKDF2_ITERATIONS)),
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: KEY_LENGTH },
    // Extractable so the key can be wrapped for PIN/passkey convenience unlock.
    true,
    ["encrypt", "decrypt"],
  );
}

const PASSWORD_RULE_MESSAGES: Record<string, string> = {
  tooShort: "Password must be at least 8 characters long",
  noUpper: "Password must contain at least one uppercase letter",
  noLower: "Password must contain at least one lowercase letter",
  noNumber: "Password must contain at least one number",
  noSpecial: "Password must contain at least one special character",
};

/**
 * Returns translation-key suffixes (under `common.passwordRules`) for each
 * failed master-password rule. Client components translate these via `t()`.
 */
export type PasswordRuleKey = "tooShort" | "noUpper" | "noLower" | "noNumber" | "noSpecial";

export function masterPasswordRuleKeys(password: string): PasswordRuleKey[] {
  const keys: PasswordRuleKey[] = [];

  if (password.length < 8) keys.push("tooShort");
  if (!/[A-Z]/.test(password)) keys.push("noUpper");
  if (!/[a-z]/.test(password)) keys.push("noLower");
  if (!/[0-9]/.test(password)) keys.push("noNumber");
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) keys.push("noSpecial");

  return keys;
}

/**
 * Validate master password strength
 */
export function validateMasterPassword(password: string): {
  isValid: boolean;
  errors: string[];
} {
  const errors = masterPasswordRuleKeys(password).map((key) => PASSWORD_RULE_MESSAGES[key]);

  return {
    isValid: errors.length === 0,
    errors,
  };
}
