import { timingSafeEqual } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";

import { executeAgentMission } from "@/lib/agent/missions";
import { evaluateAgentRulesForEvent } from "@/lib/agent/rules";
import { AGENT_MISSIONS, type AgentMissionId } from "@/lib/agent/types";
import { prisma } from "@/lib/prisma";

function isAuthorized(req: NextRequest) {
  const expected = process.env.CRON_SECRET;
  const header = req.headers.get("authorization") || "";
  if (!expected || expected.length < 32 || !header.startsWith("Bearer ")) return false;
  const actual = Buffer.from(header.slice(7));
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}

const MISSION_IDS = AGENT_MISSIONS.map((m) => m.id as AgentMissionId);

function dayOfYear(date: Date): number {
  const start = new Date(Date.UTC(date.getUTCFullYear(), 0, 0));
  return Math.floor((date.getTime() - start.getTime()) / 86_400_000);
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const todayKey = new Date().toISOString().slice(0, 10);
    const missionId = MISSION_IDS[dayOfYear(new Date()) % MISSION_IDS.length];
    const mission = AGENT_MISSIONS.find((m) => m.id === missionId);

    const activeUsers = await prisma.user.findMany({
      where: {
        onboardingCompletedAt: { not: null },
      },
      select: { id: true },
      take: 50,
    });

    let briefingsGenerated = 0;
    let actionsStaged = 0;

    for (const u of activeUsers) {
      const result = await executeAgentMission({
        userId: u.id,
        missionId,
      });
      await evaluateAgentRulesForEvent({
        userId: u.id,
        trigger: "SCHEDULED",
        eventText: `daily schedule ${todayKey}`,
        contextSummary: `Scheduled daily Life-Ops check on ${todayKey}`,
      }).catch(() => {});
      briefingsGenerated++;
      actionsStaged += result.actions.length;

      const metrics = result.metrics;
      const detailParts: string[] = [];
      if (metrics) {
        detailParts.push(`${metrics.toolsUsed} tool call(s)`);
        if (metrics.writeActionsProposed > 0) {
          detailParts.push(
            `${metrics.writeActionsProposed} action(s) proposed (${metrics.writeActionsExecuted} executed)`,
          );
        }
        if (metrics.documentsReferenced > 0) {
          detailParts.push(`${metrics.documentsReferenced} document(s) referenced`);
        }
      }

      const hasFindings =
        result.actions.length > 0 ||
        (metrics ? metrics.documentsReferenced > 0 || metrics.readSteps > 1 : false);

      if (hasFindings) {
        const idempotencyKey = `agent-briefing:${u.id}:${todayKey}:${missionId}`;
        await prisma.notification
          .create({
            data: {
              userId: u.id,
              type: "SYSTEM",
              title: `Vaulty Agent: ${mission?.title || missionId}`,
              message:
                result.actions.length > 0
                  ? `${result.actions.length} recommended action(s) are ready for your review.${detailParts.length > 0 ? ` (${detailParts.join(", ")})` : ""}`
                  : `Your proactive ${mission?.shortTitle || "agent"} scan completed.${detailParts.length > 0 ? ` Found ${detailParts.join(", ")}.` : ""}`,
              actionUrl: "/ai-assistant/agent",
              idempotencyKey,
            },
          })
          .catch(() => {
            // Idempotency duplicate for today — safe to ignore
          });
      }
    }

    return NextResponse.json(
      {
        message: "Agent briefings processed.",
        missionId,
        usersProcessed: briefingsGenerated,
        actionsStaged,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[cron] Agent briefing failed:", error);
    return NextResponse.json(
      { error: "Failed to process agent briefings." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
