"use client";

import { Wallet } from "lucide-react";

import { FINANCIAL_GROUP_ORDER } from "@/lib/constants";
import type { WealthAccountDTO } from "@/types";

import { WealthCollection } from "./WealthCollection";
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
  viewMode?: "grid" | "list";
  groupByCategory?: boolean;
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
  viewMode = "grid",
  groupByCategory = false,
}: AccountListProps) {
  return (
    <WealthCollection
      accounts={accounts}
      onAdd={onAdd}
      selectable={selectable}
      selectedIds={selectedIds}
      onToggleSelect={onToggleSelect}
      emptyIcon={<Wallet className="h-10 w-10" />}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      emptyActiveHint="No active accounts right now. Expand inactive, closed, or frozen accounts below."
      addLabel={addLabel}
      otherSectionLabel={otherSectionLabel}
      viewMode={viewMode}
      groupByCategory={groupByCategory}
      groupOrder={FINANCIAL_GROUP_ORDER}
    />
  );
}
