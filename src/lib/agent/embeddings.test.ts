import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockDocumentFindMany, mockCheckDocumentAccess } = vi.hoisted(() => ({
  mockDocumentFindMany: vi.fn(),
  mockCheckDocumentAccess: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: vi.fn().mockResolvedValue([]),
    document: { findMany: mockDocumentFindMany },
    documentEmbedding: { findUnique: vi.fn(), upsert: vi.fn() },
    familyMembership: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));

vi.mock("@/lib/authz", () => ({
  checkDocumentAccess: mockCheckDocumentAccess,
}));

vi.mock("@/lib/gemini", () => ({
  generateTextEmbedding: vi.fn().mockResolvedValue(null),
}));

import {
  computeLexicalVector,
  cosineSimilarity,
  hybridSearchDocuments,
} from "@/lib/agent/embeddings";

describe("agent/embeddings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("produces normalized lexical vectors with high similarity for related text", () => {
    const v1 = computeLexicalVector("Dubai Ejari Tenancy Contract AED 92000");
    const v2 = computeLexicalVector("ejari contract dubai tenancy");
    const v3 = computeLexicalVector("zerodha equity mutual fund portfolio");

    expect(v1).toHaveLength(128);
    expect(cosineSimilarity(v1, v2)).toBeGreaterThan(cosineSimilarity(v1, v3));
  });

  it("ranks authorized documents using hybrid scoring and filters unauthorized docs", async () => {
    mockDocumentFindMany.mockResolvedValue([
      {
        id: "doc-ejari",
        name: "UAE_Ejari_Dubai_Marina.pdf",
        folderId: "f1",
        expiryDate: new Date("2027-01-20"),
        folder: { id: "f1", name: "Home & Property" },
        tags: [{ tag: { name: "ejari" } }, { tag: { name: "dubai" } }],
        aiProcessing: {
          summaryMarkdown: "Dubai Land Department Ejari lease contract AED 92,000",
          extractedText: "EJARI NO 12026048192 DUBAI MARINA",
          status: "COMPLETED",
        },
        embedding: null,
      },
      {
        id: "doc-secret",
        name: "Unauthorized_Ejari.pdf",
        folderId: "f2",
        expiryDate: null,
        folder: { id: "f2", name: "Private" },
        tags: [],
        aiProcessing: null,
        embedding: null,
      },
    ]);

    mockCheckDocumentAccess.mockImplementation(async (_uid: string, docId: string) => ({
      hasAccess: docId === "doc-ejari",
      isOwner: docId === "doc-ejari",
      isShared: false,
      permission: docId === "doc-ejari" ? "OWNER" : "NONE",
    }));

    const results = await hybridSearchDocuments({
      userId: "user-1",
      query: "dubai ejari contract",
      limit: 5,
    });

    expect(results).toHaveLength(1);
    expect(results[0].id).toBe("doc-ejari");
    expect(results[0].score).toBeGreaterThan(0.1);
  });
});
