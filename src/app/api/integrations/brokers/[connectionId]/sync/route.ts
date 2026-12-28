import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { sanitizeBrokerConnection } from "@/lib/broker/crypto";
import { syncBrokerConnection } from "@/lib/broker/sync-engine";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { userRateLimitResponse } from "@/lib/security-rate-limit";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ connectionId: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rateLimited = await userRateLimitResponse({
      userId: user.id,
      ...RATE_LIMITS.brokerSync,
    });
    if (rateLimited) return rateLimited;

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { connectionId } = await params;
    const existing = await prisma.brokerConnection.findFirst({
      where: { id: connectionId, ownerId: user.id },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Broker connection not found." }, { status: 404 });
    }

    const result = await syncBrokerConnection(existing.id);
    const updated = await prisma.brokerConnection.findUnique({
      where: { id: existing.id },
      include: {
        stockAccount: {
          select: { id: true, name: true, currentBalance: true, currency: true },
        },
        mfAccount: {
          select: { id: true, name: true, currentBalance: true, currency: true },
        },
      },
    });

    return NextResponse.json({
      result,
      connection: updated ? sanitizeBrokerConnection(updated) : null,
    });
  } catch (error) {
    console.error("POST /api/integrations/brokers/[connectionId]/sync error:", error);
    return NextResponse.json({ error: "Failed to sync broker connection." }, { status: 500 });
  }
}
