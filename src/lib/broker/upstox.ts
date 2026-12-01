import { getAppBaseUrl } from "@/lib/url";
import { createOAuthState } from "@/lib/oauth-state";
import { getBrokerEndpointsConfig } from "@/lib/broker/config";
import {
  BrokerApiError,
  BrokerAuthExpiredError,
  type NormalizedBrokerHolding,
  type NormalizedBrokerTrade,
} from "@/lib/broker/types";

export const UPSTOX_CALLBACK_PATH = "/api/integrations/brokers/upstox/callback";

export function getUpstoxRedirectUri(): string {
  return `${getAppBaseUrl()}${UPSTOX_CALLBACK_PATH}`;
}

/**
 * Upstox standard OAuth access tokens expire daily at 03:30 AM IST (22:00 UTC).
 */
export function getNextUpstoxTokenExpiry(now = new Date()): Date {
  const todayExpiryUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    22,
    0,
    0,
    0,
  );
  if (now.getTime() < todayExpiryUtc) {
    return new Date(todayExpiryUtc);
  }
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 22, 0, 0, 0),
  );
}

async function brokerFetch(url: string, init: RequestInit): Promise<Response> {
  const { httpProxyUrl } = getBrokerEndpointsConfig();
  if (!httpProxyUrl) {
    return fetch(url, init);
  }

  try {
    // Optional static-IP proxy support (primarily for Upstox Analytics Token on serverless hosts).
    const undici = await import(/* webpackIgnore: true */ "node:undici" as string).catch(
      () => null,
    );
    if (undici && typeof undici.ProxyAgent === "function") {
      const dispatcher = new undici.ProxyAgent(httpProxyUrl);
      return fetch(url, { ...init, dispatcher } as RequestInit);
    }
  } catch {
    // Fall back to direct fetch if runtime does not expose node:undici ProxyAgent.
  }

  return fetch(url, init);
}

export function createUpstoxConnectUrl(
  userId: string,
  connectionId: string,
  clientId: string,
): string {
  const { upstoxLoginUrl } = getBrokerEndpointsConfig();
  const state = createOAuthState(userId, 10 * 60 * 1000, {
    connectionId,
    provider: "UPSTOX",
  });
  const url = new URL(upstoxLoginUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId.trim());
  url.searchParams.set("redirect_uri", getUpstoxRedirectUri());
  url.searchParams.set("state", state);
  return url.toString();
}

interface UpstoxProfileRaw {
  user_id?: string;
  user_name?: string;
  email?: string;
}

async function upstoxGet<T>(
  path: string,
  accessToken: string,
  options?: { ignoreNotFound?: boolean },
): Promise<T> {
  const { upstoxApiBaseUrl } = getBrokerEndpointsConfig();
  const response = await brokerFetch(`${upstoxApiBaseUrl}${path}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken.trim()}`,
    },
  });

  const payload = (await response.json().catch(() => null)) as {
    status?: string;
    errors?: Array<{ errorCode?: string; message?: string }>;
    data?: T;
  } | null;

  const firstError = payload?.errors?.[0];
  const errorCode = firstError?.errorCode || "";
  const errorMessage = firstError?.message || `Upstox API request failed (${response.status}).`;

  if (
    response.status === 401 ||
    errorCode === "UDAPI100050" ||
    errorCode === "UDAPI100057" ||
    errorCode === "UDAPI100067"
  ) {
    throw new BrokerAuthExpiredError("UPSTOX", errorMessage);
  }

  if (options?.ignoreNotFound && response.status === 404) {
    return [] as unknown as T;
  }

  if (!response.ok || payload?.status === "error") {
    throw new BrokerApiError("UPSTOX", response.status, errorMessage);
  }

  return (payload?.data ?? ([] as unknown)) as T;
}

export async function fetchUpstoxProfile(accessToken: string): Promise<{
  brokerUserId: string | null;
  brokerUserName: string | null;
}> {
  const profile = await upstoxGet<UpstoxProfileRaw>("/v2/user/profile", accessToken);
  return {
    brokerUserId: profile?.user_id ? String(profile.user_id).trim() : null,
    brokerUserName: profile?.user_name ? String(profile.user_name).trim() : null,
  };
}

