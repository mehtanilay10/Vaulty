import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { decryptBrokerSecret, encryptBrokerSecret } from "@/lib/broker/crypto";
import { syncBrokerConnection } from "@/lib/broker/sync-engine";
import { exchangeUpstoxCode } from "@/lib/broker/upstox";
import { verifyOAuthStatePayload } from "@/lib/oauth-state";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const redirectUrl = new URL("/my-vault/wealth/brokers", req.url);
  const errorParam = req.nextUrl.searchParams.get("error");
  if (errorParam) {
    redirectUrl.searchParams.set("broker_error", "upstox_access_denied");
    return NextResponse.redirect(redirectUrl);
  }

  const code = req.nextUrl.searchParams.get("code");
  const stateParam = req.nextUrl.searchParams.get("state");
  const verified = verifyOAuthStatePayload(stateParam);
  const currentUser = await getCurrentUser();
  const connectionId = verified?.extra?.connectionId;
  const stateProvider = verified?.extra?.provider;

  if (
    !verified ||
    !currentUser ||
    currentUser.id !== verified.userId ||
    !code ||
    !connectionId ||
    stateProvider !== "UPSTOX"
  ) {
    redirectUrl.searchParams.set("broker_error", "upstox_invalid_callback");
    return NextResponse.redirect(redirectUrl);
  }

  try {
    const connection = await prisma.brokerConnection.findFirst({
      where: {
        id: connectionId,
        ownerId: verified.userId,
        provider: "UPSTOX",
      },
    });

    if (!connection || !connection.apiKeyEncrypted || !connection.apiSecretEncrypted) {
      redirectUrl.searchParams.set("broker_error", "upstox_missing_credentials");
      return NextResponse.redirect(redirectUrl);
    }

    const clientId = decryptBrokerSecret(connection.apiKeyEncrypted);
    const clientSecret = decryptBrokerSecret(connection.apiSecretEncrypted);
    const session = await exchangeUpstoxCode(clientId, clientSecret, code);

    await prisma.brokerConnection.update({
      where: { id: connection.id },
      data: {
        accessTokenEncrypted: encryptBrokerSecret(session.accessToken),
        tokenExpiresAt: session.expiresAt,
        brokerUserId: session.brokerUserId,
        brokerUserName: session.brokerUserName,
        status: "CONNECTED",
        lastSyncError: null,
      },
    });

    await createAuditLog({
      userId: verified.userId,
      action: "BROKER_CONNECT",
      ipAddress: extractIpAddress(req),
      userAgent: extractUserAgent(req),
      metadata: { provider: "UPSTOX", connectionId: connection.id, authMode: "OAUTH_DAILY" },
    });

    await syncBrokerConnection(connection.id);
    redirectUrl.searchParams.set("upstox_connected", "true");
  } catch (error) {
    console.error("GET /api/integrations/brokers/upstox/callback error:", error);
    redirectUrl.searchParams.set("broker_error", "upstox_connection_failed");
  }

  return NextResponse.redirect(redirectUrl);
}
