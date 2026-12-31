import { createHash, createHmac } from "node:crypto";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicBaseUrl?: string;
}

function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim();
  const publicBaseUrl = process.env.R2_PUBLIC_BASE_URL?.trim() || undefined;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    return null;
  }

  return { accountId, accessKeyId, secretAccessKey, bucketName, publicBaseUrl };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

export function getR2BucketName(): string | null {
  return process.env.R2_BUCKET_NAME?.trim() || null;
}

export function buildEmailAttachmentR2Key(
  userId: string,
  emailId: string,
  attachmentId: string,
  filename: string,
): string {
  const safeName =
    filename
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 120) || "attachment";
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeEmail = emailId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeAtt = attachmentId.replace(/[^a-zA-Z0-9_-]/g, "");
  return `emails/${safeUser}/${safeEmail}/${safeAtt}-${safeName}`;
}

function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

function encodeR2Path(key: string): string {
  return key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

export function signR2Request(args: {
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  config: R2Config;
  key: string;
  payloadHash: string;
  contentType?: string;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const { method, config, key, payloadHash, contentType, now = new Date() } = args;
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const encodedBucket = encodeURIComponent(config.bucketName);
  const encodedKey = encodeR2Path(key.replace(/^\/+/, ""));
  const canonicalUri = `/${encodedBucket}/${encodedKey}`;
  const { amzDate, dateStamp } = formatAmzDate(now);
  const region = "auto";
  const service = "s3";

  const canonicalHeadersMap: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    canonicalHeadersMap["content-type"] = contentType;
  }

  const sortedHeaderKeys = Object.keys(canonicalHeadersMap).sort();
  const canonicalHeaders = sortedHeaderKeys.map((k) => `${k}:${canonicalHeadersMap[k]}\n`).join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "", // canonical query string
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    Authorization: authorization,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    headers["Content-Type"] = contentType;
  }

  return {
    url: `https://${host}${canonicalUri}`,
    headers,
  };
}

/**
 * Uploads an attachment buffer to Cloudflare R2.
 * Returns `{ key, bucket }` on success, or throws on failure.
 */
export async function uploadToR2(
  key: string,
  data: Buffer,
  contentType = "application/octet-stream",
): Promise<{ key: string; bucket: string }> {
  const config = getR2Config();
  if (!config) {
    throw new Error("Cloudflare R2 is not configured.");
  }

  const payloadHash = sha256Hex(data);
  const { url, headers } = signR2Request({
    method: "PUT",
    config,
    key,
    payloadHash,
    contentType,
  });

  const response = await fetch(url, {
    method: "PUT",
    headers,
    body: new Uint8Array(data),
    cache: "no-store",
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`R2 upload failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  return { key, bucket: config.bucketName };
}

/**
 * Downloads an object from Cloudflare R2.
 */
export async function downloadFromR2(
  key: string,
): Promise<{ data: Buffer; contentType: string | null }> {
  const config = getR2Config();
  if (!config) {
    throw new Error("Cloudflare R2 is not configured.");
  }

  const payloadHash = sha256Hex("");
  const { url, headers } = signR2Request({
    method: "GET",
    config,
    key,
    payloadHash,
  });

  const response = await fetch(url, {
    method: "GET",
    headers,
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`R2 download failed (${response.status})`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return {
    data: Buffer.from(arrayBuffer),
    contentType: response.headers.get("content-type"),
  };
}

/**
 * Deletes an object from Cloudflare R2. Ignores 404.
 */
export async function deleteFromR2(key: string): Promise<void> {
  const config = getR2Config();
  if (!config) return;

  const payloadHash = sha256Hex("");
  const { url, headers } = signR2Request({
    method: "DELETE",
    config,
    key,
    payloadHash,
  });

  const response = await fetch(url, {
    method: "DELETE",
    headers,
    cache: "no-store",
  });

  if (!response.ok && response.status !== 404) {
    throw new Error(`R2 delete failed (${response.status})`);
  }
}
