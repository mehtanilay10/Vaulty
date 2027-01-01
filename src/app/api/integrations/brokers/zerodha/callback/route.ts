import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser } from "@/auth";
import { createAuditLog, extractIpAddress, extractUserAgent } from "@/lib/audit-log";
import { decryptBrokerSecret, encryptBrokerSecret } from "@/lib/broker/crypto";
import { syncBrokerConnection } from "@/lib/broker/sync-engine";
import { exchangeZerodhaRequestToken } from "@/lib/broker/zerodha";
import { verifyOAuthStatePayload } from "@/lib/oauth-state";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const redirectUrl = new URL("/my-vault/wealth/brokers", req.url);
  const statusParam = req.nextUrl.searchParams.get("status");
  const requestToken = req.nextUrl.searchParams.get("request_token");
  const stateParam = req.nextUrl.searchParams.get("state");

  if (statusParam && statusParam !== "success") {
    redirectUrl.searchParams.set("broker_error", "zerodha_access_denied");
    return NextResponse.redirect(redirectUrl);
  }

  const verified = verifyOAuthStatePayload(stateParam);
  const currentUser = await getCurrentUser();
  const connectionId = verified?.extra?.connectionId;
  const stateProvider = verified?.extra?.provider;

  if (
    !verified ||
    !currentUser ||
    currentUser.id !== verified.userId ||
    !requestToken ||
    !connectionId ||
    stateProvider !== "ZERODHA"
  ) {
    redirectUrl.searchParams.set("broker_error", "zerodha_invalid_callback");
    return NextResponse.redirect(redirectUrl);
  }

  try {
    const connection = await prisma.brokerConnection.findFirst({
      where: {
        id: connectionId,
        ownerId: verified.userId,
        provider: "ZERODHA",
      },
    });

    if (!connection || !connection.apiKeyEncrypted || !connection.apiSecretEncrypted) {
      redirectUrl.searchParams.set("broker_error", "zerodha_missing_credentials");
      return NextResponse.redirect(redirectUrl);
    }

    const apiKey = decryptBrokerSecret(connection.apiKeyEncrypted);
    const apiSecret = decryptBrokerSecret(connection.apiSecretEncrypted);
    const session = await exchangeZerodhaRequestToken(apiKey, apiSecret, requestToken);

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
      metadata: { provider: "ZERODHA", connectionId: connection.id, authMode: "OAUTH_DAILY" },
    });

    await syncBrokerConnection(connection.id);
    redirectUrl.searchParams.set("zerodha_connected", "true");
  } catch (error) {
    console.error("GET /api/integrations/brokers/zerodha/callback error:", error);
    redirectUrl.searchParams.set("broker_error", "zerodha_connection_failed");
  }

  return NextResponse.redirect(redirectUrl);
}
