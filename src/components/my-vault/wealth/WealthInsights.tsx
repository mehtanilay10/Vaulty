"use client";

import { CalendarClock, LineChart, Percent, PieChart, Repeat } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Tab, Tabs } from "@/components/ui/Tabs";
import { K, useTranslation } from "@/i18n";
import { formatCurrency, formatWealthAccountType } from "@/lib/wealth";

interface NetWorthPoint {
  month: string;
  label: string;
  netWorth: number;
}

interface AnalyticsResponse {
  netWorth: Array<{ currency: string; points: NetWorthPoint[] }>;
  spending: {
    currency: string;
    total: number;
    categories: Array<{ category: string; amount: number; count: number }>;
  };
  recurring: Array<{
    key: string;
    description: string;
    accountName: string;
    currency: string;
    averageAmount: number;
    occurrences: number;
    intervalDays: number;
    frequency: string;
    nextExpectedDate: string;
  }>;
  xirr: Array<{
    accountId: string;
    accountName: string;
    type: string;
    currency: string;
    xirrPercent: number;
  }>;
}

type InsightTabId = "netWorth" | "spending" | "recurring" | "xirr";

function NetWorthSparkline({ points, currency }: { points: NetWorthPoint[]; currency: string }) {
  const { t } = useTranslation();
  const { path, area, min, max } = useMemo(() => {
    if (points.length < 2) return { path: "", area: "", min: 0, max: 0 };
    const values = points.map((p) => p.netWorth);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const range = hi - lo || 1;
    const w = 100;
    const h = 36;
    const step = w / (points.length - 1);
    const coords = values.map((v, i) => {
      const x = i * step;
      const y = h - ((v - lo) / range) * (h - 4) - 2;
      return [x, y] as const;
    });
    const line = coords
      .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
      .join(" ");
    const fill = `${line} L${w},${h} L0,${h} Z`;
    return { path: line, area: fill, min: lo, max: hi };
  }, [points]);

  if (!path) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const delta = last.netWorth - first.netWorth;
  const deltaPct = first.netWorth !== 0 ? (delta / Math.abs(first.netWorth)) * 100 : 0;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="privacy-sensitive font-mono text-xl font-semibold tabular-nums text-text-primary">
          {formatCurrency(last.netWorth, currency)}
        </p>
        <Badge variant={delta >= 0 ? "success" : "danger"} className="privacy-sensitive">
          {delta >= 0 ? "+" : ""}
          {formatCurrency(delta, currency)} ({deltaPct >= 0 ? "+" : ""}
          {deltaPct.toFixed(1)}%)
        </Badge>
      </div>
      <svg
        viewBox="0 0 100 36"
        preserveAspectRatio="none"
        className="mt-3 h-28 w-full"
        role="img"
        aria-label={t(K.wealth.insights.netWorthAria, {
          min: formatCurrency(min, currency),
          max: formatCurrency(max, currency),
        })}
      >
        <defs>
          <linearGradient id="nw-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#nw-fill)" />
        <path
          d={path}
          fill="none"
          stroke="var(--color-brand)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="mt-1.5 flex justify-between font-mono text-[10.5px] text-text-muted">
        <span>{first.label}</span>
        <span>{last.label}</span>
      </div>
    </div>
  );
}

