import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { executeAgentMission } from "@/lib/agent/missions";

function isAuthorized(req: NextRequest) {
  const expected = process.env.CRON_SECRET;
  const header = req.headers.get("authorization") || "";
  if (!expected || expected.length < 32 || !header.startsWith("Bearer ")) return false;
  const actual = Buffer.from(header.slice(7));
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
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
        missionId: "life_admin_audit",
      });
      briefingsGenerated++;
      actionsStaged += result.actions.length;

      if (result.actions.length > 0) {
        const idempotencyKey = `agent-briefing:${u.id}:${todayKey}`;
        await prisma.notification
          .create({
            data: {
              userId: u.id,
              type: "SYSTEM",
              title: "Vaulty Agent prepared your Life-Admin briefing",
              message: `${result.actions.length} recommended action(s) are ready for your review.`,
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
