"use client";

import { Gem } from "lucide-react";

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
  emptyTitle = "No fixed or physical assets yet",
  emptyDescription = "Track home, gold, silver, jewellery, vehicles, or collectibles separately from financial accounts.",
  addLabel = "Add asset",
  otherSectionLabel = "Inactive & sold assets",
  viewMode = "grid",
  groupByCategory = false,
}: AssetListProps) {
  return (
    <WealthCollection
      accounts={assets}
      onAdd={onAdd}
      selectable={selectable}
      selectedIds={selectedIds}
      onToggleSelect={onToggleSelect}
      emptyIcon={<Gem className="h-10 w-10" />}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
      emptyActiveHint="No active physical assets right now. Expand inactive or sold assets below."
      addLabel={addLabel}
      otherSectionLabel={otherSectionLabel}
      viewMode={viewMode}
      groupByCategory={groupByCategory}
      groupOrder={PHYSICAL_GROUP_ORDER}
    />
  );
}
