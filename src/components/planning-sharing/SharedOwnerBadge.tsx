"use client";

import { User } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { K, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

interface SharedOwnerBadgeProps {
  owner: { name?: string | null; email?: string | null } | null | undefined;
  className?: string;
}

export function SharedOwnerBadge({ owner, className }: SharedOwnerBadgeProps) {
  const { t } = useTranslation();
  const name = owner?.name || owner?.email || t(K.familyPages.familyMember);
  return (
    <Badge variant="info" className={cn("gap-1", className)}>
      <User className="h-3 w-3" />
      {t(K.familyPages.ownerLabel, { name })}
    </Badge>
  );
}
