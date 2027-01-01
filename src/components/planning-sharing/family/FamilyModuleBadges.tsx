"use client";

import { BellRing, FileText, Inbox, Lock, StickyNote, Wallet } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { K, useTranslationSafe } from "@/i18n";
import { FAMILY_MODULES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { type FamilyModule, type FamilyModuleFlags, isFamilyModuleShared } from "@/types/family";
const ICONS = {
  documents: FileText,
  wealth: Wallet,
  credentials: Lock,
  reminders: BellRing,
  notes: StickyNote,
  emails: Inbox,
};

const MODULE_VARIANTS: Record<
  FamilyModule,
  "brand" | "emerald" | "purple" | "orange" | "teal" | "sky"
> = {
  documents: "brand",
  wealth: "emerald",
  credentials: "purple",
  reminders: "orange",
  notes: "teal",
  emails: "sky",
};

export function FamilyModuleBadges({
  flags,
  className,
}: {
  flags: FamilyModuleFlags;
  className?: string;
}) {
  const { t } = useTranslationSafe();

  if (!flags) {
    return <span className="text-[11px] text-text-muted">{t(K.family.noModules)}</span>;
  }

  const active = FAMILY_MODULES.filter((module) => isFamilyModuleShared(flags, module));

  if (active.length === 0) {
    return <span className="text-[11px] text-text-muted">{t(K.family.noModules)}</span>;
  }

  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {active.map((module) => {
        const Icon = (module && ICONS[module]) || FileText;
        const variant = (module && MODULE_VARIANTS[module]) || "brand";
        const label = t(`family.modules.${module}.label`);
        return (
          <Badge key={module} variant={variant} className="gap-1.5 font-medium">
            <Icon className="h-3 w-3" />
            {label}
          </Badge>
        );
      })}
    </div>
  );
}
