import { createHash, randomBytes } from "node:crypto";

import { MCP_SCOPE_VALUES, MCP_TOKEN_PREFIX } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

import type { McpScope } from "./scopes";

const VALID_SCOPE_SET = new Set<string>(MCP_SCOPE_VALUES);

export function hashMcpToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function generateMcpToken(): {
  plaintextToken: string;
  tokenPrefix: string;
  tokenHash: string;
} {
  const secret = randomBytes(32).toString("base64url");
  const plaintextToken = `${MCP_TOKEN_PREFIX}${secret}`;
  return {
    plaintextToken,
    tokenPrefix: plaintextToken.slice(0, 14),
    tokenHash: hashMcpToken(plaintextToken),
  };
}

export function normalizeMcpScopes(scopes: string[]): McpScope[] {
  return Array.from(new Set(scopes.filter((s): s is McpScope => VALID_SCOPE_SET.has(s))));
}

export interface AuthenticatedMcpToken {
  tokenId: string;
  userId: string;
  tokenName: string;
  scopes: McpScope[];
}

export async function authenticateMcpBearerToken(
  authorizationHeader: string | null,
  clientIp?: string | null,
): Promise<AuthenticatedMcpToken | null> {
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    return null;
  }

  const rawToken = authorizationHeader.slice(7).trim();
  if (!rawToken.startsWith(MCP_TOKEN_PREFIX) || rawToken.length < 24 || rawToken.length > 200) {
    return null;
  }

  const tokenHash = hashMcpToken(rawToken);
  const record = await prisma.mcpToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      name: true,
      scopes: true,
      expiresAt: true,
      revokedAt: true,
    },
  });

  if (!record || record.revokedAt) {
    return null;
  }

  if (record.expiresAt && record.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  // Non-blocking usage audit update
  const safeIp = clientIp ? clientIp.slice(0, 45) : null;
  await prisma.mcpToken
    .update({
      where: { id: record.id },
      data: {
        lastUsedAt: new Date(),
        ...(safeIp ? { lastUsedIp: safeIp } : {}),
      },
    })
    .catch(() => {});

  return {
    tokenId: record.id,
    userId: record.userId,
    tokenName: record.name,
    scopes: normalizeMcpScopes(record.scopes),
  };
}
