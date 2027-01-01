"use client";

import { Card } from "@/components/ui/Card";
import { K, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { formatCompactCurrency, formatCurrency, formatWealthAccountType } from "@/lib/wealth";

const ASSET_COLORS = [
  "#2563eb",
  "#1d4ed8",
  "#3b82f6",
  "#475569",
  "#64748b",
  "#0284c7",
  "#334155",
  "#94a3b8",
  "#1e40af",
  "#60a5fa",
  "#0369a1",
  "#cbd5e1",
];

const LIABILITY_COLORS = [
  "#dc2626",
  "#e11d48",
  "#b91c1c",
  "#64748b",
  "#475569",
  "#94a3b8",
  "#334155",
  "#f43f5e",
  "#9f1239",
  "#78716c",
  "#fda4af",
  "#a8a29e",
];

interface WealthBreakdownItem {
  type: string;
  amount: number;
  percentage: number;
}

function polarPoint(centerX: number, centerY: number, radius: number, angle: number) {
  return {
    x: centerX + radius * Math.cos(angle),
    y: centerY + radius * Math.sin(angle),
  };
}

export function WealthBreakdownChart({
  items,
  currency = "INR",
  title,
  tone = "asset",
  compact = false,
  emptyMessage,
  className,
}: {
  items: WealthBreakdownItem[];
  currency?: string;
  title: string;
  tone?: "asset" | "liability";
  compact?: boolean;
  emptyMessage: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const colors = tone === "liability" ? LIABILITY_COLORS : ASSET_COLORS;
  const chartItems = items
    .filter((item) => Number(item.amount) > 0)
    .sort((a, b) => b.amount - a.amount);
  const total = chartItems.reduce((sum, item) => sum + Number(item.amount), 0);
  const center = 80;
  const radius = 64;
  let cumulative = 0;

  return (
    <Card className={cn("flex flex-col p-5 sm:p-6", className)}>
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <div>
          <h3 className="text-base font-medium text-text-primary">{title}</h3>
          <p className="mt-0.5 text-xs text-text-muted">{t(K.wealth.chart.breakdownByType)}</p>
        </div>
        {compact && total > 0 && (
          <span className="privacy-sensitive font-mono text-sm font-medium tabular-nums text-text-primary">
            {formatCurrency(total, currency)}
          </span>
        )}
      </div>

      {total <= 0 ? (
        <div className="flex min-h-[12rem] flex-1 items-center justify-center rounded-xl border border-dashed border-border-subtle bg-surface-muted/40 px-6 py-8">
          <p className="max-w-xs text-center text-sm text-text-muted">{emptyMessage}</p>
        </div>
      ) : (
        <div
          className={
            compact
              ? "flex-1 space-y-3"
              : "grid grid-cols-1 items-center gap-6 sm:grid-cols-[minmax(0,12rem)_1fr]"
          }
        >
          {!compact && (
            <div className="relative mx-auto w-full max-w-[12rem]">
              <svg
                viewBox="0 0 160 160"
                role="img"
                aria-label={t(K.wealth.chart.ariaLabel, { title })}
                className="h-auto w-full"
              >
                {chartItems.length === 1 ? (
                  <circle cx={center} cy={center} r={radius} fill={colors[0]} />
                ) : (
                  chartItems.map((item, index) => {
                    const startAngle = (cumulative / total) * Math.PI * 2 - Math.PI / 2;
                    cumulative += Number(item.amount);
                    const endAngle = (cumulative / total) * Math.PI * 2 - Math.PI / 2;
                    const start = polarPoint(center, center, radius, startAngle);
                    const end = polarPoint(center, center, radius, endAngle);
                    const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;

                    return (
                      <path
                        key={item.type}
                        d={`M ${center} ${center} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y} Z`}
                        fill={colors[index % colors.length]}
                        stroke="var(--surface)"
                        strokeWidth="2"
                      />
                    );
                  })
                )}
                <circle cx={center} cy={center} r={38} fill="var(--surface)" />
                <text
                  x={center}
                  y={center - 5}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="8"
                  fontWeight="500"
                >
                  {tone === "liability"
                    ? t(K.wealth.chart.totalLiabilities)
                    : t(K.wealth.chart.totalAssets)}
                </text>
                <text
                  x={center}
                  y={center + 9}
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="10"
                  fontWeight="600"
                >
                  {formatCompactCurrency(total, currency)}
                </text>
              </svg>
            </div>
          )}

          <div className="space-y-2.5">
            {chartItems.map((item, index) => {
              const percentage = (Number(item.amount) / total) * 100;
              const swatchColor = colors[index % colors.length];

              return (
                <div key={item.type} className="space-y-1">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: swatchColor }}
                      />
                      <span className="truncate text-xs font-medium text-text-primary">
                        {formatWealthAccountType(item.type)}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-baseline gap-2.5 text-right font-mono tabular-nums">
                      <span className="privacy-sensitive text-xs font-medium text-text-primary">
                        {formatCurrency(item.amount, currency)}
                      </span>
                      <span className="w-11 text-[11px] text-text-muted">
                        {percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full transition-[width] duration-300"
                      style={{
                        width: `${Math.max(percentage, 2)}%`,
                        backgroundColor: swatchColor,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}
