import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";

const UpdateRuleSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    instruction: z.string().trim().min(5).max(2000).optional(),
    trigger: z.enum(["EMAIL_RECEIVED", "DOCUMENT_UPLOADED", "SCHEDULED"]).optional(),
    filterKeyword: z.string().trim().max(160).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .strict();

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.agentRules,
    });
    if (rateLimited) return rateLimited;

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.agentRule.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json({ error: "Rule not found." }, { status: 404 });
    }

    const parsed = UpdateRuleSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid rule update payload." }, { status: 400 });
    }

    const rule = await prisma.agentRule.update({
      where: { id },
      data: {
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.instruction !== undefined ? { instruction: parsed.data.instruction } : {}),
        ...(parsed.data.trigger !== undefined ? { trigger: parsed.data.trigger } : {}),
        ...(parsed.data.filterKeyword !== undefined
          ? { filterKeyword: parsed.data.filterKeyword?.trim() || null }
          : {}),
        ...(parsed.data.isActive !== undefined ? { isActive: parsed.data.isActive } : {}),
      },
    });

    return NextResponse.json({ rule });
  } catch (error) {
    console.error("PATCH /api/agent/rules/[id] error:", error);
    return NextResponse.json({ error: "Failed to update rule." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.agentRules,
    });
    if (rateLimited) return rateLimited;

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.agentRule.findUnique({
      where: { id },
      select: { id: true, userId: true },
    });
    if (!existing || existing.userId !== user.id) {
      return NextResponse.json({ error: "Rule not found." }, { status: 404 });
    }

    await prisma.agentRule.delete({ where: { id } });

    await createAuditLog({
      userId: user.id,
      action: "AGENT_RULE_DELETED",
      metadata: { ruleId: id },
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/agent/rules/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete rule." }, { status: 500 });
  }
}
