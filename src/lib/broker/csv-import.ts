import { createHash } from "node:crypto";

import type { BrokerAssetClassType, NormalizedBrokerTrade } from "@/lib/broker/types";

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function pickField(record: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const val = record[key];
    if (val !== undefined && val !== "") return val;
  }
  return "";
}

function parseTradeDate(raw: string): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  // Support DD-MM-YYYY or DD/MM/YYYY commonly found in Indian broker CSV exports
  const dmyMatch = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})(?:\s+(.*))?$/);
  if (dmyMatch) {
    const [, dd, mm, yyyy, timePart] = dmyMatch;
    const iso = timePart ? `${yyyy}-${mm}-${dd}T${timePart}` : `${yyyy}-${mm}-${dd}T00:00:00Z`;
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function fallbackTradeId(prefix: string, parts: Array<string | number>): string {
  const hash = createHash("sha256")
    .update(parts.map((p) => String(p)).join("|"))
    .digest("hex")
    .slice(0, 24);
  return `${prefix}:csv:${hash}`;
}

export interface ParsedBrokerCsvResult {
  detectedFormat: "ZERODHA_TRADEBOOK" | "ZERODHA_COIN_MF" | "UPSTOX_TRADEBOOK";
  trades: NormalizedBrokerTrade[];
  skippedRows: number;
}

export function parseBrokerTradebookCsv(
  csvText: string,
  hintProvider?: "ZERODHA" | "UPSTOX",
  hintAssetClass?: BrokerAssetClassType,
): ParsedBrokerCsvResult {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error("CSV file must include a header row and at least one trade row.");
  }

  const headers = rows[0].map(normalizeHeader);
  const headerSet = new Set(headers);

  const isCoinMf =
    hintAssetClass === "MUTUAL_FUND" ||
    headerSet.has("folio") ||
    headerSet.has("fund") ||
    headerSet.has("scheme_name") ||
    headerSet.has("nav");

  const isUpstox =
    hintProvider === "UPSTOX" ||
    headerSet.has("scrip") ||
    headerSet.has("scrip_name") ||
    headerSet.has("company") ||
    headerSet.has("buy_sell") ||
    headerSet.has("side");

  const detectedFormat: ParsedBrokerCsvResult["detectedFormat"] = isCoinMf
    ? "ZERODHA_COIN_MF"
    : isUpstox
      ? "UPSTOX_TRADEBOOK"
      : "ZERODHA_TRADEBOOK";

  const trades: NormalizedBrokerTrade[] = [];
  let skippedRows = 0;

  for (let i = 1; i < rows.length; i += 1) {
    const cells = rows[i];
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      record[headers[c]] = cells[c] ?? "";
    }

    const symbol = pickField(record, [
      "symbol",
      "tradingsymbol",
      "trading_symbol",
      "scrip",
      "scrip_name",
      "fund",
      "scheme_name",
      "company",
    ]);
    const dateRaw = pickField(record, [
      "order_execution_time",
      "execution_date",
      "trade_date",
      "order_date",
      "date",
    ]);
    const sideRaw = pickField(record, [
      "trade_type",
      "transaction_type",
      "type",
      "buy_sell",
      "side",
    ]).toUpperCase();
    const qtyRaw = pickField(record, ["quantity", "qty", "units"]);
    const priceRaw = pickField(record, ["price", "trade_price", "average_price", "nav"]);
    const amountRaw = pickField(record, ["amount", "net_amount", "value", "total_value"]);

    const date = parseTradeDate(dateRaw);
    const units = Number(qtyRaw.replace(/,/g, ""));
    const price = Number(priceRaw.replace(/,/g, ""));
    const parsedAmount = Number(amountRaw.replace(/,/g, ""));
    const amount = Number(
      (Number.isFinite(parsedAmount) && parsedAmount > 0
        ? parsedAmount
        : Number.isFinite(units) && Number.isFinite(price)
          ? units * price
          : 0
      ).toFixed(2),
    );

    if (!symbol || !date || !Number.isFinite(amount) || amount <= 0) {
      skippedRows += 1;
      continue;
    }

    const isSell =
      sideRaw === "SELL" ||
      sideRaw === "S" ||
      sideRaw === "SALE" ||
      sideRaw === "REDEEM" ||
      sideRaw === "REDEMPTION";
    const isBuy =
      sideRaw === "BUY" ||
      sideRaw === "B" ||
      sideRaw === "PURCHASE" ||
      sideRaw === "SIP" ||
      sideRaw === "ALLOTMENT";

    if (!isSell && !isBuy) {
      skippedRows += 1;
      continue;
    }

    const tradeId = pickField(record, ["trade_id", "trade_no"]);
    const orderId = pickField(record, ["order_id", "order_no"]);
    const isin = pickField(record, ["isin"]) || null;
    const exchange =
      pickField(record, ["exchange", "segment"]).toUpperCase() || (isCoinMf ? "MF" : "NSE");

    const prefix = detectedFormat === "UPSTOX_TRADEBOOK" ? "upstox" : "zerodha";
    const assetClass: BrokerAssetClassType = isCoinMf ? "MUTUAL_FUND" : "EQUITY";

    const externalTradeId = tradeId
      ? `${prefix}:${isCoinMf ? "mf" : "eq"}:${tradeId}`
      : orderId && isCoinMf
        ? `${prefix}:mf:${orderId}`
        : fallbackTradeId(prefix, [
            assetClass,
            symbol,
            date.toISOString(),
            sideRaw,
            units || 0,
            price || 0,
            amount,
            i,
          ]);

    const cleanUnits = Number.isFinite(units) && units > 0 ? units : price > 0 ? amount / price : 0;
    const cleanPrice =
      Number.isFinite(price) && price > 0 ? price : cleanUnits > 0 ? amount / cleanUnits : 0;

    trades.push({
      externalTradeId,
      brokerSource: detectedFormat === "UPSTOX_TRADEBOOK" ? "UPSTOX_CSV" : "ZERODHA_CSV",
      assetClass,
      type: isSell ? "SALE" : "PURCHASE",
      date,
      symbol,
      isin,
      exchange,
      units: Number(cleanUnits.toFixed(4)),
      price: Number(cleanPrice.toFixed(4)),
      amount,
      description: isCoinMf
        ? `${isSell ? "Redeemed" : "Invested"} ${symbol}`
        : `${isSell ? "Sold" : "Bought"} ${Number(cleanUnits.toFixed(4))} ${symbol} (${exchange})`,
      referenceNumber: orderId || tradeId || null,
    });
  }

  return { detectedFormat, trades, skippedRows };
}
