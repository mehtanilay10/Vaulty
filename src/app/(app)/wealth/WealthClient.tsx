"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { WealthSummaryCard } from "@/components/wealth/WealthSummaryCard";
import { AccountList } from "@/components/wealth/AccountList";
import { WealthBreakdownChart } from "@/components/wealth/WealthBreakdownChart";
import { WealthInsights } from "@/components/wealth/WealthInsights";
import { PageHeader } from "@/components/shell/PageHeader";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import { formatCurrency, formatWealthAccountType, isPhysicalAssetType } from "@/lib/wealth";

const AccountFormModal = dynamic(
  () => import("@/components/wealth/AccountFormModal").then((mod) => mod.AccountFormModal),
  { ssr: false },
);
const AssetFormModal = dynamic(
  () => import("@/components/wealth/AssetFormModal").then((mod) => mod.AssetFormModal),
  { ssr: false },
);
const StatementImportClient = dynamic(
  () =>
    import("@/app/(app)/wealth/statements/import/StatementImportClient").then(
      (mod) => mod.StatementImportClient,
    ),
  { ssr: false },
);
const BrokerIntegrationBlade = dynamic(
  () =>
    import("@/components/wealth/BrokerIntegrationBlade").then((mod) => mod.BrokerIntegrationBlade),
  { ssr: false },
);
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Modal } from "@/components/ui/Modal";
import { Plus, ChevronRight, Wallet, PieChart, Upload, Mail, TrendingUp, Gem } from "lucide-react";
import type { WealthAccountDTO } from "@/types";
import Link from "next/link";

interface WealthClientProps {
  summary: {
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
    accountCount: number;
    totalPhysicalAssets?: number;
    physicalAssetCount?: number;
    currency?: string | null;
    currencyTotals: Array<{
      currency: string;
      totalAssets: number;
      totalLiabilities: number;
      netWorth: number;
      accountCount: number;
      totalPhysicalAssets?: number;
      physicalAssetCount?: number;
      byType: Array<{ type: string; amount: number; percentage: number }>;
      liabilityByType: Array<{ type: string; amount: number; percentage: number }>;
      physicalAssetByType?: Array<{ type: string; amount: number; percentage: number }>;
      byCategory: Array<{ category: string; amount: number; percentage: number }>;
    }>;
  };
  breakdown: {
    byType: Array<{ type: string; amount: number; percentage: number }>;
    liabilityByType: Array<{ type: string; amount: number; percentage: number }>;
    physicalAssetByType?: Array<{ type: string; amount: number; percentage: number }>;
    byCategory: Array<{ category: string; amount: number; percentage: number }>;
  };
  accounts: WealthAccountDTO[];
}