export async function exchangeUpstoxCode(
  clientId: string,
  clientSecret: string,
  code: string,
): Promise<{
  accessToken: string;
  brokerUserId: string | null;
  brokerUserName: string | null;
  expiresAt: Date;
}> {
  const { upstoxApiBaseUrl } = getBrokerEndpointsConfig();
  const body = new URLSearchParams({
    code: code.trim(),
    client_id: clientId.trim(),
    client_secret: clientSecret.trim(),
    redirect_uri: getUpstoxRedirectUri(),
    grant_type: "authorization_code",
  });

  const response = await brokerFetch(`${upstoxApiBaseUrl}/v2/login/authorization/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: body.toString(),
  });

  const payload = (await response.json().catch(() => null)) as {
    access_token?: string;
    user_id?: string;
    user_name?: string;
    errors?: Array<{ message?: string }>;
  } | null;

  if (!response.ok || !payload?.access_token) {
    throw new BrokerApiError(
      "UPSTOX",
      response.status,
      payload?.errors?.[0]?.message || "Failed to exchange Upstox authorization code.",
    );
  }

  return {
    accessToken: payload.access_token,
    brokerUserId: payload.user_id || null,
    brokerUserName: payload.user_name || null,
    expiresAt: getNextUpstoxTokenExpiry(),
  };
}

export async function validateUpstoxAnalyticsToken(accessToken: string): Promise<{
  brokerUserId: string | null;
  brokerUserName: string | null;
  expiresAt: Date;
}> {
  const profile = await fetchUpstoxProfile(accessToken);
  // Verify portfolio read access works (catches static IP restrictions immediately)
  await upstoxGet<unknown[]>("/v2/portfolio/long-term-holdings", accessToken);
  const oneYearLater = new Date();
  oneYearLater.setUTCFullYear(oneYearLater.getUTCFullYear() + 1);
  return {
    ...profile,
    expiresAt: oneYearLater,
  };
}

interface UpstoxHoldingRaw {
  isin?: string;
  company_name?: string;
  tradingsymbol?: string;
  trading_symbol?: string;
  exchange?: string;
  quantity?: number;
  t1_quantity?: number;
  average_price?: number;
  last_price?: number;
  pnl?: number;
  day_change?: number;
  day_change_percentage?: number;
}

interface UpstoxMfHoldingRaw {
  isin?: string;
  folio?: string;
  fund?: string;
  scheme_name?: string;
  tradingsymbol?: string;
  trading_symbol?: string;
  quantity?: number;
  units?: number;
  average_price?: number;
  last_price?: number;
  nav?: number;
  invested_value?: number;
  invested_amount?: number;
  current_value?: number;
  pnl?: number;
}

interface UpstoxHistoricalTradeRaw {
  exchange?: string;
  segment?: string;
  tradingsymbol?: string;
  trading_symbol?: string;
  symbol?: string;
  scrip_name?: string;
  isin?: string;
  trade_id?: string;
  order_id?: string;
  transaction_type?: string;
  quantity?: number;
  price?: number;
  amount?: number;
  trade_date?: string;
}

interface UpstoxMfOrderRaw {
  order_id?: string;
  isin?: string;
  scheme_name?: string;
  fund?: string;
  tradingsymbol?: string;
  transaction_type?: string;
  status?: string;
  amount?: number;
  quantity?: number;
  units?: number;
  price?: number;
  nav?: number;
  execution_date?: string;
  order_timestamp?: string;
}

function resolveHoldingPnl(rawPnl: unknown, investedValue: number, currentValue: number): number {
  const computed = Number((currentValue - investedValue).toFixed(2));
  const numericRaw = Number(rawPnl);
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

export async function fetchUpstoxEquityHoldings(
  accessToken: string,
): Promise<NormalizedBrokerHolding[]> {
  const rows = await upstoxGet<UpstoxHoldingRaw[]>("/v2/portfolio/long-term-holdings", accessToken);
  if (!Array.isArray(rows)) return [];

  return rows
    .filter((row) => {
      const symbol = row.tradingsymbol || row.trading_symbol;
      const totalQty = Number(row.quantity || 0) + Number(row.t1_quantity || 0);
      return Boolean(symbol) && totalQty > 0;
    })
    .map((row) => {
      const symbol = String(row.tradingsymbol || row.trading_symbol).trim();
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
        symbol,
        isin: row.isin ? String(row.isin).trim() : null,
        exchange: row.exchange ? String(row.exchange).trim().toUpperCase() : "NSE",
        instrumentName: String(row.company_name || symbol).trim(),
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

export async function fetchUpstoxMfHoldings(
  accessToken: string,
): Promise<NormalizedBrokerHolding[]> {
  const rows = await upstoxGet<UpstoxMfHoldingRaw[]>("/v2/mf/holdings", accessToken, {
    ignoreNotFound: true,
  });
  if (!Array.isArray(rows)) return [];

  return rows
    .filter((row) => {
      const qty = Number(row.quantity ?? row.units ?? 0);
      const symbol =
        row.tradingsymbol || row.trading_symbol || row.isin || row.fund || row.scheme_name;
      return Boolean(symbol) && qty > 0;
    })
    .map((row) => {
      const qty = Number(row.quantity ?? row.units ?? 0);
      const avgPrice = Number(row.average_price || 0);
      const lastPrice = Number(row.last_price ?? row.nav ?? 0);
      const rawInvested = Number(row.invested_value ?? row.invested_amount);
      const rawCurrent = Number(row.current_value);
      const investedValue = Number(
        (Number.isFinite(rawInvested) && rawInvested > 0 ? rawInvested : qty * avgPrice).toFixed(2),
      );
      const currentValue = Number(
        (Number.isFinite(rawCurrent) && rawCurrent > 0 ? rawCurrent : qty * lastPrice).toFixed(2),
      );
      const pnl = resolveHoldingPnl(row.pnl, investedValue, currentValue);
      const symbol = String(
        row.tradingsymbol || row.trading_symbol || row.isin || row.fund || row.scheme_name,
      ).trim();

      return {
        assetClass: "MUTUAL_FUND" as const,
        symbol,
        isin: row.isin ? String(row.isin).trim() : null,
        exchange: "MF",
        instrumentName: String(row.scheme_name || row.fund || symbol).trim(),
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

const IST_OFFSET_MS = 330 * 60 * 1000;
const UPSTOX_MAX_FINANCIAL_YEARS = 3;

function toIstYmd(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function getIndianFyStartYear(ymd: string): number {
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(5, 7));
  return month >= 4 ? year : year - 1;
}

/**
 * Upstox `/v2/charges/historical-trades` requires `start_date` and `end_date` to fall within a
 * single Indian financial year (Apr 1 – Mar 31) and caps retention at the last 3 financial years.
 */
export function splitRangeIntoIndianFinancialYears(
  startDate: Date,
  endDate: Date,
  maxFinancialYears = UPSTOX_MAX_FINANCIAL_YEARS,
): Array<{ start: string; end: string }> {
  const rawStart = toIstYmd(startDate);
  const rawEnd = toIstYmd(endDate);
  if (rawStart > rawEnd) return [];

  const endFy = getIndianFyStartYear(rawEnd);
  const minAllowedFy = endFy - Math.max(1, maxFinancialYears) + 1;
  const minAllowedYmd = `${minAllowedFy}-04-01`;
  const effectiveStart = rawStart < minAllowedYmd ? minAllowedYmd : rawStart;
  const startFy = getIndianFyStartYear(effectiveStart);

  const slices: Array<{ start: string; end: string }> = [];
  for (let fy = endFy; fy >= startFy; fy -= 1) {
    const fyStart = `${fy}-04-01`;
    const fyEnd = `${fy + 1}-03-31`;
    const sliceStart = effectiveStart > fyStart ? effectiveStart : fyStart;
    const sliceEnd = rawEnd < fyEnd ? rawEnd : fyEnd;
    if (sliceStart <= sliceEnd) {
      slices.push({ start: sliceStart, end: sliceEnd });
    }
  }

  return slices;
}

export async function fetchUpstoxHistoricalTrades(
  accessToken: string,
  startDate: Date,
  endDate: Date,
): Promise<NormalizedBrokerTrade[]> {
  const pageSize = 100;
  const maxPages = 50;
  const trades: NormalizedBrokerTrade[] = [];
  const seenExternalIds = new Set<string>();
  const slices = splitRangeIntoIndianFinancialYears(startDate, endDate);

  for (let sliceIndex = 0; sliceIndex < slices.length; sliceIndex += 1) {
    const { start: startStr, end: endStr } = slices[sliceIndex];

    try {
      for (let page = 1; page <= maxPages; page += 1) {
        const query = new URLSearchParams({
          start_date: startStr,
          end_date: endStr,
          page_number: String(page),
          page_size: String(pageSize),
        });

        const rows = await upstoxGet<UpstoxHistoricalTradeRaw[]>(
          `/v2/charges/historical-trades?${query.toString()}`,
          accessToken,
          { ignoreNotFound: true },
        );

        if (!Array.isArray(rows) || rows.length === 0) {
          break;
        }

        for (const row of rows) {
          const symbol = String(
            row.tradingsymbol || row.trading_symbol || row.symbol || row.scrip_name || "",
          ).trim();
          const tradeId = row.trade_id ? String(row.trade_id).trim() : "";
          const qty = Number(row.quantity || 0);
          const price = Number(row.price || 0);
          const rawAmount = Number(row.amount || 0);
          const amount = Number((rawAmount > 0 ? rawAmount : qty * price).toFixed(2));
          if (!symbol || !tradeId || qty <= 0 || amount <= 0) continue;

          const parsedDate = new Date(row.trade_date || Date.now());
          const date = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
          const segment = String(row.segment || row.exchange || "").toUpperCase();
          const isMf = segment === "MF";
          const isSell = String(row.transaction_type || "").toUpperCase() === "SELL";
          const exchange = row.exchange
            ? String(row.exchange).trim().toUpperCase()
            : isMf
              ? "MF"
              : "NSE";

          const externalTradeId = `upstox:${isMf ? "mf" : "eq"}:${tradeId}`;
          if (seenExternalIds.has(externalTradeId)) continue;
          seenExternalIds.add(externalTradeId);

          trades.push({
            externalTradeId,
            brokerSource: "UPSTOX_API",
            assetClass: isMf ? "MUTUAL_FUND" : "EQUITY",
            type: isSell ? "SALE" : "PURCHASE",
            date,
            symbol,
            isin: row.isin ? String(row.isin).trim() : null,
            exchange,
            units: qty,
            price,
            amount,
            description: `${isSell ? "Sold" : "Bought"} ${qty} ${symbol} (${exchange})`,
            referenceNumber: row.order_id ? String(row.order_id).trim() : tradeId,
          });
        }

        if (rows.length < pageSize) {
          break;
        }
      }
    } catch (err) {
      if (err instanceof BrokerAuthExpiredError) {
        throw err;
      }
      // If an older historical FY hits Upstox's retention boundary, keep newer FY trades intact.
      if (
        sliceIndex > 0 &&
        err instanceof BrokerApiError &&
        /financial\s+year/i.test(err.message)
      ) {
        break;
      }
      throw err;
    }
  }

  return trades;
}

export async function fetchUpstoxMfOrders(accessToken: string): Promise<NormalizedBrokerTrade[]> {
  const rows = await upstoxGet<UpstoxMfOrderRaw[]>("/v2/mf/orders", accessToken, {
    ignoreNotFound: true,
  });
  if (!Array.isArray(rows)) return [];

  const trades: NormalizedBrokerTrade[] = [];
  for (const row of rows) {
    const status = String(row.status || "").toUpperCase();
    if (status && status !== "COMPLETE" && status !== "ALLOTTED" && status !== "EXECUTED") {
      continue;
    }
    const orderId = row.order_id ? String(row.order_id).trim() : "";
    const symbol = String(
      row.tradingsymbol || row.isin || row.scheme_name || row.fund || "",
    ).trim();
    const qty = Number(row.quantity ?? row.units ?? 0);
    const price = Number(row.price ?? row.nav ?? 0);
    const rawAmount = Number(row.amount || 0);
    const amount = Number((rawAmount > 0 ? rawAmount : qty * price).toFixed(2));
    if (!orderId || !symbol || amount <= 0) continue;

    const parsedDate = new Date(row.execution_date || row.order_timestamp || Date.now());
    const date = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
    const isSell = String(row.transaction_type || "").toUpperCase() === "SELL";
    const schemeName = String(row.scheme_name || row.fund || symbol).trim();

    trades.push({
      externalTradeId: `upstox:mforder:${orderId}`,
      brokerSource: "UPSTOX_API",
      assetClass: "MUTUAL_FUND",
      type: isSell ? "SALE" : "PURCHASE",
      date,
      symbol,
      isin: row.isin ? String(row.isin).trim() : null,
      exchange: "MF",
      units: qty > 0 ? qty : price > 0 ? Number((amount / price).toFixed(4)) : 0,
      price,
      amount,
      description: `${isSell ? "Redeemed" : "Invested"} ${schemeName}`,
      referenceNumber: orderId,
    });
  }
  return trades;
}
