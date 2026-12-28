import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BrokerAuthExpiredError } from "./types";
import {
  createZerodhaConnectUrl,
  fetchZerodhaDailyTrades,
  fetchZerodhaEquityHoldings,
  fetchZerodhaMfHoldings,
  getNextZerodhaTokenExpiry,
} from "./zerodha";

describe("zerodha kite client", () => {
  const prevSecret = process.env.AUTH_SECRET;

  beforeEach(() => {
    process.env.AUTH_SECRET = "0123456789abcdef0123456789abcdef";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (prevSecret !== undefined) process.env.AUTH_SECRET = prevSecret;
    else delete process.env.AUTH_SECRET;
  });

  it("computes daily flush expiry cleanly", () => {
    // Before 02:00 UTC (07:30 IST): expires same day 02:00 UTC
    const earlyMorningUtc = new Date("2026-11-30T01:00:00.000Z");
    expect(getNextZerodhaTokenExpiry(earlyMorningUtc).toISOString()).toBe(
      "2026-11-30T02:00:00.000Z",
    );

    // After 02:00 UTC (e.g. 09:00 IST = 03:30 UTC): expires next day 00:30 UTC (06:00 IST)
    const daytimeUtc = new Date("2026-11-30T03:30:00.000Z");
    expect(getNextZerodhaTokenExpiry(daytimeUtc).toISOString()).toBe("2026-12-01T00:30:00.000Z");
  });

  it("builds Kite connect login URL with HMAC state in redirect_params", () => {
    const url = new URL(createZerodhaConnectUrl("user-1", "conn-1", "my_kite_key"));
    expect(url.origin + url.pathname).toBe("https://kite.trade/connect/login");
    expect(url.searchParams.get("api_key")).toBe("my_kite_key");
    expect(url.searchParams.get("redirect_params")).toContain("state=");
  });

  it("normalizes equity and MF holdings and daily trades", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "success",
            data: [
              {
                tradingsymbol: "INFY",
                exchange: "NSE",
                isin: "INE009A01021",
                quantity: 10,
                t1_quantity: 2,
                average_price: 1400,
                last_price: 1600,
                pnl: 2400,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "success",
            data: [
              {
                folio: "12345/67",
                fund: "Parag Parikh Flexi Cap Direct Growth",
                tradingsymbol: "INF879O01027",
                quantity: 50,
                average_price: 60,
                last_price: 80,
                pnl: 0,
              },
            ],
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "success",
            data: [
              {
                trade_id: "9911",
                order_id: "8811",
                exchange: "NSE",
                tradingsymbol: "TCS",
                transaction_type: "BUY",
                quantity: 3,
                average_price: 4000,
                fill_timestamp: "2026-11-30 10:15:00",
              },
            ],
          }),
          { status: 200 },
        ),
      );

    vi.stubGlobal("fetch", fetchMock);

    const eq = await fetchZerodhaEquityHoldings("k", "t");
    expect(eq).toHaveLength(1);
    expect(eq[0]).toMatchObject({
      symbol: "INFY",
      quantity: 10,
      t1Quantity: 2,
      investedValue: 16800,
      currentValue: 19200,
      pnl: 2400,
    });

    const mf = await fetchZerodhaMfHoldings("k", "t");
    expect(mf).toHaveLength(1);
    expect(mf[0]).toMatchObject({
      assetClass: "MUTUAL_FUND",
      folio: "12345/67",
      currentValue: 4000,
      pnl: 1000,
    });

    const trades = await fetchZerodhaDailyTrades("k", "t");
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      externalTradeId: "zerodha:eq:9911",
      type: "PURCHASE",
      units: 3,
      price: 4000,
      amount: 12000,
    });
  });

  it("throws BrokerAuthExpiredError on TokenException or 403", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "error",
            error_type: "TokenException",
            message: "Invalid api_key or access_token.",
          }),
          { status: 403 },
        ),
      ),
    );

    await expect(fetchZerodhaEquityHoldings("k", "expired")).rejects.toBeInstanceOf(
      BrokerAuthExpiredError,
    );
  });
});
