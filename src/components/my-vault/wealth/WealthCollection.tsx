"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { K, useTranslation } from "@/i18n";
import { WEALTH_GROUP_LABELS } from "@/lib/constants";
import {
  formatCurrency,
  getWealthAccountGroup,
  isLiabilityType,
  type WealthAccountGroupId,
} from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";

import { AccountCard, AccountRow } from "./AccountCard";
export interface WealthCollectionProps {
  accounts: WealthAccountDTO[];
  onAdd?: () => void;
  selectable?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  emptyIcon: React.ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  emptyActiveHint: string;
  addLabel: string;
  otherSectionLabel: string;
  viewMode?: "grid" | "list";
  groupByCategory?: boolean;
  groupOrder: readonly WealthAccountGroupId[];
}

function summarizeOtherStatuses(accounts: WealthAccountDTO[]): string {
  const counts = new Map<string, number>();
  for (const acc of accounts) {
    const label = acc.status.charAt(0) + acc.status.slice(1).toLowerCase();
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return [...counts.entries()].map(([status, count]) => `${count} ${status}`).join(" · ");
}

function computeGroupSubtotal(items: WealthAccountDTO[]): string | null {
  if (items.length === 0) return null;
  const currencies = new Set(items.map((i) => (i.currency || "INR").toUpperCase()));
  if (currencies.size !== 1) return null;
  const currency = [...currencies][0];
  const total = items.reduce((sum, item) => {
    const val = Number(item.currentBalance) || 0;
    return sum + (isLiabilityType(item.type) ? -Math.abs(val) : val);
  }, 0);
  return formatCurrency(total, currency);
}

function ItemsRenderer({
  items,
  viewMode,
  selectable,
  selectedIds,
  onToggleSelect,
}: {
  items: WealthAccountDTO[];
  viewMode: "grid" | "list";
  selectable?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
}) {
  if (viewMode === "list") {
    return (
      <div className="divide-y divide-border-subtle overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xs">
        {items.map((account) => (
          <AccountRow
            key={account.id}
            account={account}
            selectable={selectable}
            selected={selectedIds?.has(account.id)}
            onToggleSelect={onToggleSelect}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((account) => (
        <AccountCard
          key={account.id}
          account={account}
          selectable={selectable}
          selected={selectedIds?.has(account.id)}
          onToggleSelect={onToggleSelect}
        />
      ))}
    </div>
  );
}

export function WealthCollection({
  accounts,
  onAdd,
  selectable,
  selectedIds,
  onToggleSelect,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  emptyActiveHint,
  addLabel,
  otherSectionLabel,
  viewMode = "grid",
  groupByCategory = false,
  groupOrder,
}: WealthCollectionProps) {
  const { t } = useTranslation();
  const [showOtherStatuses, setShowOtherStatuses] = useState(false);

  if (accounts.length === 0) {
    return (
      <div className="card p-8">
        <EmptyState
          icon={emptyIcon}
          title={emptyTitle}
          description={emptyDescription}
          action={
            onAdd ? (
              <Button onClick={onAdd}>
                <Plus className="h-4 w-4" />
                {addLabel}
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const activeAccounts = accounts.filter((account) => account.status === "ACTIVE");
  const otherAccounts = accounts.filter((account) => account.status !== "ACTIVE");

  // Group active items only when enabled and there are at least 2 distinct groups
  const groupedSections = (() => {
    if (!groupByCategory || activeAccounts.length === 0) return null;
    const map = new Map<WealthAccountGroupId, WealthAccountDTO[]>();
    for (const acc of activeAccounts) {
      const groupId = getWealthAccountGroup(acc.type);
      const bucket = map.get(groupId) ?? [];
      bucket.push(acc);
      map.set(groupId, bucket);
    }
    const ordered = groupOrder
      .filter((id) => (map.get(id)?.length ?? 0) > 0)
      .map((id) => ({
        id,
        label: WEALTH_GROUP_LABELS[id],
        items: map.get(id)!,
        subtotal: computeGroupSubtotal(map.get(id)!),
      }));
    return ordered.length > 1 ? ordered : null;
  })();

  return (
    <div className="space-y-4">
      {activeAccounts.length > 0 ? (
        groupedSections ? (
          <div className="space-y-5">
            {groupedSections.map((group) => (
              <div key={group.id} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-2">
                    <span className="section-eyebrow">{group.label}</span>
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-text-muted">
                      {group.items.length}
                    </span>
                  </div>
                  {group.subtotal && (
                    <span className="privacy-sensitive font-mono text-xs font-medium tabular-nums text-text-secondary">
                      {group.subtotal}
                    </span>
                  )}
                </div>
                <ItemsRenderer
                  items={group.items}
                  viewMode={viewMode}
                  selectable={selectable}
                  selectedIds={selectedIds}
                  onToggleSelect={onToggleSelect}
                />
              </div>
            ))}
          </div>
        ) : (
          <ItemsRenderer
            items={activeAccounts}
            viewMode={viewMode}
            selectable={selectable}
            selectedIds={selectedIds}
            onToggleSelect={onToggleSelect}
          />
        )
      ) : (
        <div className="rounded-xl border border-dashed border-border-subtle bg-surface-muted/30 px-4 py-6 text-center text-xs text-text-muted">
          {emptyActiveHint}
        </div>
      )}

      {otherAccounts.length > 0 && (
        <details
          open={showOtherStatuses}
          onToggle={(e) => setShowOtherStatuses(e.currentTarget.open)}
          className="group overflow-hidden rounded-xl border border-border-subtle bg-surface"
        >
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted/60 [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 flex-wrap items-center gap-2">
              <ChevronRight
                className="h-4 w-4 shrink-0 text-text-muted transition-transform duration-150 group-open:rotate-90"
                strokeWidth={1.5}
              />
              <span className="text-sm font-medium text-text-primary">{otherSectionLabel}</span>
              <Badge variant="default">{otherAccounts.length}</Badge>
              <span className="hidden font-mono text-[11px] text-text-muted sm:inline">
                {summarizeOtherStatuses(otherAccounts)}
              </span>
            </span>
            <span className="shrink-0 text-xs font-medium text-text-muted">
              {showOtherStatuses ? t(K.wealth.collection.hide) : t(K.wealth.collection.show)}
            </span>
          </summary>

          <div className="border-t border-border-subtle bg-surface-muted/20 p-4">
            <ItemsRenderer
              items={otherAccounts}
              viewMode={viewMode}
              selectable={selectable}
              selectedIds={selectedIds}
              onToggleSelect={onToggleSelect}
            />
          </div>
        </details>
      )}
    </div>
  );
}
