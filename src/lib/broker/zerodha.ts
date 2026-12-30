import { createHash } from "node:crypto";

import { getBrokerEndpointsConfig } from "@/lib/broker/config";
import {
  BrokerApiError,
  BrokerAuthExpiredError,
  type NormalizedBrokerHolding,
  type NormalizedBrokerTrade,
} from "@/lib/broker/types";
import { ZERODHA_CALLBACK_PATH } from "@/lib/constants";
import { createOAuthState } from "@/lib/oauth-state";
import { getAppBaseUrl } from "@/lib/url";

export function getZerodhaRedirectUri(): string {
  return `${getAppBaseUrl()}${ZERODHA_CALLBACK_PATH}`;
}

/**
 * Zerodha Kite Connect access tokens are flushed daily around 06:00-07:30 AM IST.
 * Any token issued before 07:30 AM IST (02:00 UTC) expires at 07:30 AM IST same day;
 * tokens issued after 07:30 AM IST expire at 06:00 AM IST (00:30 UTC) the next day.
 */
export function getNextZerodhaTokenExpiry(now = new Date()): Date {
  const flushTodayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    2,
    0,
    0,
    0,
  );
  if (now.getTime() < flushTodayUtc) {
    return new Date(flushTodayUtc);
  }
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 30, 0, 0),
  );
}

export function createZerodhaConnectUrl(
  userId: string,
  connectionId: string,
  apiKey: string,
): string {
  const { zerodhaLoginUrl } = getBrokerEndpointsConfig();
  const state = createOAuthState(userId, 10 * 60 * 1000, {
    connectionId,
    provider: "ZERODHA",
  });
  const url = new URL(zerodhaLoginUrl);
  url.searchParams.set("v", "3");
  url.searchParams.set("api_key", apiKey.trim());
  url.searchParams.set("redirect_params", `state=${encodeURIComponent(state)}`);
  return url.toString();
}

function zerodhaChecksum(apiKey: string, requestToken: string, apiSecret: string): string {
  // Zerodha Kite Connect v3 /session/token requires SHA-256(api_key + request_token + api_secret) as an API request checksum, not password hashing.
  // codeql[js/insufficient-password-hash]
  return createHash("sha256").update(`${apiKey}${requestToken}${apiSecret}`).digest("hex");
}

