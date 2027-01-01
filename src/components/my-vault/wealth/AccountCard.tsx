"use client";

import {
  Briefcase,
  Building2,
  Car,
  Check,
  ChevronRight,
  Coins,
  CreditCard,
  Gem,
  Gift,
  Home,
  Landmark,
  type LucideIcon,
  Package,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/Badge";
import { K, useTranslation } from "@/i18n";
import { MATURITY_END_DATE_TYPES } from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  formatCompactCurrency,
  formatCurrency,
  formatMaskedAccountNumber,
  formatWealthAccountType,
  getEffectiveAccountExpiryDate,
  isLiabilityType,
  isPhysicalAssetType,
} from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";
interface AccountCardProps {
  account: WealthAccountDTO;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}

const accountIcons: Record<string, LucideIcon> = {
  SAVINGS_ACCOUNT: Wallet,
  CURRENT_ACCOUNT: Wallet,
  CREDIT_CARD: CreditCard,
  MUTUAL_FUND: TrendingUp,
  STOCK_PORTFOLIO: TrendingUp,
  LOAN: Landmark,
  PPF: Landmark,
  PF: Landmark,
  GIFT_CARD: Gift,
  VOUCHER: Gift,
  FIXED_DEPOSIT: Briefcase,
  RECURRING_DEPOSIT: Briefcase,
  CASH: Wallet,
  REAL_ESTATE: Home,
  GOLD: Coins,
  SILVER: Coins,
  JEWELLERY: Gem,
  VEHICLE: Car,
  COLLECTIBLE: Package,
  OTHER: Building2,
};

const statusVariants: Record<string, "default" | "success" | "warning" | "danger" | "info"> = {
  ACTIVE: "success",
  INACTIVE: "warning",
  CLOSED: "default",
  FROZEN: "danger",
};

function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

function formatShortMonthYear(dateVal: Date | string): string | null {
  const date = new Date(dateVal);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "2-digit" }).format(date);
}

const statusLabelKeys: Record<
  string,
  | typeof K.wealth.status.active
  | typeof K.wealth.status.inactive
  | typeof K.wealth.status.closed
  | typeof K.wealth.status.frozen
> = {
  ACTIVE: K.wealth.status.active,
  INACTIVE: K.wealth.status.inactive,
  CLOSED: K.wealth.status.closed,
  FROZEN: K.wealth.status.frozen,
};

type Translate = ReturnType<typeof useTranslation>["t"];

