import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { executeAgentMission } from "@/lib/agent/missions";
import { readJsonRecord } from "@/lib/api-validation";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";

const TriggerMissionSchema = z
  .object({
    missionId: z.enum([
      "life_admin_audit",
      "cashflow_guardian",
      "renewal_orchestrator",
      "subscription_detective",
      "identity_travel_compliance",
      "tax_readiness_pack",
      "family_emergency_readiness",
      "investment_portfolio_pulse",
    ]),
    sessionId: z.string().trim().min(1).max(128).nullable().optional(),
  })
  .strict();

const TogglePreferenceSchema = z
  .object({
    autoApproveLowRisk: z.boolean(),
  })
  .strict();

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [userRecord, runs, pendingActions] = await Promise.all([
      prisma.user.findUnique({
        where: { id: user.id },
        select: { agentAutoApproveLowRisk: true },
      }),
      prisma.agentRun.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          actions: {
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.agentAction.findMany({
        where: { userId: user.id, status: "PENDING_APPROVAL" },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
    ]);

    return NextResponse.json({
      autoApproveLowRisk: userRecord?.agentAutoApproveLowRisk ?? false,
      pendingActions: pendingActions.map((a) => ({
        id: a.id,
        runId: a.runId,
        toolName: a.toolName,
        title: a.title,
        description: a.description,
        args: a.argsJson,
        risk: a.risk,
        status: a.status,
      })),
      runs: runs.map((r) => ({
        id: r.id,
        missionType: r.missionType,
        goal: r.goal,
        status: r.status,
        finalResponse: r.finalResponse,
        steps: Array.isArray(r.stepsJson) ? r.stepsJson : [],
        plan: r.planJson ?? null,
        metrics: r.metricsJson ?? null,
        durationMs: r.durationMs,
        createdAt: r.createdAt.toISOString(),
        actions: r.actions.map((a) => ({
          id: a.id,
          runId: a.runId,
          toolName: a.toolName,
          title: a.title,
          description: a.description,
          args: a.argsJson,
          risk: a.risk,
          status: a.status,
          result: a.resultJson,
          errorMessage: a.errorMessage,
          executedAt: a.executedAt?.toISOString() || null,
        })),
      })),
    });
  } catch (error) {
    console.error("GET /api/agent/missions error:", error);
    return NextResponse.json({ error: "Failed to load agent missions." }, { status: 500 });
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
      ...RATE_LIMITS.agentMissions,
    });
    if (rateLimited) return rateLimited;

    const rawBody = await readJsonRecord(req);
    if (!rawBody) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const parsed = TriggerMissionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid mission payload." }, { status: 400 });
    }

    const result = await executeAgentMission({
      userId: user.id,
      missionId: parsed.data.missionId,
      sessionId: parsed.data.sessionId ?? undefined,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/agent/missions error:", error);
    return NextResponse.json({ error: "Failed to execute agent mission." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const rawBody = await readJsonRecord(req);
    if (!rawBody) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const parsed = TogglePreferenceSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid preference payload." }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { agentAutoApproveLowRisk: parsed.data.autoApproveLowRisk },
      select: { agentAutoApproveLowRisk: true },
    });

    return NextResponse.json({ autoApproveLowRisk: updated.agentAutoApproveLowRisk });
  } catch (error) {
    console.error("PATCH /api/agent/missions error:", error);
    return NextResponse.json({ error: "Failed to update agent preferences." }, { status: 500 });
  }
}
