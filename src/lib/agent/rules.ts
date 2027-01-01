import type { AgentRuleTrigger } from "@prisma/client";

import { getGeminiApiKeys } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";

import { runVaultyAgent } from "./runner";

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

  const hasGemini = getGeminiApiKeys().length > 0;
  let executed = 0;

  for (const rule of matching) {
    await prisma.agentRule.update({
      where: { id: rule.id },
      data: {
        lastTriggeredAt: new Date(),
        triggerCount: { increment: 1 },
      },
    });

    if (!hasGemini) continue;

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
      executed += 1;
    } catch (error) {
      console.warn(`[agent-rules] Failed executing rule ${rule.id}:`, error);
    }
  }

  return { matched: matching.length, executed };
}
