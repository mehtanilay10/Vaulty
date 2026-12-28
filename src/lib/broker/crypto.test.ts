import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { decryptBrokerSecret, encryptBrokerSecret } from "./crypto";

describe("broker secret encryption", () => {
  const prevAuthSecret = process.env.AUTH_SECRET;
  const prevBrokerSecret = process.env.BROKER_TOKEN_SECRET;

  beforeEach(() => {
    process.env.AUTH_SECRET = "0123456789abcdef0123456789abcdef";
    delete process.env.BROKER_TOKEN_SECRET;
  });

  afterEach(() => {
    if (prevAuthSecret !== undefined) process.env.AUTH_SECRET = prevAuthSecret;
    else delete process.env.AUTH_SECRET;

    if (prevBrokerSecret !== undefined) process.env.BROKER_TOKEN_SECRET = prevBrokerSecret;
    else delete process.env.BROKER_TOKEN_SECRET;
  });

  it("encrypts and decrypts secrets round-trip", () => {
    const encrypted = encryptBrokerSecret("kite_secret_12345");
    expect(encrypted.startsWith("v1.")).toBe(true);
    expect(encrypted).not.toContain("kite_secret_12345");
    expect(decryptBrokerSecret(encrypted)).toBe("kite_secret_12345");
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptBrokerSecret("upstox_token_abc");
    const parts = encrypted.split(".");
    parts[3] = `${parts[3].slice(0, -2)}AA`;
    expect(() => decryptBrokerSecret(parts.join("."))).toThrow();
  });

  it("rejects empty values", () => {
    expect(() => encryptBrokerSecret("   ")).toThrow();
  });
});