function getAccountMeta(account: WealthAccountDTO, t: Translate) {
  const Icon = accountIcons[account.type] || Building2;
  const physical = isPhysicalAssetType(account.type);
  const liability = isLiabilityType(account.type);
  const maskedNumber = formatMaskedAccountNumber(account.accountNumber);
  const typeLabel = formatWealthAccountType(account.type);

  const institution = account.provider || account.bankName || account.broker || null;
  const subtitle = physical
    ? institution
      ? `${typeLabel} · ${institution}`
      : typeLabel
    : `${institution || typeLabel}${maskedNumber ? ` · ${maskedNumber}` : ""}`;

  // High-signal right badge (avoid spamming green ACTIVE pill on every card)
  let topBadge: {
    label: string;
    variant: "default" | "success" | "warning" | "danger" | "info" | "amber";
  } | null = null;
  if (account.status !== "ACTIVE") {
    topBadge = {
      label: statusLabelKeys[account.status]
        ? t(statusLabelKeys[account.status])
        : account.status.charAt(0) + account.status.slice(1).toLowerCase(),
      variant: statusVariants[account.status] || "warning",
    };
  } else if (account.dueDate) {
    topBadge = {
      label: t(K.wealth.card.dueOn, { day: formatOrdinalDay(account.dueDate) }),
      variant: "warning",
    };
  } else {
    const expiry = getEffectiveAccountExpiryDate(account);
    const formattedDate = expiry ? formatShortMonthYear(expiry) : null;
    if (formattedDate) {
      const key = MATURITY_END_DATE_TYPES.includes(account.type)
        ? K.wealth.card.matures
        : K.wealth.card.expiresShort;
      topBadge = { label: t(key, { date: formattedDate }), variant: "default" };
    } else if (physical) {
      topBadge = { label: t(K.wealth.card.approx), variant: "amber" };
    }
  }

  // Credit card utilization
  const creditLimitNum = Number(account.creditLimit);
  const hasCreditLimit =
    account.type === "CREDIT_CARD" && Number.isFinite(creditLimitNum) && creditLimitNum > 0;
  const utilizationPct = hasCreditLimit
    ? Math.min(
        100,
        Math.round((Math.abs(Number(account.currentBalance) || 0) / creditLimitNum) * 100),
      )
    : null;

  // Footer left metadata
  const txCount = account._count?.transactions ?? 0;
  let footerHint: string;
  if (physical) {
    if (txCount > 0) {
      footerHint =
        txCount === 1
          ? t(K.wealth.card.entriesOne, { count: txCount })
          : t(K.wealth.card.entriesOther, { count: txCount });
    } else if (account.notes) {
      footerHint = account.notes;
    } else if (account.updatedAt) {
      const updated = formatShortMonthYear(account.updatedAt);
      footerHint = updated
        ? t(K.wealth.card.valued, { date: updated })
        : t(K.wealth.card.estimatedValue);
    } else {
      footerHint = t(K.wealth.card.estimatedValue);
    }
  } else if (account.interestRate && Number(account.interestRate) > 0) {
    footerHint = `${Number(account.interestRate)}% p.a. · ${t(K.wealth.card.txnsShort, { count: txCount })}`;
  } else {
    footerHint =
      txCount === 1
        ? t(K.wealth.card.transactionsOne, { count: txCount })
        : t(K.wealth.card.transactionsOther, { count: txCount });
  }

  const iconTone = liability
    ? "border-danger/20 bg-danger-subtle/70 text-danger"
    : physical
      ? "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400"
      : "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";

  return {
    Icon,
    physical,
    liability,
    typeLabel,
    subtitle,
    topBadge,
    hasCreditLimit,
    creditLimitNum,
    utilizationPct,
    footerHint,
    iconTone,
  };
}

export function AccountCard({ account, selectable, selected, onToggleSelect }: AccountCardProps) {
  const { t } = useTranslation();
  const meta = getAccountMeta(account, t);
  const { Icon } = meta;

  const cardContent = (
    <>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-lg border",
            meta.iconTone,
          )}
        >
          <Icon className="h-4.5 w-4.5" strokeWidth={1.6} />
        </div>
        {selectable ? (
          <div
            className={cn(
              "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
              selected ? "border-brand bg-brand text-white" : "border-border-strong bg-surface",
            )}
          >
            {selected && <Check className="h-3 w-3" />}
          </div>
        ) : meta.topBadge ? (
          <Badge variant={meta.topBadge.variant}>{meta.topBadge.label}</Badge>
        ) : (
          <span className="font-mono text-[10.5px] text-text-muted">{meta.typeLabel}</span>
        )}
      </div>

      <p className="mb-0.5 truncate font-mono text-[11px] text-text-muted">{meta.subtitle}</p>
      <h3 className="mb-2 truncate text-sm font-medium text-text-primary group-hover:text-brand">
        {account.name}
      </h3>
      {account.category && (
        <div className="mb-2">
          <Badge variant="default">{account.category}</Badge>
        </div>
      )}

      {meta.hasCreditLimit && meta.utilizationPct !== null && (
        <div className="mb-2.5 space-y-1">
          <div className="flex items-center justify-between font-mono text-[10.5px] tabular-nums text-text-muted">
            <span>
              {t(K.wealth.card.limitLabel, {
                amount: formatCompactCurrency(meta.creditLimitNum, account.currency),
              })}
            </span>
            <span
              className={cn(
                meta.utilizationPct >= 80
                  ? "text-danger"
                  : meta.utilizationPct >= 50
                    ? "text-warning"
                    : "text-text-secondary",
              )}
            >
              {t(K.wealth.card.percentUsed, { pct: meta.utilizationPct })}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className={cn(
                "h-full rounded-full transition-[width] duration-300",
                meta.utilizationPct >= 80
                  ? "bg-danger"
                  : meta.utilizationPct >= 50
                    ? "bg-warning"
                    : "bg-brand",
              )}
              style={{ width: `${Math.max(meta.utilizationPct, 2)}%` }}
            />
          </div>
        </div>
      )}

      <div className="mt-auto border-t border-border-subtle pt-3">
        <p
          className={cn(
            "privacy-sensitive font-mono text-lg font-medium tracking-tight tabular-nums leading-6",
            meta.liability ? "text-danger" : "text-text-primary",
          )}
        >
          {formatCurrency(account.currentBalance, account.currency)}
        </p>
        <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-text-muted">
          <span className="truncate">{meta.footerHint}</span>
          {!selectable && (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
          )}
        </div>
      </div>
    </>
  );

  if (selectable) {
    return (
      <button
        type="button"
        onClick={() => onToggleSelect?.(account.id)}
        className={cn(
          "group flex flex-col rounded-xl border bg-surface p-4 text-left shadow-xs transition-[background-color,border-color] duration-150",
          selected
            ? "border-brand ring-2 ring-brand/25"
            : "border-border-subtle hover:border-border-strong hover:bg-surface-elevated",
        )}
      >
        {cardContent}
      </button>
    );
  }

  return (
    <Link
      href={`/my-vault/wealth/accounts/${account.id}`}
      className="group flex flex-col rounded-xl border border-border-subtle bg-surface p-4 shadow-xs transition-[background-color,border-color,box-shadow] duration-150 hover:border-border-strong hover:bg-surface-elevated hover:shadow-sm"
    >
      {cardContent}
    </Link>
  );
}

