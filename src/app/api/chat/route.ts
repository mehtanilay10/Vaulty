import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { detectPromptInjection, runVaultyAgent } from "@/lib/agent/runner";
import { readJsonRecord } from "@/lib/api-validation";
import { validateCSRFRequest } from "@/lib/csrf";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";

const ChatBodySchema = z
  .object({
    message: z.string().trim().min(1, "Message is required.").max(10000),
    sessionId: z
      .string()
      .regex(
        /^([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|c[a-z0-9]{24}|[a-zA-Z0-9_-]{10,64})$/i,
        "Invalid sessionId format.",
      )
      .nullable()
      .optional(),
    documentId: z.string().trim().min(1).max(128).nullable().optional(),
    folderId: z.string().trim().min(1).max(128).nullable().optional(),
    stream: z.boolean().optional().default(false),
  })
  .strict();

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
      ...RATE_LIMITS.agentChat,
    });
    if (rateLimited) return rateLimited;

    const rawBody = await readJsonRecord(req);
    if (!rawBody) {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    const parsed = ChatBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid chat request." },
        { status: 400 },
      );
    }

    const { message, sessionId, documentId, folderId, stream } = parsed.data;

    if (detectPromptInjection(message)) {
      return NextResponse.json({ error: "Invalid request detected." }, { status: 400 });
    }

    if (!stream) {
      const result = await runVaultyAgent({
        userId: user.id,
        message,
        sessionId: sessionId ?? undefined,
        documentId: documentId ?? undefined,
        folderId: folderId ?? undefined,
      });

      return NextResponse.json({
        response: result.response,
        sessionId: result.sessionId,
        referencedDocs: result.referencedDocs,
        runId: result.runId,
        steps: result.steps,
        actions: result.actions,
        plan: result.plan ?? null,
        metrics: result.metrics ?? null,
        status: result.status,
      });
    }

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        const sendEvent = (payload: unknown) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        };

        try {
          await runVaultyAgent({
            userId: user.id,
            message,
            sessionId: sessionId ?? undefined,
            documentId: documentId ?? undefined,
            folderId: folderId ?? undefined,
            onEvent: (event) => sendEvent(event),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Agent execution failed.";
          sendEvent({ type: "error", error: msg });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Chat request failed.";
    if (message === "Access denied to document." || message === "Access denied to folder.") {
      return NextResponse.json({ error: message }, { status: 403 });
    }
    if (message === "Document not found.") {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    console.error("POST /api/chat error:", error);
    return NextResponse.json({ error: "Chat request failed." }, { status: 500 });
  }
}
