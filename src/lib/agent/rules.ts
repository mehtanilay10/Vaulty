import type { AgentRule, AgentRuleTrigger } from "@prisma/client";

import { getGeminiApiKeys } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";
import { getZonedParts, zonedDateTimeToUtc } from "@/lib/timezone";

import { runVaultyAgent } from "./runner";

async function fireAgentRule(params: {
  userId: string;
  rule: AgentRule;
  trigger: AgentRuleTrigger;
  contextSummary: string;
}): Promise<boolean> {
  const { userId, rule, trigger, contextSummary } = params;

  await prisma.agentRule.update({
    where: { id: rule.id },
    data: {
      lastTriggeredAt: new Date(),
      triggerCount: { increment: 1 },
    },
  });

  if (getGeminiApiKeys().length === 0) return false;

  try {
    await runVaultyAgent({
      userId,
      missionType: `RULE:${rule.id}`,
      message: [
        `Automated Life-Ops Rule "${rule.name}" triggered (${trigger}).`,
        `Event context: ${contextSummary}`,
        `User instruction: ${rule.instruction}`,
        "Use tools to inspect relevant records and propose concrete Confirm-to-Execute actions if needed.",
      ].join("\n\n"),
    });
    return true;
  } catch (error) {
    console.warn(`[agent-rules] Failed executing rule ${rule.id}:`, error);
    return false;
  }
}

export async function evaluateAgentRulesForEvent(params: {
  userId: string;
  trigger: AgentRuleTrigger;
  eventText: string;
  contextSummary: string;
}): Promise<{ matched: number; executed: number }> {
  const { userId, trigger, eventText, contextSummary } = params;

  const rules = await prisma.agentRule.findMany({
    where: { userId, isActive: true, trigger },
    orderBy: { createdAt: "asc" },
    take: 20,
  });

  if (rules.length === 0) {
    return { matched: 0, executed: 0 };
  }

  const normalizedText = eventText.toLowerCase();
  const matching = rules
    .filter((rule) => {
      const kw = rule.filterKeyword?.trim().toLowerCase();
      return !kw || normalizedText.includes(kw);
    })
    .slice(0, 3);

  if (matching.length === 0) {
    return { matched: 0, executed: 0 };
  }

  let executed = 0;
  for (const rule of matching) {
    const fired = await fireAgentRule({ userId, rule, trigger, contextSummary });
    if (fired) executed += 1;
  }

  return { matched: matching.length, executed };
}

/**
 * Most recent instant at which this rule was scheduled to run, at or before `now`.
 * Returns null when the rule has no schedule or no allowed weekday matches.
 */
function latestScheduledInstant(rule: AgentRule, now: Date): Date | null {
  if (!rule.scheduleTime) return null;
  const [hour, minute] = rule.scheduleTime.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  const timeZone = rule.scheduleTimezone || "UTC";
  const allowedDays = rule.scheduleDaysOfWeek ?? [];

  const today = getZonedParts(now, timeZone);
  for (let back = 0; back < 8; back++) {
    const dayUtc = new Date(Date.UTC(today.year, today.month - 1, today.day - back));
    const dow = dayUtc.getUTCDay();
    if (allowedDays.length > 0 && !allowedDays.includes(dow)) continue;
    const instant = zonedDateTimeToUtc(
      dayUtc.getUTCFullYear(),
      dayUtc.getUTCMonth() + 1,
      dayUtc.getUTCDate(),
      hour,
      minute,
      timeZone,
    );
    if (instant <= now) return instant;
  }
  return null;
}

/**
 * Evaluates SCHEDULED rules honoring per-rule scheduleTime/scheduleTimezone/
 * scheduleDaysOfWeek. Rules without a scheduleTime keep the legacy daily cadence.
 */
export async function evaluateScheduledAgentRules(
  userId: string,
  now: Date = new Date(),
): Promise<{ due: number; executed: number }> {
  const rules = await prisma.agentRule.findMany({
    where: { userId, isActive: true, trigger: "SCHEDULED" },
    orderBy: { createdAt: "asc" },
    take: 20,
  });

  if (rules.length === 0) return { due: 0, executed: 0 };

  let due = 0;
  let executed = 0;
  for (const rule of rules) {
    let contextSummary = `Scheduled daily Life-Ops check`;
    if (rule.scheduleTime) {
      const instant = latestScheduledInstant(rule, now);
      const alreadyRan =
        rule.lastTriggeredAt !== null && instant !== null && rule.lastTriggeredAt >= instant;
      if (!instant || alreadyRan) continue;
      const tz = rule.scheduleTimezone || "UTC";
      contextSummary = `Scheduled Life-Ops check for rule "${rule.name}" at ${rule.scheduleTime} ${tz} (due since ${instant.toISOString()})`;
    }

    due += 1;
    const fired = await fireAgentRule({
      userId,
      rule,
      trigger: "SCHEDULED",
      contextSummary,
    });
    if (fired) executed += 1;
  }

  return { due, executed };
}
