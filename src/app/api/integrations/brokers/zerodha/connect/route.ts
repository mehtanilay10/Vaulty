import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { decryptBrokerSecret } from "@/lib/broker/crypto";
import { createZerodhaConnectUrl } from "@/lib/broker/zerodha";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const connectionId = req.nextUrl.searchParams.get("connectionId");
    if (!connectionId) {
      return NextResponse.json({ error: "connectionId is required." }, { status: 400 });
    }

    const connection = await prisma.brokerConnection.findFirst({
      where: { id: connectionId, ownerId: user.id, provider: "ZERODHA" },
    });

    if (!connection || !connection.apiKeyEncrypted) {
      return NextResponse.json(
        { error: "Zerodha API credentials not found for this connection." },
        { status: 404 },
      );
    }

    const apiKey = decryptBrokerSecret(connection.apiKeyEncrypted);
    const loginUrl = createZerodhaConnectUrl(user.id, connection.id, apiKey);
    return NextResponse.redirect(loginUrl);
  } catch (error) {
    console.error("GET /api/integrations/brokers/zerodha/connect error:", error);
    const fallback = new URL("/my-vault/wealth/brokers", req.url);
    fallback.searchParams.set("broker_error", "zerodha_connect_failed");
    return NextResponse.redirect(fallback);
  }
}
