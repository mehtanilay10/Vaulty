"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WealthSummaryCard } from "@/components/my-vault/wealth/WealthSummaryCard";
import { WealthSubNav } from "@/components/my-vault/wealth/WealthSubNav";
import { AccountList } from "@/components/my-vault/wealth/AccountList";
import { AssetList } from "@/components/my-vault/wealth/AssetList";
import { WealthBreakdownChart } from "@/components/my-vault/wealth/WealthBreakdownChart";
import { WealthInsights } from "@/components/my-vault/wealth/WealthInsights";
import { PageHeader } from "@/components/shell/PageHeader";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";
import {
  FINANCIAL_GROUP_ORDER,
  formatCurrency,
  formatWealthAccountType,
  getWealthAccountGroup,
  isFinancialAccountOnlyType,
  isLiabilityType,
  isPhysicalAssetType,
  WEALTH_GROUP_LABELS,
  type WealthAccountGroupId,
} from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";
import {
  ArrowRightLeft,
  ChevronRight,
  CreditCard,
  Gem,
  LayoutGrid,
  List,
  Mail,
  PieChart,
  Plus,
  TrendingUp,
  Upload,
  Wallet,
} from "lucide-react";

const AccountFormModal = dynamic(
  () => import("@/components/my-vault/wealth/AccountFormModal").then((mod) => mod.AccountFormModal),
  { ssr: false },
);
const AssetFormModal = dynamic(
  () => import("@/components/my-vault/wealth/AssetFormModal").then((mod) => mod.AssetFormModal),
  { ssr: false },
);
const StatementImportClient = dynamic(
  () =>
    import("@/app/(app)/my-vault/wealth/statements/import/StatementImportClient").then(
      (mod) => mod.StatementImportClient,
    ),
  { ssr: false },
);
const BrokerIntegrationBlade = dynamic(
  () =>
    import("@/components/my-vault/wealth/BrokerIntegrationBlade").then(
      (mod) => mod.BrokerIntegrationBlade,
    ),
  { ssr: false },
);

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

const ACCOUNT_ONLY_GROUP_ORDER: readonly WealthAccountGroupId[] = FINANCIAL_GROUP_ORDER.filter(
  (id) => id !== "CREDIT_LOANS",
);

