"use client";

import { Gem, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { K, useTranslation } from "@/i18n";
import { formatCurrency } from "@/lib/wealth";

interface WealthSummaryCardProps {
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  accountCount: number;
  currency?: string;
  totalPhysicalAssets?: number;
  physicalAssetCount?: number;
}

export function WealthSummaryCard({
  totalAssets,
  totalLiabilities,
  netWorth,
  accountCount,
  currency = "INR",
  totalPhysicalAssets = 0,
  physicalAssetCount = 0,
}: WealthSummaryCardProps) {
  const { t } = useTranslation();
  const format = (amount: number) => formatCurrency(amount, currency);
  const grossVolume = Math.max(totalAssets + totalLiabilities, 0);
  const assetRatio = grossVolume > 0 ? Math.round((totalAssets / grossVolume) * 100) : 100;
  const showPhysical = physicalAssetCount > 0 || totalPhysicalAssets > 0;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Focal Net Worth Card */}
      <Card className="flex flex-col justify-between p-5 lg:col-span-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-brand/25 bg-brand-subtle text-brand">
              <Wallet className="h-4 w-4" strokeWidth={1.6} />
            </span>
            <div>
              <p className="text-xs font-medium text-text-muted">
                {t(K.wealth.summary.netWorthLabel)}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-text-muted">
                {accountCount === 1
                  ? t(K.wealth.summary.activeAccountsOne, { count: accountCount })
                  : t(K.wealth.summary.activeAccountsOther, { count: accountCount })}
              </p>
            </div>
          </div>
          <Badge variant="default" className="font-mono">
            {currency}
          </Badge>
        </div>

        <div className="my-4">
          <p className="privacy-sensitive font-mono text-3xl font-semibold tracking-tight tabular-nums text-text-primary">
            {format(netWorth)}
          </p>
        </div>

        <div className="space-y-1.5 border-t border-border-subtle pt-3">
          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-text-muted">
            <span>{t(K.wealth.summary.balanceSheetMix)}</span>
            <span className="text-text-secondary">
              {t(K.wealth.summary.mixRatio, {
                assets: assetRatio,
                debt: 100 - assetRatio,
              })}
            </span>
          </div>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="bg-success transition-[width] duration-300"
              style={{ width: `${grossVolume > 0 ? assetRatio : 0}%` }}
            />
            {grossVolume > 0 && 100 - assetRatio > 0 && (
              <div
                className="bg-danger transition-[width] duration-300"
                style={{ width: `${100 - assetRatio}%` }}
              />
            )}
          </div>
        </div>
      </Card>

      {/* Supporting Balance Pillars */}
      <div
        className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7 ${
          showPhysical ? "xl:grid-cols-3" : ""
        }`}
      >
        <Card className="flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-muted">
              {t(K.wealth.summary.financialAssets)}
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-success-subtle text-success">
              <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-3">
            <p className="privacy-sensitive font-mono text-xl font-medium tracking-tight tabular-nums text-success">
              {format(totalAssets)}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">{t(K.wealth.summary.assetsHint)}</p>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-muted">
              {t(K.wealth.summary.liabilitiesLabel)}
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-danger-subtle text-danger">
              <TrendingDown className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-3">
            <p className="privacy-sensitive font-mono text-xl font-medium tracking-tight tabular-nums text-danger">
              {format(totalLiabilities)}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              {t(K.wealth.summary.liabilitiesHint)}
            </p>
          </div>
        </Card>

        {showPhysical && (
          <Card className="flex flex-col justify-between p-5 sm:col-span-2 xl:col-span-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-text-muted">
                  {t(K.wealth.summary.physicalAssets)}
                </span>
                <Badge variant="amber">{t(K.wealth.summary.approx)}</Badge>
              </div>
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Gem className="h-3.5 w-3.5" strokeWidth={1.75} />
              </span>
            </div>
            <div className="mt-3">
              <p className="privacy-sensitive font-mono text-xl font-medium tracking-tight tabular-nums text-text-primary">
                {format(totalPhysicalAssets)}
              </p>
              <p className="mt-1 text-[11px] text-text-muted">
                {physicalAssetCount === 1
                  ? t(K.wealth.summary.physicalCountOne, { count: physicalAssetCount })
                  : t(K.wealth.summary.physicalCountOther, { count: physicalAssetCount })}
              </p>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
