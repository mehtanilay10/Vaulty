import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

    const { id } = await params;
    const existing = await prisma.mcpToken.findFirst({
      where: { id, userId: user.id },
      select: { id: true, name: true, revokedAt: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "MCP token not found." }, { status: 404 });
    }

    if (!existing.revokedAt) {
      await prisma.mcpToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });

      await createAuditLog({
        userId: user.id,
        action: "MCP_TOKEN_REVOKE",
        ipAddress: extractIpAddress(req),
        userAgent: extractUserAgent(req),
        metadata: { tokenId: existing.id, name: existing.name },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/agent/mcp-tokens/[id] error:", error);
    return NextResponse.json({ error: "Failed to revoke MCP token." }, { status: 500 });
  }
}
