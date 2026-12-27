import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/auth";
import { prisma } from "@/lib/prisma";
import { readJsonRecord } from "@/lib/api-validation";
import { validateCSRFRequest } from "@/lib/csrf";
import { userRateLimitResponse } from "@/lib/security-rate-limit";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { MCP_SCOPE_VALUES } from "@/lib/mcp/scopes";
import { normalizeMcpScopes, generateMcpToken } from "@/lib/mcp/tokens";

const CreateTokenSchema = z
  .object({
    name: z.string().trim().min(1, "Token name is required.").max(80),
    scopes: z.array(z.enum(MCP_SCOPE_VALUES)).min(1, "Select at least one scope.").max(12),
    expiresInDays: z
      .union([z.literal(7), z.literal(30), z.literal(90), z.literal(365), z.null()])
      .optional()
      .default(90),
  })
  .strict();

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const tokens = await prisma.mcpToken.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        name: true,
        tokenPrefix: true,
        scopes: true,
        expiresAt: true,
        lastUsedAt: true,
        lastUsedIp: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      tokens: tokens.map((t) => ({
        ...t,
        expiresAt: t.expiresAt?.toISOString() || null,
        lastUsedAt: t.lastUsedAt?.toISOString() || null,
        revokedAt: t.revokedAt?.toISOString() || null,
        createdAt: t.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("GET /api/agent/mcp-tokens error:", error);
    return NextResponse.json({ error: "Failed to load MCP tokens." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.mcpTokenManage,
    });
    if (rateLimited) return rateLimited;

    const rawBody = await readJsonRecord(req);
    if (!rawBody) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const parsed = CreateTokenSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid MCP token request." },
        { status: 400 },
      );
    }

    const activeCount = await prisma.mcpToken.count({
      where: { userId: user.id, revokedAt: null },
    });
    if (activeCount >= 20) {
      return NextResponse.json(
        { error: "Maximum of 20 active MCP tokens reached. Revoke an unused token first." },
        { status: 400 },
      );
    }

    const scopes = normalizeMcpScopes(parsed.data.scopes);
    const { plaintextToken, tokenPrefix, tokenHash } = generateMcpToken();
    const expiresAt =
      parsed.data.expiresInDays !== null
        ? new Date(Date.now() + parsed.data.expiresInDays * 86_400_000)
        : null;

    const created = await prisma.mcpToken.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        tokenPrefix,
        tokenHash,
        scopes,
        expiresAt,
      },
      select: {
        id: true,
        name: true,
        tokenPrefix: true,
        scopes: true,
        expiresAt: true,
        lastUsedAt: true,
        lastUsedIp: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    await createAuditLog({
      userId: user.id,
      action: "MCP_TOKEN_CREATE",
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
      metadata: {
        tokenId: created.id,
        name: created.name,
        scopes,
        expiresAt: expiresAt?.toISOString() || null,
      },
    });

    return NextResponse.json(
      {
        token: plaintextToken,
        record: {
          ...created,
          expiresAt: created.expiresAt?.toISOString() || null,
          lastUsedAt: null,
          revokedAt: null,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("POST /api/agent/mcp-tokens error:", error);
    return NextResponse.json({ error: "Failed to create MCP token." }, { status: 500 });
  }
}
