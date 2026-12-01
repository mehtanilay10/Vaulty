"use client";

import { useState } from "react";
import { AccountCard } from "./AccountCard";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Button } from "@/components/ui/Button";
import { ChevronDown, ChevronRight, Plus, Wallet } from "lucide-react";
import type { WealthAccountDTO } from "@/types";

interface AccountListProps {
  accounts: WealthAccountDTO[];
  onAdd?: () => void;
  selectable?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  addLabel?: string;
  otherSectionLabel?: string;
}

function summarizeOtherStatuses(accounts: WealthAccountDTO[]): string {
  const counts = new Map<string, number>();
  for (const acc of accounts) {
    const label = acc.status.charAt(0) + acc.status.slice(1).toLowerCase();
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return [...counts.entries()].map(([status, count]) => `${count} ${status}`).join(" · ");
}

export function AccountList({
  accounts,
  onAdd,
  selectable,
  selectedIds,
  onToggleSelect,
  emptyTitle = "No wealth accounts yet",
  emptyDescription = "Add your savings accounts, credit cards, or investments to track your net worth.",
  addLabel = "Add Account",
  otherSectionLabel = "Inactive, closed & frozen",
}: AccountListProps) {
  const [showOtherStatuses, setShowOtherStatuses] = useState(false);

  if (accounts.length === 0) {
    return (
      <div className="card p-8">
        <EmptyState
          icon={<Wallet className="w-10 h-10" />}
          title={emptyTitle}
          description={emptyDescription}
          action={
            onAdd ? (
              <Button onClick={onAdd}>
                <Plus className="w-4 h-4" />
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

  return (
    <div className="space-y-4">
      {activeAccounts.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {activeAccounts.map((account) => (
            <AccountCard
              key={account.id}
              account={account}
              selectable={selectable}
              selected={selectedIds?.has(account.id)}
              onToggleSelect={onToggleSelect}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border-subtle bg-surface-muted/30 px-4 py-6 text-center text-xs text-text-muted">
          No active accounts right now. Expand inactive, closed, or frozen accounts below.
        </div>
      )}

      {otherAccounts.length > 0 && (
        <div className="rounded-xl border border-border-subtle bg-surface overflow-hidden">
          <button
            type="button"
            aria-expanded={showOtherStatuses}
            onClick={() => setShowOtherStatuses((prev) => !prev)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted/60"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {showOtherStatuses ? (
                <ChevronDown className="h-4 w-4 shrink-0 text-text-muted" strokeWidth={1.5} />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0 text-text-muted" strokeWidth={1.5} />
              )}
              <span className="text-sm font-medium text-text-primary">{otherSectionLabel}</span>
              <Badge variant="default">{otherAccounts.length}</Badge>
              <span className="hidden font-mono text-[11px] text-text-muted sm:inline">
                {summarizeOtherStatuses(otherAccounts)}
              </span>
            </div>
            <span className="shrink-0 text-xs font-medium text-text-muted">
              {showOtherStatuses ? "Hide" : "Show"}
            </span>
          </button>

          {showOtherStatuses && (
            <div className="border-t border-border-subtle bg-surface-muted/20 p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {otherAccounts.map((account) => (
                  <AccountCard
                    key={account.id}
                    account={account}
                    selectable={selectable}
                    selected={selectedIds?.has(account.id)}
                    onToggleSelect={onToggleSelect}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