export function WealthInsights({
  currency,
  variant = "tabbed",
}: {
  currency: string;
  variant?: "tabbed" | "full";
}) {
  const { t, formatDate } = useTranslation();
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InsightTabId>("netWorth");

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setLoading(true);
      setError(null);
    });
    fetch(`/api/wealth/analytics?currency=${encodeURIComponent(currency)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(t(K.wealth.insights.loadError));
        return res.json() as Promise<AnalyticsResponse>;
      })
      .then((json) => {
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : t(K.wealth.insights.loadError));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currency, t]);

  const availableTabs = useMemo(() => {
    if (!data) return [] as Array<{ id: InsightTabId; label: string }>;
    const series =
      data.netWorth.find((s) => s.currency === currency) ??
      data.netWorth.find((s) => s.currency === data.spending.currency) ??
      data.netWorth[0];
    const recurring = data.recurring.filter((r) => r.currency === currency);
    const xirr = data.xirr.filter((x) => x.currency === currency);

    const tabs: Array<{ id: InsightTabId; label: string }> = [];
    if (series && series.points.length > 1)
      tabs.push({ id: "netWorth", label: t(K.wealth.insights.tabs.trend) });
    if (data.spending.categories.length > 0)
      tabs.push({ id: "spending", label: t(K.wealth.insights.tabs.spending) });
    if (recurring.length > 0)
      tabs.push({ id: "recurring", label: t(K.wealth.insights.tabs.recurring) });
    if (xirr.length > 0) tabs.push({ id: "xirr", label: t(K.wealth.insights.tabs.returns) });
    return tabs;
  }, [currency, data, t]);

  const resolvedTab = availableTabs.some((t) => t.id === activeTab)
    ? activeTab
    : (availableTabs[0]?.id ?? "netWorth");

  if (loading) {
    return (
      <Card className="flex h-full min-h-[14rem] items-center justify-center p-8">
        <LoadingSpinner className="h-5 w-5" />
      </Card>
    );
  }

  if (error || !data) {
    return (
      <Card className="flex h-full items-center justify-center p-6 text-sm text-text-muted">
        {error ?? t(K.wealth.insights.noInsights)}
      </Card>
    );
  }

  const series =
    data.netWorth.find((s) => s.currency === currency) ??
    data.netWorth.find((s) => s.currency === data.spending.currency) ??
    data.netWorth[0];
  const spendingCurrency = data.spending.currency || currency;
  const maxSpend = Math.max(...data.spending.categories.map((c) => c.amount), 1);
  const recurring = data.recurring.filter((r) => r.currency === currency);
  const xirr = data.xirr.filter((x) => x.currency === currency);

  if (availableTabs.length === 0) {
    return (
      <Card className="flex h-full flex-col justify-between p-5 sm:p-6">
        <div>
          <h3 className="text-base font-medium text-text-primary">{t(K.wealth.insights.title)}</h3>
          <p className="mt-0.5 text-xs text-text-muted">{t(K.wealth.insights.subtitle)}</p>
        </div>
        <div className="mt-4 flex min-h-[10rem] flex-1 items-center justify-center rounded-xl border border-dashed border-border-subtle bg-surface-muted/40 px-6 py-8">
          <p className="max-w-xs text-center text-sm text-text-muted">
            {t(K.wealth.insights.empty)}
          </p>
        </div>
      </Card>
    );
  }

  if (variant === "tabbed") {
    return (
      <Card className="flex h-full flex-col p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base font-medium text-text-primary">
              {t(K.wealth.insights.title)}
            </h3>
            <p className="mt-0.5 text-xs text-text-muted">
              {resolvedTab === "netWorth" && t(K.wealth.insights.desc.netWorth)}
              {resolvedTab === "spending" && t(K.wealth.insights.desc.spending)}
              {resolvedTab === "recurring" && t(K.wealth.insights.desc.recurring)}
              {resolvedTab === "xirr" && t(K.wealth.insights.desc.xirr)}
            </p>
          </div>
          {resolvedTab === "spending" && (
            <span className="privacy-sensitive font-mono text-sm font-semibold tabular-nums text-text-primary">
              {formatCurrency(data.spending.total, spendingCurrency)}
            </span>
          )}
          {resolvedTab === "netWorth" && series && (
            <Badge variant="default" className="font-mono">
              {series.currency}
            </Badge>
          )}
        </div>

        {availableTabs.length > 1 && (
          <Tabs className="mb-4">
            {availableTabs.map((tab) => (
              <Tab
                key={tab.id}
                value={tab.id}
                active={resolvedTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </Tab>
            ))}
          </Tabs>
        )}

        <div role="tabpanel" className="flex-1">
          {resolvedTab === "netWorth" && series && series.points.length > 1 && (
            <NetWorthSparkline points={series.points} currency={series.currency} />
          )}

          {resolvedTab === "spending" && data.spending.categories.length > 0 && (
            <div className="space-y-2.5">
              {data.spending.categories.slice(0, 6).map((cat) => (
                <div key={cat.category}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-text-secondary">{cat.category}</span>
                    <span className="privacy-sensitive font-mono tabular-nums text-text-primary">
                      {formatCurrency(cat.amount, spendingCurrency)}
                      <span className="ml-1 text-text-muted">({cat.count})</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full bg-brand/70"
                      style={{ width: `${(cat.amount / maxSpend) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {resolvedTab === "recurring" && recurring.length > 0 && (
            <div className="space-y-2">
              {recurring.slice(0, 5).map((r) => (
                <div
                  key={r.key}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-text-primary">
                      {r.description}
                    </p>
                    <p className="text-[11px] text-text-muted">
                      {r.accountName} · {r.frequency.toLowerCase()} ·{" "}
                      {t(K.wealth.insights.recurringNext, {
                        date: formatDate(r.nextExpectedDate),
                      })}
                    </p>
                  </div>
                  <span className="privacy-sensitive shrink-0 font-mono text-xs font-semibold tabular-nums text-text-primary">
                    {formatCurrency(r.averageAmount, r.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {resolvedTab === "xirr" && xirr.length > 0 && (
            <div className="space-y-2">
              {xirr.map((inv) => (
                <div
                  key={inv.accountId}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-text-primary">
                      {inv.accountName}
                    </p>
                    <p className="text-[11px] text-text-muted">
                      {formatWealthAccountType(inv.type)}
                    </p>
                  </div>
                  <Badge variant={inv.xirrPercent >= 0 ? "success" : "danger"}>
                    {inv.xirrPercent >= 0 ? "+" : ""}
                    {inv.xirrPercent.toFixed(1)}% p.a.
                  </Badge>
                </div>
              ))}
              <p className="flex items-center gap-1.5 pt-1 text-[11px] text-text-muted">
                <CalendarClock className="h-3 w-3" />
                {t(K.wealth.insights.xirrFootnote)}
              </p>
            </div>
          )}
        </div>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {series && series.points.length > 1 && (
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <LineChart className="h-4 w-4 text-brand" />
            <h3 className="text-sm font-semibold text-text-primary">
              {t(K.wealth.insights.desc.netWorth)}
            </h3>
            <Badge variant="default">{series.currency}</Badge>
          </div>
          <NetWorthSparkline points={series.points} currency={series.currency} />
        </Card>
      )}

      {data.spending.categories.length > 0 && (
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4 text-brand" />
              <h3 className="text-sm font-semibold text-text-primary">
                {t(K.wealth.insights.desc.spending)}
              </h3>
            </div>
            <span className="privacy-sensitive font-mono text-sm font-semibold tabular-nums text-text-primary">
              {formatCurrency(data.spending.total, spendingCurrency)}
            </span>
          </div>
          <div className="space-y-2">
            {data.spending.categories.map((cat) => (
              <div key={cat.category}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-text-secondary">{cat.category}</span>
                  <span className="privacy-sensitive font-mono tabular-nums text-text-primary">
                    {formatCurrency(cat.amount, spendingCurrency)}
                    <span className="ml-1 text-text-muted">({cat.count})</span>
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-muted">
                  <div
                    className="h-full rounded-full bg-brand/70"
                    style={{ width: `${(cat.amount / maxSpend) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {recurring.length > 0 && (
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <Repeat className="h-4 w-4 text-brand" />
            <h3 className="text-sm font-semibold text-text-primary">
              {t(K.wealth.insights.recurringTitle)}
            </h3>
          </div>
          <div className="space-y-2">
            {recurring.slice(0, 6).map((r) => (
              <div
                key={r.key}
                className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-text-primary">{r.description}</p>
                  <p className="text-[11px] text-text-muted">
                    {r.accountName} • {r.frequency.toLowerCase()} •{" "}
                    {t(K.wealth.insights.recurringNext, {
                      date: formatDate(r.nextExpectedDate),
                    })}
                  </p>
                </div>
                <span className="privacy-sensitive shrink-0 font-mono text-xs font-semibold tabular-nums text-text-primary">
                  {formatCurrency(r.averageAmount, r.currency)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {xirr.length > 0 && (
        <Card className="p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <Percent className="h-4 w-4 text-brand" />
            <h3 className="text-sm font-semibold text-text-primary">
              {t(K.wealth.insights.xirrTitle)}
            </h3>
          </div>
          <div className="space-y-2">
            {xirr.map((inv) => (
              <div
                key={inv.accountId}
                className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-text-primary">
                    {inv.accountName}
                  </p>
                  <p className="text-[11px] text-text-muted">{formatWealthAccountType(inv.type)}</p>
                </div>
                <Badge variant={inv.xirrPercent >= 0 ? "success" : "danger"}>
                  {inv.xirrPercent >= 0 ? "+" : ""}
                  {inv.xirrPercent.toFixed(1)}% p.a.
                </Badge>
              </div>
            ))}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-text-muted">
            <CalendarClock className="h-3 w-3" />
            {t(K.wealth.insights.xirrFootnoteAll)}
          </p>
        </Card>
      )}
    </div>
  );
}
