"use client";

import { Gem, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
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
              <p className="text-xs font-medium text-text-muted">Financial net worth</p>
              <p className="font-mono text-[11px] tabular-nums text-text-muted">
                {accountCount} active {accountCount === 1 ? "account" : "accounts"}
              </p>
            </div>
          </div>
          <Badge variant="default" className="font-mono">
            {currency}
          </Badge>
        </div>

        <div className="my-4">
          <p className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-text-primary">
            {format(netWorth)}
          </p>
        </div>

        <div className="space-y-1.5 border-t border-border-subtle pt-3">
          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-text-muted">
            <span>Balance sheet mix</span>
            <span className="text-text-secondary">
              {assetRatio}% assets · {100 - assetRatio}% debt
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
            <span className="text-xs font-medium text-text-muted">Financial assets</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-success-subtle text-success">
              <TrendingUp className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-3">
            <p className="font-mono text-xl font-medium tracking-tight tabular-nums text-success">
              {format(totalAssets)}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">Liquid, deposits &amp; investments</p>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-muted">Liabilities</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-danger-subtle text-danger">
              <TrendingDown className="h-3.5 w-3.5" strokeWidth={1.75} />
            </span>
          </div>
          <div className="mt-3">
            <p className="font-mono text-xl font-medium tracking-tight tabular-nums text-danger">
              {format(totalLiabilities)}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">Credit cards &amp; loans</p>
          </div>
        </Card>

        {showPhysical && (
          <Card className="flex flex-col justify-between p-5 sm:col-span-2 xl:col-span-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-text-muted">Physical assets</span>
                <Badge variant="amber">Approx.</Badge>
              </div>
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <Gem className="h-3.5 w-3.5" strokeWidth={1.75} />
              </span>
            </div>
            <div className="mt-3">
              <p className="font-mono text-xl font-medium tracking-tight tabular-nums text-text-primary">
                {format(totalPhysicalAssets)}
              </p>
              <p className="mt-1 text-[11px] text-text-muted">
                {physicalAssetCount} {physicalAssetCount === 1 ? "asset" : "assets"} · separate from
                net worth
              </p>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
