import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authModule from "@/auth";
import * as authzModule from "@/lib/authz";
import * as csrfModule from "@/lib/csrf";
import { prisma } from "@/lib/prisma";

import { DELETE, POST } from "./route";

vi.mock("@/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/csrf", () => ({
  validateCSRFRequest: vi.fn(),
}));

vi.mock("@/lib/authz", () => ({
  checkDocumentAccess: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    wealthAccount: { findFirst: vi.fn() },
    wealthAccountDocument: { upsert: vi.fn(), deleteMany: vi.fn() },
  },
}));

describe("/api/wealth/accounts/[id]/documents", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(csrfModule.validateCSRFRequest).mockReturnValue(true);
  });

  it("links a document when user owns account and has document access", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({
      id: "user-1",
    } as never);
    vi.mocked(prisma.wealthAccount.findFirst).mockResolvedValueOnce({ id: "acc-1" } as never);
    vi.mocked(authzModule.checkDocumentAccess).mockResolvedValueOnce({
      hasAccess: true,
      isOwner: true,
      permission: "OWNER",
    } as never);
    vi.mocked(prisma.wealthAccountDocument.upsert).mockResolvedValueOnce({
      id: "link-1",
      accountId: "acc-1",
      documentId: "doc-1",
      document: { id: "doc-1", name: "Policy.pdf", mimeType: "application/pdf" },
    } as never);

    const req = new NextRequest("http://localhost:3000/api/wealth/accounts/acc-1/documents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ documentId: "doc-1" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: "acc-1" }) });
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.link.document.name).toBe("Policy.pdf");
  });

  it("rejects linking when user lacks document access", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({
      id: "user-1",
    } as never);
    vi.mocked(prisma.wealthAccount.findFirst).mockResolvedValueOnce({ id: "acc-1" } as never);
    vi.mocked(authzModule.checkDocumentAccess).mockResolvedValueOnce({
      hasAccess: false,
      isOwner: false,
      permission: "NONE",
    } as never);

    const req = new NextRequest("http://localhost:3000/api/wealth/accounts/acc-1/documents", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ documentId: "doc-secret" }),
    });
    const res = await POST(req, { params: Promise.resolve({ id: "acc-1" }) });
    expect(res.status).toBe(403);
  });

  it("unlinks a document from an owned wealth account", async () => {
    vi.mocked(authModule.getCurrentUser).mockResolvedValueOnce({
      id: "user-1",
    } as never);
    vi.mocked(prisma.wealthAccount.findFirst).mockResolvedValueOnce({ id: "acc-1" } as never);
    vi.mocked(prisma.wealthAccountDocument.deleteMany).mockResolvedValueOnce({ count: 1 } as never);

    const req = new NextRequest(
      "http://localhost:3000/api/wealth/accounts/acc-1/documents?documentId=doc-1",
      { method: "DELETE" },
    );
    const res = await DELETE(req, { params: Promise.resolve({ id: "acc-1" }) });
    expect(res.status).toBe(200);
    expect(prisma.wealthAccountDocument.deleteMany).toHaveBeenCalledWith({
      where: { accountId: "acc-1", documentId: "doc-1" },
    });
  });
});
