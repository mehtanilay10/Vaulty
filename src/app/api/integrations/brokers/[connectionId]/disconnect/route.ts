import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { sanitizeBrokerConnection } from "@/lib/broker/crypto";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ connectionId: string }> },
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!validateCSRFRequest(req)) {
      return NextResponse.json({ error: "Invalid CSRF token." }, { status: 403 });
    }

    const { connectionId } = await params;
    const existing = await prisma.brokerConnection.findFirst({
      where: { id: connectionId, ownerId: user.id },
      select: { id: true, provider: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Broker connection not found." }, { status: 404 });
    }

    const updated = await prisma.brokerConnection.update({
      where: { id: existing.id },
      data: {
        status: "DISCONNECTED",
        accessTokenEncrypted: null,
        tokenExpiresAt: null,
        lastSyncError: null,
      },
      include: {
        stockAccount: {
          select: { id: true, name: true, currentBalance: true, currency: true },
        },
        mfAccount: {
          select: { id: true, name: true, currentBalance: true, currency: true },
        },
      },
    });

    await createAuditLog({
      userId: user.id,
      action: "BROKER_DISCONNECT",
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
      metadata: { provider: existing.provider, connectionId: existing.id },
    });

    return NextResponse.json({ connection: sanitizeBrokerConnection(updated) });
  } catch (error) {
    console.error("POST /api/integrations/brokers/[connectionId]/disconnect error:", error);
    return NextResponse.json({ error: "Failed to disconnect broker." }, { status: 500 });
  }
}
