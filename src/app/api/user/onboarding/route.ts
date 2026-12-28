import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/auth";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({ completed: z.boolean() }).strict();

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const record = await prisma.user.findUnique({
    where: { id: user.id },
    select: { onboardingCompletedAt: true },
  });

  return NextResponse.json({
    completed: Boolean(record?.onboardingCompletedAt),
    completedAt: record?.onboardingCompletedAt?.toISOString() ?? null,
  });
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!validateCSRFRequest(req)) {
    return NextResponse.json({ error: "Invalid CSRF token" }, { status: 403 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const record = await prisma.user.update({
    where: { id: user.id },
    data: {
      onboardingCompletedAt: parsed.data.completed ? new Date() : null,
    },
    select: { onboardingCompletedAt: true },
  });

  return NextResponse.json({
    success: true,
    completed: Boolean(record.onboardingCompletedAt),
    completedAt: record.onboardingCompletedAt?.toISOString() ?? null,
  });
}
