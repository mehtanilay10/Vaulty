-- CreateEnum
CREATE TYPE "BrokerProvider" AS ENUM ('ZERODHA', 'UPSTOX');

-- CreateEnum
CREATE TYPE "BrokerAuthMode" AS ENUM ('OAUTH_DAILY', 'ANALYTICS_TOKEN');

-- CreateEnum
CREATE TYPE "BrokerConnectionStatus" AS ENUM ('CONNECTED', 'RECONNECT_REQUIRED', 'DISCONNECTED');

-- CreateEnum
CREATE TYPE "BrokerAssetClass" AS ENUM ('EQUITY', 'MUTUAL_FUND');

-- AlterTable
ALTER TABLE "WealthAccount" ADD COLUMN     "holdingsLastSyncedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "WealthTransaction" ADD COLUMN     "brokerSource" VARCHAR(24),
ADD COLUMN     "externalTradeId" VARCHAR(120);

-- CreateTable
CREATE TABLE "BrokerConnection" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "provider" "BrokerProvider" NOT NULL,
    "authMode" "BrokerAuthMode" NOT NULL DEFAULT 'OAUTH_DAILY',
    "status" "BrokerConnectionStatus" NOT NULL DEFAULT 'DISCONNECTED',
    "brokerUserId" VARCHAR(64),
    "brokerUserName" VARCHAR(120),
    "apiKeyEncrypted" TEXT,
    "apiSecretEncrypted" TEXT,
    "accessTokenEncrypted" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "syncStocks" BOOLEAN NOT NULL DEFAULT true,
    "syncMutualFunds" BOOLEAN NOT NULL DEFAULT true,
    "stockAccountId" TEXT,
    "mfAccountId" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "lastTradeSyncedAt" TIMESTAMP(3),
    "historicalBackfilledAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "lastSyncSummary" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrokerConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrokerHolding" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "assetClass" "BrokerAssetClass" NOT NULL,
    "symbol" VARCHAR(80) NOT NULL,
    "isin" VARCHAR(32),
    "exchange" VARCHAR(24) NOT NULL DEFAULT '',
    "instrumentName" VARCHAR(240) NOT NULL,
    "folio" VARCHAR(64),
    "quantity" DECIMAL(18,4) NOT NULL,
    "t1Quantity" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "averagePrice" DECIMAL(18,4) NOT NULL,
    "lastPrice" DECIMAL(18,4) NOT NULL,
    "investedValue" DECIMAL(18,2) NOT NULL,
    "currentValue" DECIMAL(18,2) NOT NULL,
    "pnl" DECIMAL(18,2) NOT NULL,
    "dayChange" DECIMAL(18,2),
    "dayChangePct" DECIMAL(8,4),
    "lastSyncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrokerHolding_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BrokerConnection_ownerId_idx" ON "BrokerConnection"("ownerId");

-- CreateIndex
CREATE INDEX "BrokerConnection_ownerId_provider_idx" ON "BrokerConnection"("ownerId", "provider");

-- CreateIndex
CREATE INDEX "BrokerConnection_status_idx" ON "BrokerConnection"("status");

-- CreateIndex
CREATE INDEX "BrokerConnection_stockAccountId_idx" ON "BrokerConnection"("stockAccountId");

-- CreateIndex
CREATE INDEX "BrokerConnection_mfAccountId_idx" ON "BrokerConnection"("mfAccountId");

-- CreateIndex
CREATE INDEX "BrokerHolding_accountId_idx" ON "BrokerHolding"("accountId");

-- CreateIndex
CREATE INDEX "BrokerHolding_connectionId_idx" ON "BrokerHolding"("connectionId");

-- CreateIndex
CREATE INDEX "BrokerHolding_isin_idx" ON "BrokerHolding"("isin");

-- CreateIndex
CREATE UNIQUE INDEX "BrokerHolding_accountId_connectionId_assetClass_symbol_exch_key" ON "BrokerHolding"("accountId", "connectionId", "assetClass", "symbol", "exchange");

-- CreateIndex
CREATE UNIQUE INDEX "WealthTransaction_accountId_externalTradeId_key" ON "WealthTransaction"("accountId", "externalTradeId");

-- AddForeignKey
ALTER TABLE "BrokerConnection" ADD CONSTRAINT "BrokerConnection_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerConnection" ADD CONSTRAINT "BrokerConnection_stockAccountId_fkey" FOREIGN KEY ("stockAccountId") REFERENCES "WealthAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerConnection" ADD CONSTRAINT "BrokerConnection_mfAccountId_fkey" FOREIGN KEY ("mfAccountId") REFERENCES "WealthAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerHolding" ADD CONSTRAINT "BrokerHolding_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "WealthAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrokerHolding" ADD CONSTRAINT "BrokerHolding_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "BrokerConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