export function WealthClient({ summary, breakdown, accounts }: WealthClientProps) {
  const router = useRouter();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isAddAssetOpen, setIsAddAssetOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isBrokersOpen, setIsBrokersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [accountGroupFilter, setAccountGroupFilter] = useState<"ALL" | WealthAccountGroupId>("ALL");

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
  const physicalAssetCount = activeTotal?.physicalAssetCount ?? summary.physicalAssetCount ?? 0;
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

  const activeAccountsOnly = useMemo(
    () =>
      accounts.filter(
        (account) => isFinancialAccountOnlyType(account.type) && account.status === "ACTIVE",
      ),
    [accounts],
  );
  const activeLiabilities = useMemo(
    () =>
      accounts.filter((account) => isLiabilityType(account.type) && account.status === "ACTIVE"),
    [accounts],
  );
  const activePhysicalAssets = useMemo(
    () =>
      accounts.filter(
        (account) => isPhysicalAssetType(account.type) && account.status === "ACTIVE",
      ),
    [accounts],
  );

  const availableAccountGroups = useMemo(() => {
    const counts = new Map<WealthAccountGroupId, number>();
    for (const acc of activeAccountsOnly) {
      const grp = getWealthAccountGroup(acc.type);
      counts.set(grp, (counts.get(grp) || 0) + 1);
    }
    return ACCOUNT_ONLY_GROUP_ORDER.filter((id) => (counts.get(id) ?? 0) > 0).map((id) => ({
      id,
      label: WEALTH_GROUP_LABELS[id],
      count: counts.get(id)!,
    }));
  }, [activeAccountsOnly]);

  const snapshotAccounts = useMemo(() => {
    const list =
      accountGroupFilter === "ALL"
        ? activeAccountsOnly
        : activeAccountsOnly.filter(
            (acc) => getWealthAccountGroup(acc.type) === accountGroupFilter,
          );
    return list.slice(0, 4);
  }, [accountGroupFilter, activeAccountsOnly]);

  const snapshotLiabilities = activeLiabilities.slice(0, 4);
  const snapshotPhysicalAssets = activePhysicalAssets.slice(0, 4);

  const viewToggle = (
    <div
      role="group"
      aria-label="Wealth layout view mode"
      className="inline-flex items-center rounded-lg border border-border-subtle bg-surface-muted/60 p-0.5"
    >
      <button
        type="button"
        onClick={() => setViewMode("grid")}
        aria-pressed={viewMode === "grid"}
        title="Grid view"
        className={cn(
          "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
          viewMode === "grid"
            ? "bg-surface text-text-primary shadow-2xs"
            : "text-text-muted hover:text-text-primary",
        )}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Grid</span>
      </button>
      <button
        type="button"
        onClick={() => setViewMode("list")}
        aria-pressed={viewMode === "list"}
        title="List view"
        className={cn(
          "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
          viewMode === "list"
            ? "bg-surface text-text-primary shadow-2xs"
            : "text-text-muted hover:text-text-primary",
        )}
      >
        <List className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">List</span>
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader title="Wealth Overview" icon={<Wallet className="h-5 w-5" />} />
        <WealthSubNav />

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
                        ? "bg-brand font-semibold text-white shadow-2xs"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    {tot.currency}
                    <span className="ml-1 text-[10px] opacity-75">({tot.accountCount})</span>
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
            icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
            item={{
              key: "transactions",
              label: "Transactions",
              href: "/my-vault/wealth/transactions",
            }}
          />
          <CommandBarButton
            icon={<Mail className="h-3.5 w-3.5" />}
            item={{ key: "email-sync", label: "Sync email", href: "/connections/email-sync" }}
          />
        </CommandBar>
      </div>

      {/* 1. Asymmetric Balance Sheet Hero */}
      <WealthSummaryCard
        totalAssets={totalAssets}
        totalLiabilities={totalLiabilities}
        netWorth={netWorth}
        accountCount={accountCount}
        currency={currentCurrency}
        totalPhysicalAssets={totalPhysicalAssets}
        physicalAssetCount={physicalAssetCount}
      />

      {/* 2. Portfolio Allocation & Tabbed Analytics */}
      <section className="space-y-3">
        <SectionHeader
          icon={<PieChart className="h-4 w-4" />}
          title="Portfolio & insights"
          description="Asset allocation, credit liabilities, cashflow trends, and investment returns."
        />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-7">
            <WealthBreakdownChart
              title="Accounts allocation"
              items={assetBreakdown}
              currency={currentCurrency}
              emptyMessage="Add an asset account to see your account breakdown"
              className={liabilityBreakdown.length === 0 ? "h-full" : undefined}
            />
            {liabilityBreakdown.length > 0 && (
              <WealthBreakdownChart
                title="Liabilities"
                tone="liability"
                compact
                items={liabilityBreakdown}
                currency={currentCurrency}
                emptyMessage="Add a credit card or loan to see your liability breakdown"
              />
            )}
          </div>
          <div className="xl:col-span-5">
            <WealthInsights currency={currentCurrency} variant="tabbed" />
          </div>
        </div>
      </section>

      {/* 3. Accounts (Liquid, Deposits & Investments) */}
      <section className="space-y-3">
        <SectionHeader
          icon={<Wallet className="h-4 w-4" />}
          title="Accounts"
          description="Active banking, deposits, and investment accounts."
          count={activeAccountsOnly.length}
          action={
            <div className="flex items-center gap-3">
              {(activeAccountsOnly.length > 0 ||
                activeLiabilities.length > 0 ||
                activePhysicalAssets.length > 0) &&
                viewToggle}
              <Link
                href="/my-vault/wealth/accounts?tab=accounts"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                View all
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          }
        />

        {availableAccountGroups.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAccountGroupFilter("ALL")}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                accountGroupFilter === "ALL"
                  ? "border-brand/30 bg-brand-subtle text-brand"
                  : "border-border-subtle bg-surface text-text-muted hover:text-text-primary",
              )}
            >
              All ({activeAccountsOnly.length})
            </button>
            {availableAccountGroups.map((grp) => (
              <button
                key={grp.id}
                type="button"
                onClick={() => setAccountGroupFilter(grp.id)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                  accountGroupFilter === grp.id
                    ? "border-brand/30 bg-brand-subtle text-brand"
                    : "border-border-subtle bg-surface text-text-muted hover:text-text-primary",
                )}
              >
                {grp.label} ({grp.count})
              </button>
            ))}
          </div>
        )}

        <AccountList
          accounts={snapshotAccounts}
          viewMode={viewMode}
          onAdd={openAddAccount}
          emptyTitle="No accounts yet"
          emptyDescription="Add savings accounts, mutual funds, stocks, PPF, or deposits."
        />
      </section>

      {/* 4. Liabilities (Credit Cards & Loans) */}
      <section className="space-y-3 border-t border-border-subtle pt-6">
        <SectionHeader
          icon={<CreditCard className="h-4 w-4 text-danger" />}
          title="Liabilities"
          description="Active credit cards and loans tracked against your balance sheet."
          count={activeLiabilities.length}
          action={
            <div className="flex items-center gap-3">
              {totalLiabilities > 0 && (
                <Badge variant="danger" className="font-mono tabular-nums">
                  {formatCurrency(totalLiabilities, currentCurrency)}
                </Badge>
              )}
              <Link
                href="/my-vault/wealth/accounts?tab=liabilities"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                Manage liabilities
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          }
        />

        <AccountList
          accounts={snapshotLiabilities}
          viewMode={viewMode}
          onAdd={openAddAccount}
          emptyTitle="No active liabilities"
          emptyDescription="Add credit cards or loans to track balances, credit limits, and payment due dates."
          addLabel="Add credit card or loan"
        />
      </section>

      {/* 5. Assets (Fixed & Physical Assets) */}
      <section className="space-y-3 border-t border-border-subtle pt-6">
        <SectionHeader
          icon={<Gem className="h-4 w-4" />}
          title="Assets"
          description="Estimated valuations for home, gold, silver, jewellery, and valuables — kept separate from account net worth."
          count={activePhysicalAssets.length}
          action={
            <Link
              href="/my-vault/wealth/assets"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              Manage assets
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          }
        />

        {physicalAssetBreakdown.length > 0 && (
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="section-eyebrow">Estimated asset valuation</span>
                <Badge variant="amber">Approximate</Badge>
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

        <AssetList assets={snapshotPhysicalAssets} viewMode={viewMode} onAdd={openAddAsset} />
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