export function AccountRow({ account, selectable, selected, onToggleSelect }: AccountCardProps) {
  const { t } = useTranslation();
  const meta = getAccountMeta(account, t);
  const { Icon } = meta;

  const rowContent = (
    <div className="flex w-full items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {selectable ? (
          <div
            className={cn(
              "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
              selected ? "border-brand bg-brand text-white" : "border-border-strong bg-surface",
            )}
          >
            {selected && <Check className="h-3 w-3" />}
          </div>
        ) : (
          <div
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
              meta.iconTone,
            )}
          >
            <Icon className="h-4 w-4" strokeWidth={1.6} />
          </div>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-text-primary group-hover:text-brand">
              {account.name}
            </span>
            {account.category && (
              <Badge variant="default" className="hidden sm:inline-flex">
                {account.category}
              </Badge>
            )}
            {meta.topBadge && (
              <Badge variant={meta.topBadge.variant} className="shrink-0">
                {meta.topBadge.label}
              </Badge>
            )}
          </div>
          <p className="truncate font-mono text-[11px] text-text-muted">
            {meta.subtitle}
            <span className="hidden md:inline"> · {meta.footerHint}</span>
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div className="text-right">
          <p
            className={cn(
              "privacy-sensitive font-mono text-sm font-semibold tabular-nums",
              meta.liability ? "text-danger" : "text-text-primary",
            )}
          >
            {formatCurrency(account.currentBalance, account.currency)}
          </p>
          {meta.hasCreditLimit && meta.utilizationPct !== null && (
            <p className="font-mono text-[10.5px] tabular-nums text-text-muted">
              {t(K.wealth.card.percentOf, {
                pct: meta.utilizationPct,
                amount: formatCompactCurrency(meta.creditLimitNum, account.currency),
              })}
            </p>
          )}
        </div>
        {!selectable && (
          <ChevronRight className="h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5" />
        )}
      </div>
    </div>
  );

  if (selectable) {
    return (
      <button
        type="button"
        onClick={() => onToggleSelect?.(account.id)}
        className={cn(
          "group flex w-full items-center px-4 py-3 text-left transition-colors",
          selected ? "bg-brand-subtle/40" : "hover:bg-surface-muted/50",
        )}
      >
        {rowContent}
      </button>
    );
  }

  return (
    <Link
      href={`/my-vault/wealth/accounts/${account.id}`}
      className="group flex w-full items-center px-4 py-3 transition-colors hover:bg-surface-muted/50"
    >
      {rowContent}
    </Link>
  );
}
