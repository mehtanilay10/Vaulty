import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { executeAgentActionRecord, rejectAgentActionRecord } from "@/lib/agent/tools";
import { readJsonRecord } from "@/lib/api-validation";
import { validateCSRFRequest } from "@/lib/csrf";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";

const ActionDecisionSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
  })
  .strict();

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
      ...RATE_LIMITS.agentActions,
    });
    if (rateLimited) return rateLimited;

    const rawBody = await readJsonRecord(req);
    if (!rawBody) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const parsed = ActionDecisionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action decision." }, { status: 400 });
    }

    const { id } = await params;
    if (!id || id.length > 128) {
      return NextResponse.json({ error: "Invalid action ID." }, { status: 400 });
    }

    const action =
      parsed.data.decision === "approve"
        ? await executeAgentActionRecord(id, user.id)
        : await rejectAgentActionRecord(id, user.id);

    return NextResponse.json({ action });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to process action.";
    if (message === "Action not found.") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (message.startsWith("Action is already")) {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    console.error("POST /api/agent/actions/[id] error:", error);
    return NextResponse.json({ error: "Failed to process action." }, { status: 500 });
  }
}
