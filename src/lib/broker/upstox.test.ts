import { describe, expect, it, vi, afterEach } from "vitest";
import {
  fetchUpstoxEquityHoldings,
  fetchUpstoxHistoricalTrades,
  getNextUpstoxTokenExpiry,
} from "./upstox";
import { BrokerAuthExpiredError } from "./types";

describe("upstox api v2 client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("computes 03:30 AM IST (22:00 UTC) token expiry", () => {
    const daytimeUtc = new Date("2026-11-30T04:30:00.000Z"); // 10:00 AM IST
    expect(getNextUpstoxTokenExpiry(daytimeUtc).toISOString()).toBe(
      "2026-11-30T22:00:00.000Z", // Dec 1 03:30 AM IST
    );

    const lateNightUtc = new Date("2026-11-30T22:30:00.000Z"); // Dec 1 04:00 AM IST
    expect(getNextUpstoxTokenExpiry(lateNightUtc).toISOString()).toBe("2026-12-01T22:00:00.000Z");
  });

  it("normalizes holdings and paginated historical trades", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: "success",
            data: [
              {
                tradingsymbol: "RELIANCE",
                company_name: "Reliance Industries Ltd",
                exchange: "NSE",
                isin: "INE002A01018",
                quantity: 5,
                t1_quantity: 0,
                average_price: 2500,
                last_price: 2800,
                pnl: 1500,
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
                exchange: "NSE",
                segment: "EQ",
                tradingsymbol: "RELIANCE",
                isin: "INE002A01018",
                trade_id: "UPX-1",
                order_id: "ORD-1",
                transaction_type: "BUY",
                quantity: 5,
                price: 2500,
                amount: 12500,
                trade_date: "2026-10-01",
              },
            ],
          }),
          { status: 200 },
        ),
      );

    vi.stubGlobal("fetch", fetchMock);

    const holdings = await fetchUpstoxEquityHoldings("tok");
    expect(holdings).toHaveLength(1);
    expect(holdings[0]).toMatchObject({
      symbol: "RELIANCE",
      instrumentName: "Reliance Industries Ltd",
      currentValue: 14000,
      pnl: 1500,
    });

    const trades = await fetchUpstoxHistoricalTrades(
      "tok",
      new Date("2026-04-01"),
      new Date("2026-11-30"),
    );
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      externalTradeId: "upstox:eq:UPX-1",
      type: "PURCHASE",
      amount: 12500,
    });
  });

  it("throws BrokerAuthExpiredError on 401", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "error",
            errors: [{ errorCode: "UDAPI100050", message: "Invalid token" }],
          }),
          { status: 401 },
        ),
      ),
    );

    await expect(fetchUpstoxEquityHoldings("bad")).rejects.toBeInstanceOf(BrokerAuthExpiredError);
  });
});
