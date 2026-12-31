import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockUploadToR2, mockIsR2Configured } = vi.hoisted(() => ({
  mockPrisma: {
    emailMessage: {
      upsert: vi.fn(),
    },
    emailAttachment: {
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  },
  mockUploadToR2: vi.fn(),
  mockIsR2Configured: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/storage/r2", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/storage/r2")>();
  return {
    ...actual,
    isR2Configured: mockIsR2Configured,
    uploadToR2: mockUploadToR2,
  };
});

import {
  parseAddressListHeader,
  parseSenderIdentity,
  persistEmailMessage,
} from "./email-message-persistence";

describe("email-message-persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.emailMessage.upsert.mockResolvedValue({ id: "em_1" });
    mockPrisma.emailAttachment.count.mockResolvedValue(0);
    mockPrisma.emailAttachment.create.mockResolvedValue({ id: "att_1" });
    mockPrisma.emailAttachment.update.mockResolvedValue({ id: "att_1" });
    mockIsR2Configured.mockReturnValue(true);
    mockUploadToR2.mockResolvedValue({
      key: "emails/u1/em_1/att_1-statement.pdf",
      bucket: "vaulty",
    });
  });

  it("parses sender display name and address", () => {
    expect(parseSenderIdentity('"HDFC Bank" <alerts@hdfcbank.net>')).toEqual({
      fromName: "HDFC Bank",
      fromAddress: "alerts@hdfcbank.net",
    });
    expect(parseSenderIdentity("noreply@example.com")).toEqual({
      fromName: null,
      fromAddress: "noreply@example.com",
    });
  });

  it("splits comma-separated address headers while respecting quoted names", () => {
    expect(parseAddressListHeader('"Doe, Jane" <jane@example.com>, bob@example.com')).toEqual([
      '"Doe, Jane" <jane@example.com>',
      "bob@example.com",
    ]);
  });

  it("persists email message and mirrors attachments to R2", async () => {
    const id = await persistEmailMessage({
      ownerId: "u1",
      emailMessageId: "gmail_123",
      sourceProvider: "GMAIL",
      from: "Bank <bank@example.com>",
      to: ["me@example.com"],
      cc: ["cc@example.com"],
      bcc: [],
      subject: "Monthly Statement",
      textBody: "Your statement is attached.",
      htmlBody: "<p>Your statement is attached.</p>",
      receivedAt: new Date("2026-01-15T10:00:00.000Z"),
      attachments: [
        {
          filename: "statement.pdf",
          mimeType: "application/pdf",
          data: Buffer.from("pdf-bytes"),
        },
      ],
    });

    expect(id).toBe("em_1");
    expect(mockPrisma.emailMessage.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ownerId_emailMessageId: { ownerId: "u1", emailMessageId: "gmail_123" } },
        create: expect.objectContaining({
          fromAddress: "bank@example.com",
          fromName: "Bank",
          toAddresses: ["me@example.com"],
          ccAddresses: ["cc@example.com"],
          hasAttachments: true,
        }),
      }),
    );
    expect(mockUploadToR2).toHaveBeenCalledWith(
      "emails/u1/em_1/att_1-statement.pdf",
      Buffer.from("pdf-bytes"),
      "application/pdf",
    );
    expect(mockPrisma.emailAttachment.update).toHaveBeenCalledWith({
      where: { id: "att_1" },
      data: {
        r2Key: "emails/u1/em_1/att_1-statement.pdf",
        r2Bucket: "vaulty",
      },
    });
  });
});