export function WealthClient({ summary, breakdown, accounts }: WealthClientProps) {
  const router = useRouter();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isAddAssetOpen, setIsAddAssetOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isBrokersOpen, setIsBrokersOpen] = useState(false);

  // Filter out USD as requested ("on wealth usd should not be visible")
  const visibleTotals = (summary.currencyTotals || []).filter((t) => t.currency !== "USD");
  const defaultCurrency =
    visibleTotals.find((t) => t.currency === "INR")?.currency ||
    visibleTotals[0]?.currency ||
    summary.currency ||
    "INR";

  const [selectedCurrency, setSelectedCurrency] = useState<string>(defaultCurrency);

  const activeTotal =
    visibleTotals.find((t) => t.currency === selectedCurrency) ||
    visibleTotals[0] ||
    summary.currencyTotals?.[0];

  const totalAssets = activeTotal?.totalAssets ?? summary.totalAssets;
  const totalLiabilities = activeTotal?.totalLiabilities ?? summary.totalLiabilities;
  const netWorth = activeTotal?.netWorth ?? summary.netWorth;
  const accountCount = activeTotal?.accountCount ?? summary.accountCount;
  const totalPhysicalAssets = activeTotal?.totalPhysicalAssets ?? summary.totalPhysicalAssets ?? 0;
  const assetBreakdown = activeTotal?.byType?.length ? activeTotal.byType : breakdown.byType;
  const liabilityBreakdown = activeTotal?.liabilityByType?.length
    ? activeTotal.liabilityByType
    : breakdown.liabilityByType;
  const physicalAssetBreakdown =
    activeTotal?.physicalAssetByType ?? breakdown.physicalAssetByType ?? [];
  const currentCurrency = activeTotal?.currency || selectedCurrency;

  const openAddAccount = () => setIsAddOpen(true);
  const openAddAsset = () => setIsAddAssetOpen(true);
  const handleSaved = () => router.refresh();

  const financialAccounts = accounts.filter((account) => !isPhysicalAssetType(account.type));
  const physicalAssets = accounts.filter((account) => isPhysicalAssetType(account.type));

  const snapshotAccounts = [
    ...financialAccounts.filter((account) => account.status === "ACTIVE").slice(0, 4),
    ...financialAccounts.filter((account) => account.status !== "ACTIVE"),
  ];
  const snapshotPhysicalAssets = [
    ...physicalAssets.filter((asset) => asset.status === "ACTIVE").slice(0, 4),
    ...physicalAssets.filter((asset) => asset.status !== "ACTIVE"),
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader title="Wealth Management" icon={<Wallet className="h-5 w-5" />} />

        <CommandBar
          farItems={
            visibleTotals.length > 1 ? (
              <div className="flex items-center gap-1 rounded-md border border-border-subtle bg-surface-muted/60 p-0.5">
                {visibleTotals.map((tot) => (
                  <button
                    key={tot.currency}
                    type="button"
                    onClick={() => setSelectedCurrency(tot.currency)}
                    className={cn(
                      "rounded px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors",
                      selectedCurrency === tot.currency
                        ? "bg-brand text-white font-semibold shadow-2xs"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    {tot.currency}
                    <span className="ml-1 opacity-75 text-[10px]">({tot.accountCount})</span>
                  </button>
                ))}
              </div>
            ) : undefined
          }
        >
          <CommandBarButton
            primary
            icon={<Plus className="h-3.5 w-3.5 text-white" />}
            onClick={openAddAccount}
          >
            Add account
          </CommandBarButton>
          <CommandBarButton icon={<Gem className="h-3.5 w-3.5" />} onClick={openAddAsset}>
            Add asset
          </CommandBarButton>
          <CommandBarButton
            icon={<Upload className="h-3.5 w-3.5" />}
            onClick={() => setIsImportOpen(true)}
          >
            Import statement
          </CommandBarButton>
          <CommandBarButton
            icon={<TrendingUp className="h-3.5 w-3.5" />}
            onClick={() => setIsBrokersOpen(true)}
          >
            Connect brokers
          </CommandBarButton>
          <CommandBarDivider />
          <CommandBarButton
            icon={<Mail className="h-3.5 w-3.5" />}
            item={{ key: "email-sync", label: "Sync email", href: "/email-sync" }}
          />
        </CommandBar>
      </div>

      <WealthSummaryCard
        totalAssets={totalAssets}
        totalLiabilities={totalLiabilities}
        netWorth={netWorth}
        accountCount={accountCount}
        currency={currentCurrency}
      />

      <section className="space-y-3">
        <SectionHeader
          icon={<PieChart className="h-4 w-4" />}
          title="Portfolio breakdown"
          description="How your assets and liabilities are distributed by account type."
        />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <WealthBreakdownChart
              title="Assets"
              items={assetBreakdown}
              currency={currentCurrency}
              emptyMessage="Add an asset account to see your asset breakdown"
            />
          </div>
          <WealthBreakdownChart
            title="Liabilities"
            tone="liability"
            compact
            items={liabilityBreakdown}
            currency={currentCurrency}
            emptyMessage="Add a credit card or loan to see your liability breakdown"
          />
        </div>
      </section>

      <section className="space-y-3">
        <SectionHeader
          icon={<TrendingUp className="h-4 w-4" />}
          title="Insights"
          description="Net worth trend, spending patterns, recurring payments, and investment returns."
        />
        <WealthInsights currency={currentCurrency} />
      </section>

      <section className="space-y-3">
        <SectionHeader
          icon={<Wallet className="h-4 w-4" />}
          title="Your accounts"
          description="Liquid & investment accounts contributing to your exact net worth."
          count={financialAccounts.length}
          action={
            <Link
              href="/wealth/accounts"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              View all
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
        <AccountList
          accounts={snapshotAccounts}
          onAdd={openAddAccount}
          emptyTitle="No financial accounts yet"
          emptyDescription="Add savings accounts, cards, mutual funds, stocks, deposits, or loans."
        />
      </section>

      <section className="space-y-3 border-t border-border-subtle pt-6">
        <SectionHeader
          icon={<Gem className="h-4 w-4" />}
          title="Fixed & physical assets"
          description="Estimated valuations for home, gold, silver, jewellery, and valuables — kept separate from account net worth."
          count={physicalAssets.length}
          action={
            <Link
              href="/wealth/accounts"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              Manage all
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        />

        {physicalAssetBreakdown.length > 0 && (
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="section-eyebrow">Estimated asset valuation</span>
                <Badge variant="default">Approximate</Badge>
              </div>
              <p className="font-mono text-xl font-medium tabular-nums text-text-primary">
                {formatCurrency(totalPhysicalAssets, currentCurrency)}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-border-subtle pt-3">
              {physicalAssetBreakdown.map((item) => (
                <div
                  key={item.type}
                  className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted/45 px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-text-secondary">
                    {formatWealthAccountType(item.type)}
                  </span>
                  <span className="font-mono font-medium tabular-nums text-text-primary">
                    {formatCurrency(item.amount, currentCurrency)}
                  </span>
                  <span className="font-mono text-[11px] text-text-muted">
                    ({item.percentage.toFixed(0)}%)
                  </span>
                </div>
              ))}
            </div>
          </Card>
        )}

        <AccountList
          accounts={snapshotPhysicalAssets}
          onAdd={openAddAsset}
          emptyTitle="No fixed or physical assets yet"
          emptyDescription="Track home, gold, silver, jewellery, vehicles, or collectibles separately from financial accounts."
          addLabel="Add asset"
          otherSectionLabel="Inactive & sold assets"
        />
      </section>

      {isAddOpen && (
        <AccountFormModal
          isOpen={isAddOpen}
          onClose={() => setIsAddOpen(false)}
          onSaved={handleSaved}
        />
      )}

      {isAddAssetOpen && (
        <AssetFormModal
          isOpen={isAddAssetOpen}
          onClose={() => setIsAddAssetOpen(false)}
          onSaved={handleSaved}
        />
      )}

      {isImportOpen && (
        <Modal
          open={isImportOpen}
          onClose={() => setIsImportOpen(false)}
          title="Import Bank Statement"
        >
          <StatementImportClient accounts={accounts} />
        </Modal>
      )}

      {isBrokersOpen && (
        <BrokerIntegrationBlade
          open={isBrokersOpen}
          onClose={() => setIsBrokersOpen(false)}
          onChanged={handleSaved}
        />
      )}
    </div>
  );
}
