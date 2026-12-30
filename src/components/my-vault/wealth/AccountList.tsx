"use client";

import { Wallet } from "lucide-react";

import { K, useTranslation } from "@/i18n";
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
  emptyTitle,
  emptyDescription,
  addLabel,
  otherSectionLabel,
  viewMode = "grid",
  groupByCategory = false,
}: AccountListProps) {
  const { t } = useTranslation();
  return (
    <WealthCollection
      accounts={accounts}
      onAdd={onAdd}
      selectable={selectable}
      selectedIds={selectedIds}
      onToggleSelect={onToggleSelect}
      emptyIcon={<Wallet className="h-10 w-10" />}
      emptyTitle={emptyTitle ?? t(K.wealth.lists.accountsEmptyTitle)}
      emptyDescription={emptyDescription ?? t(K.wealth.lists.accountsEmptyBody)}
      emptyActiveHint={t(K.wealth.lists.accountsEmptyActiveHint)}
      addLabel={addLabel ?? t(K.wealth.lists.addAccount)}
      otherSectionLabel={otherSectionLabel ?? t(K.wealth.lists.accountsOtherLabel)}
      viewMode={viewMode}
      groupByCategory={groupByCategory}
      groupOrder={FINANCIAL_GROUP_ORDER}
    />
  );
}
