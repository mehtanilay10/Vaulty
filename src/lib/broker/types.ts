export type BrokerProviderType = "ZERODHA" | "UPSTOX";
export type BrokerAuthModeType = "OAUTH_DAILY" | "ANALYTICS_TOKEN";
export type BrokerAssetClassType = "EQUITY" | "MUTUAL_FUND";

export interface NormalizedBrokerHolding {
  assetClass: BrokerAssetClassType;
  symbol: string;
  isin: string | null;
  exchange: string;
  instrumentName: string;
  folio: string | null;
  quantity: number;
  t1Quantity: number;
  averagePrice: number;
  lastPrice: number;
  investedValue: number;
  currentValue: number;
  pnl: number;
  dayChange: number | null;
  dayChangePct: number | null;
}

export interface NormalizedBrokerTrade {
  externalTradeId: string;
  brokerSource: string;
  assetClass: BrokerAssetClassType;
  type: "PURCHASE" | "SALE";
  date: Date;
  symbol: string;
  isin: string | null;
  exchange: string;
  units: number;
  price: number;
  amount: number;
  description: string;
  referenceNumber: string | null;
}

export interface BrokerSyncSummary {
  equityHoldingsCount: number;
  mfHoldingsCount: number;
  equityPortfolioValue: number;
  mfPortfolioValue: number;
  tradesImported: number;
  tradesSkippedDuplicate: number;
  syncedAt: string;
}

export class BrokerAuthExpiredError extends Error {
  constructor(
    public readonly provider: BrokerProviderType,
    message = "Broker session has expired. Please reconnect to refresh your access token.",
  ) {
    super(message);
    this.name = "BrokerAuthExpiredError";
  }
}

export class BrokerApiError extends Error {
  constructor(
    public readonly provider: BrokerProviderType,
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "BrokerApiError";
  }
}
