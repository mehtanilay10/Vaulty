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

/**
 * Validate master password strength
 */
export function validateMasterPassword(password: string): {
  isValid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (password.length < 8) {
    errors.push("Password must be at least 8 characters long");
  }

  if (!/[A-Z]/.test(password)) {
    errors.push("Password must contain at least one uppercase letter");
  }

  if (!/[a-z]/.test(password)) {
    errors.push("Password must contain at least one lowercase letter");
  }

  if (!/[0-9]/.test(password)) {
    errors.push("Password must contain at least one number");
  }

  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    errors.push("Password must contain at least one special character");
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}
