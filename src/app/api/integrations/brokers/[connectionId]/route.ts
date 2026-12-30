import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { validateCSRFRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";

export async function DELETE(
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

    await prisma.brokerConnection.delete({ where: { id: existing.id } });

    await createAuditLog({
      userId: user.id,
      action: "BROKER_DISCONNECT",
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
      metadata: { provider: existing.provider, connectionId: existing.id, permanent: true },
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/integrations/brokers/[connectionId] error:", error);
    return NextResponse.json({ error: "Failed to delete broker connection." }, { status: 500 });
  }
}
