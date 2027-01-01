import { createHash } from "node:crypto";

import { checkDocumentAccess } from "@/lib/authz";
import { LOCAL_VECTOR_DIMENSIONS } from "@/lib/constants";
import { getVisibleDocumentWhere } from "@/lib/document-visibility";
import { generateTextEmbedding } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";

function computeContentHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

/**
 * Deterministic hashed word + trigram projection vector used as a zero-dependency
 * local semantic representation when Gemini embeddings are unavailable.
 */
export function computeLexicalVector(
  text: string,
  dimensions: number = LOCAL_VECTOR_DIMENSIONS,
): number[] {
  const vec = new Array<number>(dimensions).fill(0);
  const normalized = text.toLowerCase().trim();
  if (!normalized) return vec;

  const tokens = normalized.split(/[\s,._\-/:;()[\]{}]+/).filter((t) => t.length >= 2);
  const features: string[] = [];

  for (const token of tokens) {
    features.push(`w:${token}`);
    if (token.length >= 4) {
      for (let i = 0; i <= token.length - 3; i++) {
        features.push(`g:${token.slice(i, i + 3)}`);
      }
    }
  }

  for (const feat of features) {
    let hash = 2166136261;
    for (let i = 0; i < feat.length; i++) {
      hash ^= feat.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const idx = Math.abs(hash) % dimensions;
    const sign = (hash & 1) === 0 ? 1 : -1;
    vec[idx] += sign * (feat.startsWith("w:") ? 2 : 0.6);
  }

  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  if (norm > 0) {
    for (let i = 0; i < vec.length; i++) {
      vec[i] = Number((vec[i] / norm).toFixed(6));
    }
  }
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function buildDocumentEmbeddingText(params: {
  name: string;
  folderName?: string | null;
  tags?: string[];
  summaryMarkdown?: string | null;
  extractedText?: string | null;
}): string {
  const parts = [
    `Document: ${params.name}`,
    params.folderName ? `Folder: ${params.folderName}` : "",
    params.tags && params.tags.length > 0 ? `Tags: ${params.tags.join(", ")}` : "",
    params.summaryMarkdown ? `Summary:\n${params.summaryMarkdown}` : "",
    params.extractedText ? `Text:\n${params.extractedText.slice(0, 6000)}` : "",
  ].filter(Boolean);

  return parts.join("\n\n");
}

export async function upsertDocumentEmbedding(params: {
  documentId: string;
  userId: string;
  name: string;
  folderName?: string | null;
  tags?: string[];
  summaryMarkdown?: string | null;
  extractedText?: string | null;
}): Promise<void> {
  const compositeText = buildDocumentEmbeddingText(params);
  if (!compositeText.trim()) return;

  const contentHash = computeContentHash(compositeText);
  const existing = await prisma.documentEmbedding.findUnique({
    where: { documentId: params.documentId },
    select: { contentHash: true },
  });

  if (existing && existing.contentHash === contentHash) {
    return;
  }

  const remote = await generateTextEmbedding(compositeText);
  const model = remote ? remote.model : "lexical-trigram-128";
  const vector = remote ? remote.vector : computeLexicalVector(compositeText);

  await prisma.documentEmbedding.upsert({
    where: { documentId: params.documentId },
    create: {
      documentId: params.documentId,
      userId: params.userId,
      model,
      dimensions: vector.length,
      vectorJson: vector,
      contentHash,
    },
    update: {
      model,
      dimensions: vector.length,
      vectorJson: vector,
      contentHash,
    },
  });
}

export interface HybridDocumentMatch {
  id: string;
  name: string;
  folderId: string;
  folderName: string;
  tags: string[];
  expiryDate: Date | null;
  summaryMarkdown: string | null;
  extractedText: string | null;
  isOwner: boolean;
  isShared: boolean;
  score: number;
  matchReason: string;
}

/**
 * Hybrid semantic + keyword search across documents owned by or shared with the user.
 * Enforces `checkDocumentAccess` before returning any document.
 */
export async function hybridSearchDocuments(params: {
  userId: string;
  query: string;
  limit?: number;
}): Promise<HybridDocumentMatch[]> {
  const limit = Math.min(Math.max(params.limit ?? 12, 1), 30);
  const queryLower = params.query.toLowerCase().trim();
  const queryWords = queryLower.split(/[\s,._\-/:]+/).filter((w) => w.length > 1);

  const visibleWhere = await getVisibleDocumentWhere(params.userId);
  const candidates = await prisma.document.findMany({
    where: visibleWhere,
    include: {
      folder: { select: { id: true, name: true } },
      tags: { include: { tag: { select: { name: true } } } },
      aiProcessing: {
        select: { summaryMarkdown: true, extractedText: true, status: true },
      },
      embedding: {
        select: { model: true, dimensions: true, vectorJson: true },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 250,
  });

  if (candidates.length === 0) return [];

  const hasRemoteEmbeddings = candidates.some(
    (c) => c.embedding && c.embedding.model !== "lexical-trigram-128",
  );
  const remoteQueryVec = hasRemoteEmbeddings ? await generateTextEmbedding(params.query) : null;
  const localQueryVec = computeLexicalVector(params.query);

  const scored: HybridDocumentMatch[] = [];

  for (const doc of candidates) {
    const access = await checkDocumentAccess(params.userId, doc.id);
    if (!access.hasAccess) continue;

    const folderName = doc.folder?.name || "Unfiled";
    const tags = doc.tags.map((t) => t.tag.name);
    const summary = doc.aiProcessing?.summaryMarkdown || null;
    const extracted = doc.aiProcessing?.extractedText || null;

    const docNameLower = doc.name.toLowerCase();
    const folderLower = folderName.toLowerCase();
    const summaryLower = (summary || "").toLowerCase();
    const extractedLower = (extracted || "").toLowerCase();
    const tagLower = tags.map((t) => t.toLowerCase());

    let keywordScore = 0;
    if (queryLower && docNameLower.includes(queryLower)) keywordScore += 0.45;
    if (queryLower && folderLower.includes(queryLower)) keywordScore += 0.25;
    if (queryLower && tagLower.some((t) => t.includes(queryLower))) keywordScore += 0.25;

    let wordHits = 0;
    for (const word of queryWords) {
      let hit = false;
      if (docNameLower.includes(word)) {
        keywordScore += 0.14;
        hit = true;
      }
      if (folderLower.includes(word)) {
        keywordScore += 0.08;
        hit = true;
      }
      if (tagLower.some((t) => t.includes(word))) {
        keywordScore += 0.1;
        hit = true;
      }
      if (summaryLower.includes(word)) {
        keywordScore += 0.06;
        hit = true;
      }
      if (extractedLower.includes(word)) {
        keywordScore += 0.04;
        hit = true;
      }
      if (hit) wordHits++;
    }

    let semanticScore = 0;
    if (
      remoteQueryVec &&
      doc.embedding &&
      doc.embedding.model === remoteQueryVec.model &&
      Array.isArray(doc.embedding.vectorJson)
    ) {
      semanticScore = Math.max(
        0,
        cosineSimilarity(remoteQueryVec.vector, doc.embedding.vectorJson as number[]),
      );
    } else {
      const docLexVec =
        doc.embedding &&
        doc.embedding.model === "lexical-trigram-128" &&
        Array.isArray(doc.embedding.vectorJson)
          ? (doc.embedding.vectorJson as number[])
          : computeLexicalVector(
              buildDocumentEmbeddingText({
                name: doc.name,
                folderName,
                tags,
                summaryMarkdown: summary,
                extractedText: extracted,
              }),
            );
      semanticScore = Math.max(0, cosineSimilarity(localQueryVec, docLexVec));
    }

    const totalScore = Number((semanticScore * 0.55 + Math.min(keywordScore, 1) * 0.45).toFixed(4));
    if (totalScore > 0.04 || queryWords.length === 0) {
      const reason =
        semanticScore > 0.25 && wordHits > 0
          ? "Semantic + keyword match"
          : semanticScore > 0.25
            ? "Semantic similarity match"
            : wordHits > 0
              ? "Keyword match"
              : "Recent vault document";

      scored.push({
        id: doc.id,
        name: doc.name,
        folderId: doc.folderId,
        folderName,
        tags,
        expiryDate: doc.expiryDate,
        summaryMarkdown: summary,
        extractedText: extracted,
        isOwner: access.isOwner,
        isShared: access.isShared,
        score: totalScore,
        matchReason: reason,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}
