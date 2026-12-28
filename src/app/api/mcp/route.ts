import { NextRequest, NextResponse } from "next/server";

import { extractIpAddress } from "@/lib/audit-log";
import { handleMcpJsonRpcRequest, type JsonRpcRequest } from "@/lib/mcp/server";
import { authenticateMcpBearerToken } from "@/lib/mcp/tokens";
import { RATE_LIMITS } from "@/lib/rate-limits";
import { consumeSecurityAttempt } from "@/lib/security-rate-limit";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  const clientIp = extractIpAddress(req);
  const auth = await authenticateMcpBearerToken(req.headers.get("authorization"), clientIp);
  if (!auth) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: "Unauthorized: valid Vaulty MCP Bearer token required." },
      },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const rate = await consumeSecurityAttempt({
    key: `mcp:${auth.tokenId}`,
    limit: RATE_LIMITS.mcpApi.limit,
    windowMs: RATE_LIMITS.mcpApi.windowMs,
    blockMs: RATE_LIMITS.mcpApi.windowMs,
  });
  if (!rate.allowed) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32029, message: "MCP rate limit exceeded. Try again shortly." },
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rate.retryAfterSeconds || 60),
        },
      },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error: invalid JSON body." },
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > 20) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32600, message: "Batch must contain 1 to 20 requests." },
        },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const responses = (
      await Promise.all(
        body.map((item) =>
          handleMcpJsonRpcRequest(
            item && typeof item === "object" ? (item as JsonRpcRequest) : {},
            auth,
          ),
        ),
      )
    ).filter((res) => res !== null);

    if (responses.length === 0) {
      return new NextResponse(null, { status: 202, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json(responses, { headers: NO_STORE_HEADERS });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid JSON-RPC Request." },
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const response = await handleMcpJsonRpcRequest(body as JsonRpcRequest, auth);
  if (response === null) {
    return new NextResponse(null, { status: 202, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(response, { headers: NO_STORE_HEADERS });
}

export async function GET(req: NextRequest) {
  const clientIp = extractIpAddress(req);
  const auth = await authenticateMcpBearerToken(req.headers.get("authorization"), clientIp);
  if (!auth) {
    return NextResponse.json(
      { error: "Unauthorized: valid Vaulty MCP Bearer token required." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      error: "Use HTTP POST with JSON-RPC 2.0 payloads for Vaulty Streamable HTTP MCP.",
    },
    { status: 405, headers: { ...NO_STORE_HEADERS, Allow: "POST, DELETE" } },
  );
}

export async function DELETE(req: NextRequest) {
  const clientIp = extractIpAddress(req);
  const auth = await authenticateMcpBearerToken(req.headers.get("authorization"), clientIp);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  return new NextResponse(null, { status: 204, headers: NO_STORE_HEADERS });
}
