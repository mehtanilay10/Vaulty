"use client";

import {
  ArrowRightLeft,
  CheckSquare,
  Gem,
  Layers,
  LayoutGrid,
  List,
  Plus,
  Search,
  Square,
  Trash2,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useDeferredValue, useMemo, useState } from "react";

import { AssetList } from "@/components/my-vault/wealth/AssetList";
import { WealthSubNav } from "@/components/my-vault/wealth/WealthSubNav";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { K, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import {
  calculateWealthSummary,
  formatCurrency,
  formatWealthAccountType,
  normalizeWealthAccountType,
} from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";

const AssetFormModal = dynamic(
  () => import("@/components/my-vault/wealth/AssetFormModal").then((mod) => mod.AssetFormModal),
  { ssr: false },
);
const BulkDeleteAccountModal = dynamic(
  () =>
    import("@/components/my-vault/wealth/BulkDeleteAccountModal").then(
      (mod) => mod.BulkDeleteAccountModal,
    ),
  { ssr: false },
);

interface AssetsClientProps {
  assets: WealthAccountDTO[];
}

type StatusFilter = "ALL" | "ACTIVE" | "OTHER";

function getSearchText(asset: WealthAccountDTO): string {
  return [
    asset.name,
    asset.provider,
    asset.type.replace(/_/g, " "),
    asset.category,
    asset.currency,
    asset.status,
    asset.notes,
    asset.tags?.join(" "),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function AssetsClient({ assets }: AssetsClientProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchParamsKey = searchParams.toString();
  const [prevSearchParamsKey, setPrevSearchParamsKey] = useState(searchParamsKey);
  const [isAddAssetOpen, setIsAddAssetOpen] = useState(() => searchParams.get("action") === "new");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [groupByCategory, setGroupByCategory] = useState(true);

  const [deleteMode, setDeleteMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  if (searchParamsKey !== prevSearchParamsKey) {
    setPrevSearchParamsKey(searchParamsKey);
    if (searchParams.get("action") === "new") {
      setIsAddAssetOpen(true);
    }
  }

  const availableTypeChips = useMemo(() => {
    const map = new Map<string, number>();
    for (const asset of assets) {
      const normalized = normalizeWealthAccountType(asset.type);
      map.set(normalized, (map.get(normalized) || 0) + 1);
    }
    return [...map.entries()].map(([type, count]) => ({
      type,
      label: formatWealthAccountType(type),
      count,
    }));
  }, [assets]);

  const filteredAssets = useMemo(() => {
    let result = assets;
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
    return result.filter((asset) => getSearchText(asset).includes(normalizedQuery));
  }, [assets, deferredQuery, selectedType, statusFilter]);

  const activeTotals = useMemo(() => {
    const activeEntries = assets.filter((a) => a.status === "ACTIVE");
    return calculateWealthSummary(activeEntries).summary.currencyTotals.filter(
      (t) => t.currency !== "USD",
    );
  }, [assets]);

  const hasQuery = query.trim().length > 0;
  const hasFilters = hasQuery || selectedType !== "ALL" || statusFilter !== "ALL";

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleSelectAll = () => {
    if (selectedIds.size === filteredAssets.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredAssets.map((a) => a.id)));
    }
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

  const selectedAssets = assets.filter((a) => selectedIds.has(a.id));
  const allSelected = filteredAssets.length > 0 && selectedIds.size === filteredAssets.length;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <PageHeader title={t(K.wealth.assetsPage.title)} icon={<Gem className="h-5 w-5" />} />
        <WealthSubNav />

        <CommandBar
          farItems={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setGroupByCategory((prev) => !prev)}
                aria-pressed={groupByCategory}
                title={t(K.wealth.assetsPage.groupByTitle)}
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
          {deleteMode ? (
            <CommandBarButton icon={<X className="h-3.5 w-3.5" />} onClick={handleExitDeleteMode}>
              {t(K.wealth.assetsPage.cancelDelete)}
            </CommandBarButton>
          ) : (
            <>
              <CommandBarButton
                primary
                icon={<Plus className="h-3.5 w-3.5 text-white" />}
                onClick={() => setIsAddAssetOpen(true)}
              >
                {t(K.wealth.assetsPage.addAsset)}
              </CommandBarButton>
              <CommandBarDivider />
              <CommandBarButton
                icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                item={{
                  key: "transactions",
                  label: t(K.nav.transactions),
                  href: "/my-vault/wealth/transactions",
                }}
              />
              {assets.length >= 1 && (
                <>
                  <CommandBarDivider />
                  <CommandBarButton
                    danger
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setDeleteMode(true)}
                  >
                    {t(K.common.delete)}
                  </CommandBarButton>
                </>
              )}
            </>
          )}
        </CommandBar>
      </div>

      {/* Estimated Valuation Summary */}
      {activeTotals.length > 0 && (
        <div className="space-y-3">
          {activeTotals.slice(0, 1).map((tot) => (
            <Card key={tot.currency} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="section-eyebrow">
                    {t(K.wealth.assetsPage.estimatedValuation)}
                  </span>
                  <Badge variant="amber">{t(K.wealth.assetsPage.approximate)}</Badge>
                  <span className="font-mono text-[11px] text-text-muted">
                    {t(K.wealth.assetsPage.activeCount, {
                      count: tot.physicalAssetCount,
                    })}
                  </span>
                </div>
                <p className="privacy-sensitive font-mono text-2xl font-semibold tracking-tight tabular-nums text-text-primary">
                  {formatCurrency(tot.totalPhysicalAssets, tot.currency)}
                </p>
              </div>
              {tot.physicalAssetByType.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-border-subtle pt-3">
                  {tot.physicalAssetByType.map((item) => (
                    <div
                      key={item.type}
                      className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted/45 px-3 py-1.5 text-xs"
                    >
                      <span className="font-medium text-text-secondary">
                        {formatWealthAccountType(item.type)}
                      </span>
                      <span className="privacy-sensitive font-mono font-medium tabular-nums text-text-primary">
                        {formatCurrency(item.amount, tot.currency)}
                      </span>
                      <span className="font-mono text-[11px] text-text-muted">
                        ({item.percentage.toFixed(0)}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Delete mode banner */}
      {deleteMode && (
        <div className="flex flex-col gap-3 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Trash2 className="h-4 w-4 shrink-0 text-danger" />
            <div>
              <p className="text-[13px] font-medium text-text-primary">
                {t(K.wealth.assetsPage.deleteTitle)}
              </p>
              <p className="text-[12px] text-text-muted">
                {selectedIds.size === 0
                  ? t(K.wealth.assetsPage.deleteHintEmpty)
                  : t(K.wealth.assetsPage.deleteHintSelected, { count: selectedIds.size })}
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

      {/* Unified Filter & Search Toolbar */}
      <div className="toolbar-surface space-y-2.5 p-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t(K.wealth.assetsPage.searchPlaceholder)}
              aria-label={t(K.wealth.assetsPage.searchAria)}
              className="w-full pl-9 pr-10"
            />
            {hasQuery && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t(K.wealth.assetsPage.clearSearchAria)}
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
                  { id: "OTHER", labelKey: K.wealth.assetsPage.statusOther },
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
                shown: filteredAssets.length,
                total: assets.length,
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
              {t(K.wealth.assetsPage.allTypes, { count: assets.length })}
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

      <section className="space-y-3">
        <SectionHeader
          icon={<Gem className="h-4 w-4" />}
          title={t(K.wealth.assetsPage.sectionTitle)}
          description={t(K.wealth.assetsPage.sectionDesc)}
          count={filteredAssets.length}
        />

        {filteredAssets.length > 0 ? (
          <AssetList
            assets={filteredAssets}
            viewMode={viewMode}
            groupByCategory={groupByCategory && selectedType === "ALL"}
            onAdd={() => setIsAddAssetOpen(true)}
            selectable={deleteMode}
            selectedIds={selectedIds}
            onToggleSelect={handleToggleSelect}
          />
        ) : hasFilters ? (
          <div className="card p-0">
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title={t(K.wealth.assetsPage.noMatching)}
              description={t(K.wealth.assetsPage.noMatchingHint)}
              action={
                <Button variant="secondary" onClick={resetAllFilters}>
                  <X className="h-4 w-4" />
                  {t(K.common.resetFilters)}
                </Button>
              }
            />
          </div>
        ) : (
          <AssetList
            assets={filteredAssets}
            viewMode={viewMode}
            onAdd={() => setIsAddAssetOpen(true)}
          />
        )}
      </section>

      {isAddAssetOpen && (
        <AssetFormModal
          isOpen={isAddAssetOpen}
          onClose={() => setIsAddAssetOpen(false)}
          onSaved={() => router.refresh()}
        />
      )}

      {isDeleteModalOpen && selectedAssets.length > 0 && (
        <BulkDeleteAccountModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          accounts={selectedAssets}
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
