import { describe, expect, it } from "vitest";

import { parseBrokerTradebookCsv } from "./csv-import";

describe("broker CSV tradebook parser", () => {
  it("parses Zerodha Console equity tradebook CSV with deterministic trade IDs", () => {
    const csv = [
      "symbol,isin,trade_date,exchange,segment,series,trade_type,auction,quantity,price,trade_id,order_id,order_execution_time",
      "INFY,INE009A01021,2026-11-10,NSE,EQ,EQ,buy,false,10,1500.50,T12345,O999,2026-11-10T10:15:00",
      "INFY,INE009A01021,2026-11-20,NSE,EQ,EQ,sell,false,4,1600.00,T12346,O1000,2026-11-20T14:20:00",
    ].join("\n");

    const result = parseBrokerTradebookCsv(csv);
    expect(result.detectedFormat).toBe("ZERODHA_TRADEBOOK");
    expect(result.trades).toHaveLength(2);
    expect(result.trades[0]).toMatchObject({
      externalTradeId: "zerodha:eq:T12345",
      type: "PURCHASE",
      units: 10,
      price: 1500.5,
      amount: 15005,
    });
    expect(result.trades[1]).toMatchObject({
      externalTradeId: "zerodha:eq:T12346",
      type: "SALE",
      units: 4,
      price: 1600,
      amount: 6400,
    });
  });

  it("parses Zerodha Coin MF CSV with DD-MM-YYYY dates", () => {
    const csv = [
      "fund,folio,order_date,transaction_type,units,nav,amount,order_id",
      '"Parag Parikh Flexi Cap Direct Growth",12345/67,15-10-2026,BUY,12.5,80.00,1000.00,MF-901',
    ].join("\n");

    const result = parseBrokerTradebookCsv(csv, "ZERODHA", "MUTUAL_FUND");
    expect(result.detectedFormat).toBe("ZERODHA_COIN_MF");
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0]).toMatchObject({
      externalTradeId: "zerodha:mf:MF-901",
      assetClass: "MUTUAL_FUND",
      type: "PURCHASE",
      units: 12.5,
      price: 80,
      amount: 1000,
    });
  });

  it("parses Upstox tradebook CSV", () => {
    const csv = [
      "scrip,trade_date,exchange,buy_sell,qty,trade_price,trade_id",
      "TCS,2026-09-05,NSE,BUY,2,4100,UPX-88",
    ].join("\n");

    const result = parseBrokerTradebookCsv(csv);
    expect(result.detectedFormat).toBe("UPSTOX_TRADEBOOK");
    expect(result.trades[0]).toMatchObject({
      externalTradeId: "upstox:eq:UPX-88",
      brokerSource: "UPSTOX_CSV",
      amount: 8200,
    });
  });
});
