"use client";

import { Gem } from "lucide-react";

import { K, useTranslation } from "@/i18n";
import { PHYSICAL_GROUP_ORDER } from "@/lib/constants";
import type { WealthAccountDTO } from "@/types";

import { WealthCollection } from "./WealthCollection";
interface AssetListProps {
  assets: WealthAccountDTO[];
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

export function AssetList({
  assets,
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
}: AssetListProps) {
  const { t } = useTranslation();
  return (
    <WealthCollection
      accounts={assets}
      onAdd={onAdd}
      selectable={selectable}
      selectedIds={selectedIds}
      onToggleSelect={onToggleSelect}
      emptyIcon={<Gem className="h-10 w-10" />}
      emptyTitle={emptyTitle ?? t(K.wealth.lists.assetsEmptyTitle)}
      emptyDescription={emptyDescription ?? t(K.wealth.lists.assetsEmptyBody)}
      emptyActiveHint={t(K.wealth.lists.assetsEmptyActiveHint)}
      addLabel={addLabel ?? t(K.wealth.lists.addAsset)}
      otherSectionLabel={otherSectionLabel ?? t(K.wealth.lists.assetsOtherLabel)}
      viewMode={viewMode}
      groupByCategory={groupByCategory}
      groupOrder={PHYSICAL_GROUP_ORDER}
    />
  );
}
