import { describe, expect, it } from "vitest";

import { buildEmailAttachmentR2Key, signR2Request } from "./r2";

describe("R2 storage client", () => {
  it("builds sanitized R2 keys for email attachments", () => {
    const key = buildEmailAttachmentR2Key(
      "user_123",
      "email_456",
      "att_789",
      "Bank Statement (Jan 2026).pdf",
    );
    expect(key).toBe("emails/user_123/email_456/att_789-Bank_Statement_Jan_2026_.pdf");
  });

  it("signs AWS SigV4 requests for R2", () => {
    const { url, headers } = signR2Request({
      method: "PUT",
      config: {
        accountId: "acc123",
        accessKeyId: "key123",
        secretAccessKey: "secret123",
        bucketName: "vaulty",
      },
      key: "emails/u1/e1/a1-file.pdf",
      payloadHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      contentType: "application/pdf",
      now: new Date("2026-01-01T00:00:00.000Z"),
    });

    expect(url).toBe("https://acc123.r2.cloudflarestorage.com/vaulty/emails/u1/e1/a1-file.pdf");
    expect(headers["x-amz-date"]).toBe("20260101T000000Z");
    expect(headers.Authorization).toContain(
      "AWS4-HMAC-SHA256 Credential=key123/20260101/auto/s3/aws4_request",
    );
    expect(headers.Authorization).toContain(
      "SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date",
    );
  });
});
