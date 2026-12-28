import { timingSafeEqual } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";

import { syncAllBrokerConnections } from "@/lib/broker/sync-engine";

function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected || expected.trim().length < 32) {
    console.error("[cron/broker-sync] CRON_SECRET is missing or shorter than 32 characters.");
    return false;
  }
  const header = req.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) {
    return false;
  }
  const actual = Buffer.from(header.slice(7));
  const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const result = await syncAllBrokerConnections();
    return NextResponse.json(
      {
        message: "Broker portfolio sync processed.",
        summary: {
          connectionsProcessed: result.connectionsProcessed,
          synced: result.synced,
          reconnectRequired: result.reconnectRequired,
          durationMs: result.completedAt.getTime() - result.startedAt.getTime(),
          errors: result.errors,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(
      "[cron/broker-sync] Broker sync failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return NextResponse.json(
      { error: "Failed to process broker sync." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