export async function exchangeZerodhaRequestToken(
  apiKey: string,
  apiSecret: string,
  requestToken: string,
): Promise<{
  accessToken: string;
  brokerUserId: string | null;
  brokerUserName: string | null;
  expiresAt: Date;
}> {
  const { zerodhaApiBaseUrl } = getBrokerEndpointsConfig();
  const cleanKey = apiKey.trim();
  const cleanSecret = apiSecret.trim();
  const cleanToken = requestToken.trim();

  const checksum = zerodhaChecksum(cleanKey, cleanToken, cleanSecret);

  const body = new URLSearchParams({
    api_key: cleanKey,
    request_token: cleanToken,
    checksum,
  });

  const response = await fetch(`${zerodhaApiBaseUrl}/session/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "X-Kite-Version": "3",
    },
    body: body.toString(),
  });

  const payload = (await response.json().catch(() => null)) as {
    status?: string;
    message?: string;
    error_type?: string;
    data?: {
      access_token?: string;
      user_id?: string;
      user_name?: string;
    };
  } | null;

  if (!response.ok || payload?.status === "error" || !payload?.data?.access_token) {
    throw new BrokerApiError(
      "ZERODHA",
      response.status,
      payload?.message || "Failed to exchange Zerodha request token.",
    );
  }

  return {
    accessToken: payload.data.access_token,
    brokerUserId: payload.data.user_id || null,
    brokerUserName: payload.data.user_name || null,
    expiresAt: getNextZerodhaTokenExpiry(),
  };
}

async function kiteGet<T>(path: string, apiKey: string, accessToken: string): Promise<T> {
  const { zerodhaApiBaseUrl } = getBrokerEndpointsConfig();
  const response = await fetch(`${zerodhaApiBaseUrl}${path}`, {
    method: "GET",
    headers: {
      "X-Kite-Version": "3",
      Authorization: `token ${apiKey.trim()}:${accessToken.trim()}`,
      Accept: "application/json",
    },
  });

  const payload = (await response.json().catch(() => null)) as {
    status?: string;
    message?: string;
    error_type?: string;
    data?: T;
  } | null;

  if (
    response.status === 401 ||
    response.status === 403 ||
    payload?.error_type === "TokenException"
  ) {
    throw new BrokerAuthExpiredError(
      "ZERODHA",
      payload?.message || "Zerodha session expired. Please reconnect today's session.",
    );
  }

  if (!response.ok || payload?.status === "error") {
    throw new BrokerApiError(
      "ZERODHA",
      response.status,
      payload?.message || `Zerodha API request failed (${response.status}).`,
    );
  }

  return (payload?.data ?? ([] as unknown)) as T;
}

interface KiteHoldingRaw {
  tradingsymbol?: string;
  exchange?: string;
  isin?: string;
  quantity?: number;
  t1_quantity?: number;
  average_price?: number;
  last_price?: number;
  pnl?: number;
  day_change?: number;
  day_change_percentage?: number;
}

interface KiteMfHoldingRaw {
  folio?: string;
  fund?: string;
  tradingsymbol?: string;
  average_price?: number;
  last_price?: number;
  pnl?: number;
  quantity?: number;
}

interface KiteTradeRaw {
  trade_id?: string;
  order_id?: string;
  exchange?: string;
  tradingsymbol?: string;
  transaction_type?: string;
  quantity?: number;
  average_price?: number;
  fill_timestamp?: string;
  order_timestamp?: string;
}

interface KiteMfOrderRaw {
  order_id?: string;
  tradingsymbol?: string;
  fund?: string;
  folio?: string;
  transaction_type?: string;
  status?: string;
  amount?: number;
  quantity?: number;
  price?: number;
  execution_date?: string;
  order_timestamp?: string;
}

function resolveHoldingPnl(rawPnl: unknown, investedValue: number, currentValue: number): number {
  const computed = Number((currentValue - investedValue).toFixed(2));
  const numericRaw = Number(rawPnl);
  // Zerodha's /mf/holdings endpoint often returns pnl: 0 even when NAV != average_price.
  if (
    rawPnl !== undefined &&
    rawPnl !== null &&
    Number.isFinite(numericRaw) &&
    (numericRaw !== 0 || Math.abs(computed) < 0.01)
  ) {
    return Number(numericRaw.toFixed(2));
  }
  return computed;
}

export async function fetchZerodhaEquityHoldings(
  apiKey: string,
  accessToken: string,
): Promise<NormalizedBrokerHolding[]> {
  const rows = await kiteGet<KiteHoldingRaw[]>("/portfolio/holdings", apiKey, accessToken);
  if (!Array.isArray(rows)) return [];

  return rows
    .filter((row) => {
      const totalQty = Number(row.quantity || 0) + Number(row.t1_quantity || 0);
      return Boolean(row.tradingsymbol) && totalQty > 0;
    })
    .map((row) => {
      const settledQty = Number(row.quantity || 0);
      const t1Qty = Number(row.t1_quantity || 0);
      const totalQty = settledQty + t1Qty;
      const avgPrice = Number(row.average_price || 0);
      const lastPrice = Number(row.last_price || 0);
      const investedValue = Number((totalQty * avgPrice).toFixed(2));
      const currentValue = Number((totalQty * lastPrice).toFixed(2));
      const pnl = resolveHoldingPnl(row.pnl, investedValue, currentValue);

      return {
        assetClass: "EQUITY" as const,
        symbol: String(row.tradingsymbol).trim(),
        isin: row.isin ? String(row.isin).trim() : null,
        exchange: row.exchange ? String(row.exchange).trim().toUpperCase() : "NSE",
        instrumentName: String(row.tradingsymbol).trim(),
        folio: null,
        quantity: settledQty,
        t1Quantity: t1Qty,
        averagePrice: avgPrice,
        lastPrice,
        investedValue,
        currentValue,
        pnl,
        dayChange:
          row.day_change !== undefined && Number.isFinite(Number(row.day_change))
            ? Number((Number(row.day_change) * totalQty).toFixed(2))
            : null,
        dayChangePct:
          row.day_change_percentage !== undefined &&
          Number.isFinite(Number(row.day_change_percentage))
            ? Number(Number(row.day_change_percentage).toFixed(4))
            : null,
      };
    });
}

export async function fetchZerodhaMfHoldings(
  apiKey: string,
  accessToken: string,
): Promise<NormalizedBrokerHolding[]> {
  const rows = await kiteGet<KiteMfHoldingRaw[]>("/mf/holdings", apiKey, accessToken);
  if (!Array.isArray(rows)) return [];

  return rows
    .filter((row) => Boolean(row.tradingsymbol || row.fund) && Number(row.quantity || 0) > 0)
    .map((row) => {
      const qty = Number(row.quantity || 0);
      const avgPrice = Number(row.average_price || 0);
      const lastPrice = Number(row.last_price || 0);
      const investedValue = Number((qty * avgPrice).toFixed(2));
      const currentValue = Number((qty * lastPrice).toFixed(2));
      const pnl = resolveHoldingPnl(row.pnl, investedValue, currentValue);
      const symbol = String(row.tradingsymbol || row.fund || "").trim();

      return {
        assetClass: "MUTUAL_FUND" as const,
        symbol,
        isin: symbol.startsWith("INF") ? symbol : null,
        exchange: "MF",
        instrumentName: String(row.fund || symbol).trim(),
        folio: row.folio ? String(row.folio).trim() : null,
        quantity: qty,
        t1Quantity: 0,
        averagePrice: avgPrice,
        lastPrice,
        investedValue,
        currentValue,
        pnl,
        dayChange: null,
        dayChangePct: null,
      };
    });
}

export async function fetchZerodhaDailyTrades(
  apiKey: string,
  accessToken: string,
): Promise<NormalizedBrokerTrade[]> {
  const rows = await kiteGet<KiteTradeRaw[]>("/trades", apiKey, accessToken);
  if (!Array.isArray(rows)) return [];

  const trades: NormalizedBrokerTrade[] = [];
  for (const row of rows) {
    const tradeId = row.trade_id ? String(row.trade_id).trim() : "";
    const symbol = row.tradingsymbol ? String(row.tradingsymbol).trim() : "";
    const qty = Number(row.quantity || 0);
    const price = Number(row.average_price || 0);
    const amount = Number((qty * price).toFixed(2));
    if (!tradeId || !symbol || qty <= 0 || amount <= 0) continue;

    const parsedDate = new Date(row.fill_timestamp || row.order_timestamp || Date.now());
    const date = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const isSell = String(row.transaction_type || "").toUpperCase() === "SELL";
    const exchange = row.exchange ? String(row.exchange).trim().toUpperCase() : "NSE";

    trades.push({
      externalTradeId: `zerodha:eq:${tradeId}`,
      brokerSource: "ZERODHA_API",
      assetClass: "EQUITY",
      type: isSell ? "SALE" : "PURCHASE",
      date,
      symbol,
      isin: null,
      exchange,
      units: qty,
      price,
      amount,
      description: `${isSell ? "Sold" : "Bought"} ${qty} ${symbol} (${exchange})`,
      referenceNumber: row.order_id ? String(row.order_id).trim() : tradeId,
    });
  }
  return trades;
}

export async function fetchZerodhaMfOrders(
  apiKey: string,
  accessToken: string,
): Promise<NormalizedBrokerTrade[]> {
  const rows = await kiteGet<KiteMfOrderRaw[]>("/mf/orders", apiKey, accessToken);
  if (!Array.isArray(rows)) return [];

  const trades: NormalizedBrokerTrade[] = [];
  for (const row of rows) {
    if (String(row.status || "").toUpperCase() !== "COMPLETE") continue;
    const orderId = row.order_id ? String(row.order_id).trim() : "";
    const symbol = String(row.tradingsymbol || row.fund || "").trim();
    const qty = Number(row.quantity || 0);
    const price = Number(row.price || 0);
    const rawAmount = Number(row.amount || 0);
    const amount = Number((rawAmount > 0 ? rawAmount : qty * price).toFixed(2));
    if (!orderId || !symbol || amount <= 0) continue;

    const parsedDate = new Date(row.execution_date || row.order_timestamp || Date.now());
    const date = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const isSell = String(row.transaction_type || "").toUpperCase() === "SELL";
    const fundName = String(row.fund || symbol).trim();

    trades.push({
      externalTradeId: `zerodha:mf:${orderId}`,
      brokerSource: "ZERODHA_API",
      assetClass: "MUTUAL_FUND",
      type: isSell ? "SALE" : "PURCHASE",
      date,
      symbol,
      isin: symbol.startsWith("INF") ? symbol : null,
      exchange: "MF",
      units: qty > 0 ? qty : price > 0 ? Number((amount / price).toFixed(4)) : 0,
      price,
      amount,
      description: `${isSell ? "Redeemed" : "Invested"} ${fundName}`,
      referenceNumber: orderId,
    });
  }
  return trades;
}
