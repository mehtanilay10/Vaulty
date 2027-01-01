import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";
import { isValidTimezone } from "@/lib/timezone";

const CreateRuleSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    instruction: z.string().trim().min(5).max(2000),
    trigger: z.enum(["EMAIL_RECEIVED", "DOCUMENT_UPLOADED", "SCHEDULED"]).default("EMAIL_RECEIVED"),
    filterKeyword: z.string().trim().max(160).optional().nullable(),
    scheduleTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "scheduleTime must be HH:mm (24h).")
      .optional()
      .nullable(),
    scheduleTimezone: z.string().trim().max(64).optional().nullable(),
    scheduleDaysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional().default([]),
    isActive: z.boolean().default(true),
  })
  .strict();

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rules = await prisma.agentRule.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ rules });
  } catch (error) {
    console.error("GET /api/agent/rules error:", error);
    return NextResponse.json({ error: "Failed to load rules." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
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

    const parsed = CreateRuleSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid rule payload." }, { status: 400 });
    }

    const { scheduleTimezone, scheduleTime } = parsed.data;
    if (scheduleTimezone && !isValidTimezone(scheduleTimezone)) {
      return NextResponse.json({ error: "Invalid scheduleTimezone." }, { status: 400 });
    }
    if (scheduleTime && !scheduleTimezone) {
      return NextResponse.json(
        { error: "scheduleTimezone is required when scheduleTime is set." },
        { status: 400 },
      );
    }

    const rule = await prisma.agentRule.create({
      data: {
        userId: user.id,
        name: parsed.data.name,
        instruction: parsed.data.instruction,
        trigger: parsed.data.trigger,
        filterKeyword: parsed.data.filterKeyword?.trim() || null,
        scheduleTime: parsed.data.trigger === "SCHEDULED" ? scheduleTime || null : null,
        scheduleTimezone: parsed.data.trigger === "SCHEDULED" ? scheduleTimezone || null : null,
        scheduleDaysOfWeek:
          parsed.data.trigger === "SCHEDULED"
            ? [...new Set(parsed.data.scheduleDaysOfWeek)].sort()
            : [],
        isActive: parsed.data.isActive,
      },
    });

    await createAuditLog({
      userId: user.id,
      action: "AGENT_RULE_CREATED",
      metadata: { ruleId: rule.id, trigger: rule.trigger },
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
    });

    return NextResponse.json({ rule }, { status: 201 });
  } catch (error) {
    console.error("POST /api/agent/rules error:", error);
    return NextResponse.json({ error: "Failed to create rule." }, { status: 500 });
  }
}
