"use client";

import {
  ArrowRightLeft,
  CheckSquare,
  CreditCard,
  GitMerge,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Search,
  Square,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useDeferredValue, useMemo, useState } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { AccountList } from "@/components/my-vault/wealth/AccountList";
import { WealthSubNav } from "@/components/my-vault/wealth/WealthSubNav";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Tab, Tabs } from "@/components/ui/Tabs";
import { K, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import {
  calculateWealthSummary,
  formatCurrency,
  formatWealthAccountType,
  isFinancialAccountOnlyType,
  isLiabilityType,
  isPhysicalAssetType,
  normalizeWealthAccountType,
} from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";

const AccountFormModal = dynamic(
  () => import("@/components/my-vault/wealth/AccountFormModal").then((mod) => mod.AccountFormModal),
  { ssr: false },
);
const AssetFormModal = dynamic(
  () => import("@/components/my-vault/wealth/AssetFormModal").then((mod) => mod.AssetFormModal),
  { ssr: false },
);
const MergeAccountModal = dynamic(
  () =>
    import("@/components/my-vault/wealth/MergeAccountModal").then((mod) => mod.MergeAccountModal),
  { ssr: false },
);
const BulkDeleteAccountModal = dynamic(
  () =>
    import("@/components/my-vault/wealth/BulkDeleteAccountModal").then(
      (mod) => mod.BulkDeleteAccountModal,
    ),
  { ssr: false },
);

interface AccountsClientProps {
  accounts: WealthAccountDTO[];
}

type ScopeTab = "ALL" | "ACCOUNTS" | "LIABILITIES";
type StatusFilter = "ALL" | "ACTIVE" | "OTHER";

function getSearchText(account: WealthAccountDTO): string {
  return [
    account.name,
    account.provider,
    account.bankName,
    account.branchName,
    account.accountNumber,
    account.type.replace(/_/g, " "),
    account.category,
    account.currency,
    account.status,
    account.notes,
    account.broker,
    account.loanType,
    account.tags?.join(" "),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function AccountsClient({ accounts }: AccountsClientProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const demo = useDemo();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();
  const [prevSearchParamsKey, setPrevSearchParamsKey] = useState(searchParamsKey);
  const [isAddOpen, setIsAddOpen] = useState(
    () => searchParams.get("action") === "new" && searchParams.get("kind") !== "asset",
  );
  const [isAddAssetOpen, setIsAddAssetOpen] = useState(
    () => searchParams.get("action") === "new" && searchParams.get("kind") === "asset",
  );
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const [scopeTab, setScopeTab] = useState<ScopeTab>(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam === "liabilities") return "LIABILITIES";
    if (tabParam === "accounts" || tabParam === "financial") return "ACCOUNTS";
    return "ALL";
  });
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [groupByCategory, setGroupByCategory] = useState(true);

  // Merge / Delete selection mode state
  const [mergeMode, setMergeMode] = useState(false);
  const [deleteMode, setDeleteMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const openAddAccount = () => setIsAddOpen(true);

  if (searchParamsKey !== prevSearchParamsKey) {
    setPrevSearchParamsKey(searchParamsKey);
    const tabParam = searchParams.get("tab");
    if (tabParam === "liabilities") {
      setScopeTab("LIABILITIES");
      setSelectedType("ALL");
    } else if (tabParam === "accounts" || tabParam === "financial") {
      setScopeTab("ACCOUNTS");
      setSelectedType("ALL");
    }

    if (searchParams.get("action") === "new") {
      if (searchParams.get("kind") === "asset") {
        setIsAddAssetOpen(true);
      } else {
        setIsAddOpen(true);
      }
    }
  }

  // Exclude physical assets from the Accounts & Liabilities ledger page (they have `/my-vault/wealth/assets`)
  const nonPhysicalAccounts = useMemo(
    () => accounts.filter((a) => !isPhysicalAssetType(a.type)),
    [accounts],
  );
  const accountsOnlyAll = useMemo(
    () => nonPhysicalAccounts.filter((a) => isFinancialAccountOnlyType(a.type)),
    [nonPhysicalAccounts],
  );
  const liabilitiesAll = useMemo(
    () => nonPhysicalAccounts.filter((a) => isLiabilityType(a.type)),
    [nonPhysicalAccounts],
  );

  const activeSummary = useMemo(() => {
    const activeEntries = nonPhysicalAccounts.filter((a) => a.status === "ACTIVE");
    const result = calculateWealthSummary(activeEntries);
    return result.summary.currencyTotals.filter((t) => t.currency !== "USD");
  }, [nonPhysicalAccounts]);

  const scopedAccounts = useMemo(() => {
    if (scopeTab === "ACCOUNTS") return accountsOnlyAll;
    if (scopeTab === "LIABILITIES") return liabilitiesAll;
    return nonPhysicalAccounts;
  }, [accountsOnlyAll, liabilitiesAll, nonPhysicalAccounts, scopeTab]);

  const availableTypeChips = useMemo(() => {
    const map = new Map<string, number>();
    for (const acc of scopedAccounts) {
      const normalized = normalizeWealthAccountType(acc.type);
      map.set(normalized, (map.get(normalized) || 0) + 1);
    }
    return [...map.entries()].map(([type, count]) => ({
      type,
      label: formatWealthAccountType(type),
      count,
    }));
  }, [scopedAccounts]);

  const filteredAccounts = useMemo(() => {
    let result = scopedAccounts;

    if (selectedType !== "ALL") {
      result = result.filter((a) => normalizeWealthAccountType(a.type) === selectedType);
    }
    if (statusFilter === "ACTIVE") {
      result = result.filter((a) => a.status === "ACTIVE");
    } else if (statusFilter === "OTHER") {
      result = result.filter((a) => a.status !== "ACTIVE");
    }

    const normalizedQuery = deferredQuery.trim().toLowerCase();
    if (!normalizedQuery) return result;
    return result.filter((account) => getSearchText(account).includes(normalizedQuery));
  }, [deferredQuery, scopedAccounts, selectedType, statusFilter]);

  const hasQuery = query.trim().length > 0;
  const hasFilters = hasQuery || selectedType !== "ALL" || statusFilter !== "ALL";

  const filteredAccountsOnly = useMemo(
    () => filteredAccounts.filter((account) => isFinancialAccountOnlyType(account.type)),
    [filteredAccounts],
  );
  const filteredLiabilities = useMemo(
    () => filteredAccounts.filter((account) => isLiabilityType(account.type)),
    [filteredAccounts],
  );

  const handleScopeChange = (nextScope: ScopeTab) => {
    setScopeTab(nextScope);
    setSelectedType("ALL");
  };

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectAll = () => {
    if (selectedIds.size === filteredAccounts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredAccounts.map((a) => a.id)));
    }
  };

  const handleExitMergeMode = () => {
    setMergeMode(false);
    setSelectedIds(new Set());
  };

  const handleExitDeleteMode = () => {
    setDeleteMode(false);
    setSelectedIds(new Set());
  };

  const resetAllFilters = () => {
    setQuery("");
    setSelectedType("ALL");
    setStatusFilter("ALL");
  };

  const selectedAccounts = nonPhysicalAccounts.filter((a) => selectedIds.has(a.id));
  const allSelected = filteredAccounts.length > 0 && selectedIds.size === filteredAccounts.length;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <PageHeader title={t(K.wealth.accountsPage.title)} icon={<Wallet className="h-5 w-5" />} />
        <WealthSubNav />

        <CommandBar
          farItems={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGroupByCategory((prev) => !prev)}
                aria-pressed={groupByCategory}
                title={t(K.wealth.accountsPage.groupByTitle)}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors",
                  groupByCategory
                    ? "border-brand/30 bg-brand-subtle text-brand"
                    : "border-border-subtle bg-surface-muted/50 text-text-muted hover:text-text-primary",
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t(K.wealth.accountsPage.groupBy)}</span>
              </button>

              <div
                role="group"
                aria-label={t(K.wealth.accountsPage.layoutAria)}
                className="inline-flex items-center rounded-md border border-border-subtle bg-surface-muted/60 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-pressed={viewMode === "grid"}
                  title={t(K.wealth.accountsPage.gridView)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                    viewMode === "grid"
                      ? "bg-surface text-text-primary shadow-2xs"
                      : "text-text-muted hover:text-text-primary",
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t(K.wealth.accountsPage.gridView)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-pressed={viewMode === "list"}
                  title={t(K.wealth.accountsPage.listView)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                    viewMode === "list"
                      ? "bg-surface text-text-primary shadow-2xs"
                      : "text-text-muted hover:text-text-primary",
                  )}
                >
                  <List className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t(K.wealth.accountsPage.listView)}</span>
                </button>
              </div>
            </div>
          }
        >
          {mergeMode || deleteMode ? (
            <CommandBarButton
              icon={<X className="h-3.5 w-3.5" />}
              onClick={mergeMode ? handleExitMergeMode : handleExitDeleteMode}
            >
              {mergeMode
                ? t(K.wealth.accountsPage.cancelMerge)
                : t(K.wealth.accountsPage.cancelDelete)}
            </CommandBarButton>
          ) : (
            <>
              <CommandBarButton
                primary
                icon={<Plus className="h-3.5 w-3.5 text-white" />}
                onClick={openAddAccount}
              >
                {t(K.wealth.accountsPage.addAccount)}
              </CommandBarButton>
              {nonPhysicalAccounts.length >= 2 && (
                <CommandBarButton
                  icon={<GitMerge className="h-3.5 w-3.5" />}
                  onClick={() => setMergeMode(true)}
                >
                  {t(K.wealth.accountsPage.merge)}
                </CommandBarButton>
              )}
              <CommandBarDivider />
              <CommandBarButton
                icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                item={{
                  key: "transactions",
                  label: t(K.nav.transactions),
                  href: "/my-vault/wealth/transactions",
                }}
              />
              {nonPhysicalAccounts.length >= 1 && (
                <>
                  <CommandBarDivider />
                  <CommandBarButton
                    danger
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteMode(true)}
                  >
                    Delete
                  </CommandBarButton>
                </>
              )}
            </>
          )}
        </CommandBar>
      </div>

      {/* Compact Active Totals Strip */}
      {activeSummary.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {activeSummary.slice(0, 1).map((tot) => (
            <div key={tot.currency} className="contents">
              <Card className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-[11px] font-medium text-text-muted">
                    {t(K.wealth.accountsPage.activeAccounts)}
                  </p>
                  <p className="privacy-sensitive mt-0.5 font-mono text-base font-semibold tabular-nums text-success">
                    {formatCurrency(tot.totalAssets, tot.currency)}
                  </p>
                </div>
                <Badge variant="default" className="font-mono">
                  {tot.currency}
                </Badge>
              </Card>
              <Card className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-[11px] font-medium text-text-muted">
                    {t(K.wealth.accountsPage.activeLiabilities)}
                  </p>
                  <p className="privacy-sensitive mt-0.5 font-mono text-base font-semibold tabular-nums text-danger">
                    {formatCurrency(tot.totalLiabilities, tot.currency)}
                  </p>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-text-muted">
                  {t(K.wealth.accountsPage.activeCount, {
                    count: liabilitiesAll.filter((l) => l.status === "ACTIVE").length,
                  })}
                </span>
              </Card>
              <Card className="flex items-center justify-between px-4 py-3">
                <div>
                  <p className="text-[11px] font-medium text-text-muted">
                    {t(K.wealth.accountsPage.netAccountBalance)}
                  </p>
                  <p className="privacy-sensitive mt-0.5 font-mono text-base font-semibold tabular-nums text-text-primary">
                    {formatCurrency(tot.netWorth, tot.currency)}
                  </p>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-text-muted">
                  {t(K.wealth.accountsPage.totalCount, { count: tot.accountCount })}
                </span>
              </Card>
            </div>
          ))}
        </div>
      )}

      {/* Merge mode banner */}
      {mergeMode && (
        <div className="flex flex-col gap-3 rounded-xl border border-brand/20 bg-brand-subtle/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <GitMerge className="h-4 w-4 shrink-0 text-brand" />
            <div>
              <p className="text-[13px] font-medium text-text-primary">
                {t(K.wealth.accountsPage.mergeTitle)}
              </p>
              <p className="text-[12px] text-text-muted">
                {selectedIds.size === 0
                  ? t(K.wealth.accountsPage.mergeHintEmpty)
                  : t(K.wealth.accountsPage.mergeHintSelected, { count: selectedIds.size })}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleSelectAll}>
              {allSelected ? (
                <>
                  <CheckSquare className="h-3.5 w-3.5" /> {t(K.common.deselectAll)}
                </>
              ) : (
                <>
                  <Square className="h-3.5 w-3.5" /> {t(K.common.selectAll)}
                </>
              )}
            </Button>
            <Button
              size="sm"
              onClick={() => setIsMergeModalOpen(true)}
              disabled={selectedIds.size < 1}
            >
              <GitMerge className="h-3.5 w-3.5" />
              {t(K.wealth.accountsPage.merge)}
              {selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
            </Button>
          </div>
        </div>
      )}

      {/* Delete mode banner */}
      {deleteMode && (
        <div className="flex flex-col gap-3 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Trash2 className="h-4 w-4 shrink-0 text-danger" />
            <div>
              <p className="text-[13px] font-medium text-text-primary">
                {t(K.wealth.accountsPage.deleteTitle)}
              </p>
              <p className="text-[12px] text-text-muted">
                {selectedIds.size === 0
                  ? t(K.wealth.accountsPage.deleteHintEmpty)
                  : t(K.wealth.accountsPage.deleteHintSelected, { count: selectedIds.size })}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleSelectAll}>
              {allSelected ? (
                <>
                  <CheckSquare className="h-3.5 w-3.5" /> {t(K.common.deselectAll)}
                </>
              ) : (
                <>
                  <Square className="h-3.5 w-3.5" /> {t(K.common.selectAll)}
                </>
              )}
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setIsDeleteModalOpen(true)}
              disabled={selectedIds.size < 1}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t(K.common.delete)}
              {selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
            </Button>
          </div>
        </div>
      )}

      {/* Scope Tabs: All | Accounts | Liabilities */}
      <Tabs>
        <Tab value="ALL" active={scopeTab === "ALL"} onClick={() => handleScopeChange("ALL")}>
          <span>{t(K.common.all)}</span>
          <span
            className={cn(
              "ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
              scopeTab === "ALL" ? "bg-brand/15 text-brand" : "bg-surface-muted text-text-muted",
            )}
          >
            {nonPhysicalAccounts.length}
          </span>
        </Tab>
        <Tab
          value="ACCOUNTS"
          active={scopeTab === "ACCOUNTS"}
          onClick={() => handleScopeChange("ACCOUNTS")}
        >
          <span>{t(K.nav.accounts)}</span>
          <span
            className={cn(
              "ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
              scopeTab === "ACCOUNTS"
                ? "bg-brand/15 text-brand"
                : "bg-surface-muted text-text-muted",
            )}
          >
            {accountsOnlyAll.length}
          </span>
        </Tab>
        <Tab
          value="LIABILITIES"
          active={scopeTab === "LIABILITIES"}
          onClick={() => handleScopeChange("LIABILITIES")}
        >
          <span>{t(K.wealth.accountsPage.liabilities)}</span>
          <span
            className={cn(
              "ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
              scopeTab === "LIABILITIES"
                ? "bg-brand/15 text-brand"
                : "bg-surface-muted text-text-muted",
            )}
          >
            {liabilitiesAll.length}
          </span>
        </Tab>
      </Tabs>

      {/* Single Unified Filter & Search Toolbar */}
      <div className="toolbar-surface space-y-2.5 p-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t(K.wealth.accountsPage.searchPlaceholder)}
              aria-label={t(K.wealth.accountsPage.searchAria)}
              className="w-full pl-9 pr-10"
            />
            {hasQuery && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t(K.common.clearSearch)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
            <div className="inline-flex items-center rounded-lg border border-border-subtle bg-surface-muted/50 p-0.5 text-xs">
              {(
                [
                  { id: "ALL", labelKey: K.common.all },
                  { id: "ACTIVE", labelKey: K.wealth.status.active },
                  { id: "OTHER", labelKey: K.wealth.accountsPage.statusOther },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                    statusFilter === opt.id
                      ? "bg-surface text-text-primary shadow-2xs"
                      : "text-text-muted hover:text-text-primary",
                  )}
                >
                  {t(opt.labelKey)}
                </button>
              ))}
            </div>

            <p className="shrink-0 font-mono text-[11px] tabular-nums text-text-muted">
              {t(K.common.showingCount, {
                shown: filteredAccounts.length,
                total: scopedAccounts.length,
              })}
            </p>
          </div>
        </div>

        {availableTypeChips.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-2.5">
            <button
              type="button"
              onClick={() => setSelectedType("ALL")}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                selectedType === "ALL"
                  ? "border-brand/30 bg-brand-subtle text-brand"
                  : "border-border-subtle bg-surface text-text-muted hover:text-text-primary",
              )}
            >
              {t(K.wealth.accountsPage.allTypes, { count: scopedAccounts.length })}
            </button>
            {availableTypeChips.map((chip) => (
              <button
                key={chip.type}
                type="button"
                onClick={() => setSelectedType(chip.type)}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                  selectedType === chip.type
                    ? "border-brand/30 bg-brand-subtle text-brand"
                    : "border-border-subtle bg-surface text-text-muted hover:text-text-primary",
                )}
              >
                {chip.label} ({chip.count})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Sections: Accounts & Liabilities */}
      {scopeTab !== "LIABILITIES" && (
        <section className="space-y-3">
          <SectionHeader
            icon={<Wallet className="h-4 w-4" />}
            title={t(K.nav.accounts)}
            description={
              mergeMode
                ? t(K.wealth.accountsPage.mergeSectionDesc)
                : deleteMode
                  ? t(K.wealth.accountsPage.deleteSectionDesc)
                  : t(K.wealth.accountsPage.accountsSectionDesc)
            }
            count={filteredAccountsOnly.length}
          />

          {filteredAccountsOnly.length > 0 ? (
            <AccountList
              accounts={filteredAccountsOnly}
              viewMode={viewMode}
              groupByCategory={groupByCategory && selectedType === "ALL"}
              onAdd={openAddAccount}
              selectable={mergeMode || deleteMode}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
            />
          ) : hasFilters ? (
            <div className="card p-0">
              <EmptyState
                icon={<Search className="h-6 w-6" />}
                title={t(K.wealth.accountsPage.noMatchingAccounts)}
                description={t(K.wealth.accountsPage.noMatchingHint)}
                action={
                  <Button variant="secondary" onClick={resetAllFilters}>
                    <X className="h-4 w-4" />
                    {t(K.common.resetFilters)}
                  </Button>
                }
              />
            </div>
          ) : (
            <AccountList
              accounts={filteredAccountsOnly}
              viewMode={viewMode}
              onAdd={openAddAccount}
              emptyTitle={t(K.wealth.accountsPage.accountsEmptyTitle)}
              emptyDescription={t(K.wealth.accountsPage.accountsEmptyDesc)}
            />
          )}
        </section>
      )}

      {scopeTab !== "ACCOUNTS" &&
        (scopeTab === "LIABILITIES" ||
          liabilitiesAll.length > 0 ||
          filteredLiabilities.length > 0) && (
          <section
            className={cn("space-y-3", scopeTab === "ALL" && "border-t border-border-subtle pt-6")}
          >
            <SectionHeader
              icon={<CreditCard className="h-4 w-4 text-danger" />}
              title={t(K.wealth.accountsPage.liabilities)}
              description={t(K.wealth.accountsPage.liabilitiesDesc)}
              count={filteredLiabilities.length}
            />

            {filteredLiabilities.length > 0 ? (
              <AccountList
                accounts={filteredLiabilities}
                viewMode={viewMode}
                groupByCategory={false}
                onAdd={openAddAccount}
                selectable={mergeMode || deleteMode}
                selectedIds={selectedIds}
                onToggleSelect={handleToggleSelect}
                emptyTitle={t(K.wealth.accountsPage.liabilitiesEmptyTitle)}
                emptyDescription={t(K.wealth.accountsPage.liabilitiesEmptyDesc)}
                addLabel={t(K.wealth.accountsPage.addLiability)}
                otherSectionLabel={t(K.wealth.accountsPage.liabilitiesOtherLabel)}
              />
            ) : hasFilters ? (
              <div className="card p-0">
                <EmptyState
                  icon={<Search className="h-6 w-6" />}
                  title={t(K.wealth.accountsPage.noMatchingLiabilities)}
                  description={t(K.wealth.accountsPage.noMatchingHint)}
                  action={
                    <Button variant="secondary" onClick={resetAllFilters}>
                      <X className="h-4 w-4" />
                      {t(K.common.resetFilters)}
                    </Button>
                  }
                />
              </div>
            ) : (
              <AccountList
                accounts={filteredLiabilities}
                viewMode={viewMode}
                onAdd={openAddAccount}
                emptyTitle={t(K.wealth.accountsPage.liabilitiesEmptyTitle)}
                emptyDescription={t(K.wealth.accountsPage.liabilitiesEmptyDesc)}
                addLabel={t(K.wealth.accountsPage.addLiability)}
              />
            )}
          </section>
        )}

      {isAddOpen && (
        <AccountFormModal
          isOpen={isAddOpen}
          onClose={() => setIsAddOpen(false)}
          onSaved={() => router.refresh()}
        />
      )}

      {isAddAssetOpen && (
        <AssetFormModal
          isOpen={isAddAssetOpen}
          onClose={() => setIsAddAssetOpen(false)}
          onSaved={() => router.refresh()}
        />
      )}

      {isMergeModalOpen && selectedAccounts.length > 0 && (
        <MergeAccountModal
          isOpen={isMergeModalOpen}
          onClose={() => setIsMergeModalOpen(false)}
          sourceAccounts={selectedAccounts}
          availableAccounts={nonPhysicalAccounts}
          onMerged={(targetId) => {
            setIsMergeModalOpen(false);
            handleExitMergeMode();
            if (demo.isDemo) {
              demo.navigate(`/my-vault/wealth/accounts/${targetId}`);
            } else {
              router.push(`/my-vault/wealth/accounts/${targetId}`);
              router.refresh();
            }
          }}
        />
      )}

      {isDeleteModalOpen && selectedAccounts.length > 0 && (
        <BulkDeleteAccountModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          accounts={selectedAccounts}
          onDeleted={() => {
            setIsDeleteModalOpen(false);
            handleExitDeleteMode();
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
