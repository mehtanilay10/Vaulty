import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await params;
    const session = await prisma.chatSession.findFirst({
      where: { id: sessionId, userId: user.id },
    });

    if (!session) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const messages = await prisma.chatMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        role: true,
        content: true,
        referencedDocs: true,
        agentRunId: true,
        createdAt: true,
      },
    });

    const runIds = messages
      .map((m) => m.agentRunId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);

    const runs =
      runIds.length > 0
        ? await prisma.agentRun.findMany({
            where: { id: { in: runIds }, userId: user.id },
            include: {
              actions: {
                orderBy: { createdAt: "asc" },
              },
            },
          })
        : [];

    const runById = new Map(runs.map((r) => [r.id, r]));

    const parsedMessages = messages.map((m) => {
      let referencedDocs = [];
      if (m.referencedDocs) {
        try {
          referencedDocs = JSON.parse(m.referencedDocs);
        } catch (parseError) {
          console.warn(
            `[chat/messages] Malformed referencedDocs JSON in message ${m.id}:`,
            parseError,
          );
          referencedDocs = [];
        }
      }

      const run = m.agentRunId ? runById.get(m.agentRunId) : undefined;
      return {
        id: m.id,
        role: m.role,
        content: m.content,
        referencedDocs,
        createdAt: m.createdAt,
        runId: m.agentRunId,
        steps: Array.isArray(run?.stepsJson) ? run.stepsJson : [],
        plan: run?.planJson ?? null,
        metrics: run?.metricsJson ?? null,
        actions: run
          ? run.actions.map((a) => ({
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
            }))
          : [],
      };
    });

    return NextResponse.json({ messages: parsedMessages });
  } catch (error) {
    console.error("GET /api/chat/[sessionId]/messages error:", error);
    return NextResponse.json({ error: "Failed to fetch messages." }, { status: 500 });
  }
}
