"use client";

import {
  ArrowRight,
  BellRing,
  CalendarClock,
  CheckSquare,
  ChevronRight,
  CreditCard,
  FileText,
  LayoutDashboard,
  Lock,
  Mail,
  Pin,
  Plus,
  ShieldCheck,
  Star,
  StickyNote,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";

import { LifeAdminChecklist } from "@/components/dashboard/LifeAdminChecklist";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { useGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";
import { type DateInput, K, type TFunc, useTranslation } from "@/i18n";
import type { DashboardNotePreview } from "@/lib/note-summary";
import { cn } from "@/lib/utils";
import { formatCurrency, isLiabilityType } from "@/lib/wealth";
import type { User } from "@/types";

type TFn = TFunc;

interface WealthPreviewAccount {
  id: string;
  name: string;
  type: string;
  status: string;
  currentBalance: number | string;
  currency: string;
}

interface DashboardReminder {
  id: string;
  title: string;
  category: string;
  dueAt: string;
  recurrence: string;
}

interface WealthReminder {
  accountId: string;
  accountName: string;
  type: string;
  reminderType: string;
  dueDate: string | number | null;
}

interface ExpiringDocument {
  id: string;
  name: string;
  expiryDate: string | null;
  folder: { id: string; name: string } | null;
}

export interface DashboardRecentDocument {
  id: string;
  name: string;
  createdAt: string | Date;
  folder?: { id: string; name: string } | null;
}

export interface DashboardOverviewProps {
  user: User;
  customReminders: DashboardReminder[];
  documents: {
    total: number;
    folders: number;
    aiSummaries: number;
    recent: DashboardRecentDocument[];
    expiring: ExpiringDocument[];
  };
  credentials: {
    hasVault: boolean;
    hasAppLock?: boolean;
    appCount: number;
    bankCount: number;
    authenticatorCount?: number;
    favoriteCount: number;
    sharedCount: number;
  };
  wealth: {
    summary: {
      totalAssets: number;
      totalLiabilities: number;
      netWorth: number;
      accountCount: number;
      currency: string | null;
      currencyTotals: Array<{
        currency: string;
        totalAssets: number;
        totalLiabilities: number;
        netWorth: number;
        accountCount: number;
      }>;
    };
    accounts: WealthPreviewAccount[];
    reminders: WealthReminder[];
  };
  notes?: {
    total: number;
    pinnedCount: number;
    recent: DashboardNotePreview[];
  };
  initialDriveConnected?: boolean;
  emailImports?: {
    documents: number;
    transactions: number;
    reminders: number;
  };
  readiness?: {
    onboardingCompletedAt: string | null;
    hasRecovery: boolean;
    totalReminders: number;
    familyCount: number;
  };
}

function getUrgency(expiryDate: string | null, t: TFn) {
  if (!expiryDate) return { label: t(K.dashboard.urgency.unknown), variant: "default" as const };
  const diffDays = Math.ceil((new Date(expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const daysLeft = t(K.dashboard.urgency.daysLeft, { days: diffDays });

  if (diffDays < 0) {
    return {
      label: t(K.dashboard.urgency.overdue, { days: Math.abs(diffDays) }),
      variant: "danger" as const,
    };
  }
  if (diffDays <= 14) return { label: daysLeft, variant: "danger" as const };
  if (diffDays <= 30) return { label: daysLeft, variant: "warning" as const };
  return { label: daysLeft, variant: "success" as const };
}

function getReminderLabel(
  reminder: WealthReminder,
  t: TFn,
  formatDate: (value: DateInput) => string,
) {
  if (reminder.reminderType === "PAYMENT_DUE") {
    return typeof reminder.dueDate === "number"
      ? t(K.dashboard.urgency.paymentDueDay, { day: reminder.dueDate })
      : t(K.dashboard.urgency.paymentDueSoon);
  }

  if (typeof reminder.dueDate === "string") {
    return t(K.dashboard.urgency.expiresOn, {
      date: formatDate(reminder.dueDate),
    });
  }

  return t(K.dashboard.urgency.expiresSoon);
}

export function DashboardOverviewClient({
  customReminders,
  documents,
  credentials,
  wealth,
  notes,
  initialDriveConnected = false,
  emailImports,
  readiness,
}: DashboardOverviewProps) {
  const { isConnected: liveIsConnected } = useGoogleDriveStatus();
  const { t, formatDate } = useTranslation();
  const isConnected = liveIsConnected || initialDriveConnected;
  const notesSummary = notes ?? { total: 0, pinnedCount: 0, recent: [] };
  const openTasksCount = notesSummary.recent.reduce(
    (sum, item) => sum + Math.max(0, item.checklistTotal - item.checklistCompleted),
    0,
  );

  const credentialCount = credentials.appCount + credentials.bankCount;
  const authenticatorCount = credentials.authenticatorCount ?? 0;
  const pendingEmailDocs = emailImports?.documents ?? 0;
  const pendingEmailTx = emailImports?.transactions ?? 0;
  const pendingEmailRem = emailImports?.reminders ?? 0;
  const pendingEmailTotal = pendingEmailDocs + pendingEmailTx + pendingEmailRem;
  const attentionCount =
    customReminders.length +
    documents.expiring.length +
    wealth.reminders.length +
    pendingEmailTotal;

  const combinedAlerts = [
    ...documents.expiring.map((doc) => ({
      id: `doc-${doc.id}`,
      title: doc.name,
      sub: `${doc.folder?.name || t(K.dashboard.urgency.unfiled)}${doc.expiryDate ? ` · ${t(K.dashboard.urgency.expiresOn, { date: formatDate(doc.expiryDate) })}` : ""}`,
      href: `/my-vault/documents/${doc.id}`,
      badge: getUrgency(doc.expiryDate, t),
      sortTime: doc.expiryDate ? new Date(doc.expiryDate).getTime() : Number.MAX_SAFE_INTEGER,
    })),
    ...customReminders.map((reminder) => {
      const days = Math.ceil(
        (new Date(reminder.dueAt).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) /
          86400000,
      );
      return {
        id: `rem-${reminder.id}`,
        title: reminder.title,
        sub: formatDate(reminder.dueAt),
        href: "/planning-sharing/reminders",
        badge: {
          label:
            days < 0
              ? t(K.dashboard.urgency.overdue, { days: Math.abs(days) })
              : days === 0
                ? t(K.dashboard.urgency.today)
                : t(K.dashboard.urgency.daysLeft, { days }),
          variant: (days < 0 ? "danger" : days <= 3 ? "warning" : "default") as
            "danger" | "warning" | "default",
        },
        sortTime: new Date(reminder.dueAt).getTime(),
      };
    }),
    ...wealth.reminders.map((reminder) => ({
      id: `wealth-${reminder.accountId}-${reminder.reminderType}`,
      title: reminder.accountName,
      sub: getReminderLabel(reminder, t, formatDate),
      href: `/my-vault/wealth/accounts/${reminder.accountId}`,
      badge: {
        label:
          reminder.reminderType === "PAYMENT_DUE"
            ? t(K.dashboard.urgency.payment)
            : t(K.dashboard.urgency.expiry),
        variant: "warning" as const,
      },
      sortTime:
        typeof reminder.dueDate === "string"
          ? new Date(reminder.dueDate).getTime()
          : Number.MAX_SAFE_INTEGER - 1,
    })),
  ].sort((a, b) => a.sortTime - b.sortTime);

  const nonUsdTotals = wealth.summary.currencyTotals.filter((total) => total.currency !== "USD");
  const singleCurrencyTotal = nonUsdTotals.length === 1 ? nonUsdTotals[0] : null;
  const primaryNetWorth = singleCurrencyTotal
    ? singleCurrencyTotal.netWorth
    : wealth.summary.currency === "USD"
      ? 0
      : wealth.summary.netWorth;
  const primaryAssets = singleCurrencyTotal
    ? singleCurrencyTotal.totalAssets
    : wealth.summary.currency === "USD"
      ? 0
      : wealth.summary.totalAssets;
  const primaryLiabilities = singleCurrencyTotal
    ? singleCurrencyTotal.totalLiabilities
    : wealth.summary.currency === "USD"
      ? 0
      : wealth.summary.totalLiabilities;
  const primaryCurrency = singleCurrencyTotal
    ? singleCurrencyTotal.currency
    : wealth.summary.currency === "USD"
      ? "INR"
      : wealth.summary.currency || "INR";

  const totalGross = Math.max(0, primaryAssets) + Math.max(0, primaryLiabilities);
  const assetRatio =
    totalGross > 0 ? Math.round((Math.max(0, primaryAssets) / totalGross) * 100) : 100;

  return (
    <div className="space-y-6">
      <PageHeader
        editorial
        title={t(K.nav.dashboard)}
        icon={<LayoutDashboard className="h-5 w-5" />}
      />

      <LifeAdminChecklist
        foldersCount={documents.folders}
        documentsCount={documents.total}
        hasVault={credentials.hasVault}
        hasRecovery={readiness?.hasRecovery ?? false}
        accountCount={wealth.summary.accountCount}
        remindersCount={readiness?.totalReminders ?? customReminders.length}
        familyCount={readiness?.familyCount ?? 0}
        isDriveConnected={isConnected}
        initialOnboardingCompletedAt={readiness?.onboardingCompletedAt ?? null}
      />

      {pendingEmailTotal > 0 && (
        <section aria-label="Email Sync">
          <Link
            href="/connections/email-sync"
            className="card group flex items-center justify-between gap-3 border-brand/25 bg-brand-subtle/20 px-4 py-3 transition-colors hover:border-brand/50"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-subtle text-brand">
                <Mail className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-text-primary">
                  {pendingEmailTotal} pending email {pendingEmailTotal === 1 ? "import" : "imports"}
                </p>
                <p className="truncate text-xs text-text-muted">
                  {[
                    pendingEmailDocs > 0 ? `${pendingEmailDocs} docs` : null,
                    pendingEmailTx > 0 ? `${pendingEmailTx} transactions` : null,
                    pendingEmailRem > 0 ? `${pendingEmailRem} bills` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}{" "}
                  — Review &amp; Import
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Badge variant="info">Email Sync</Badge>
              <ChevronRight className="h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        </section>
      )}

      {/* Responsive Module Cards — 3 cards row 1 + 2 cards row 2 on desktop */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-6">
        {/* 1. Documents */}
        <section className="card flex flex-col overflow-hidden p-0 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand-subtle text-brand">
                <FileText className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-text-primary">
                  {t(K.nav.documents)}
                </h2>
                <p className="text-xs text-text-muted">{t(K.dashboard.documents.subtitle)}</p>
              </div>
            </div>
            <Link
              href="/my-vault/documents"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              {t(K.dashboard.documents.open)} <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-1 flex-col p-5">
            <div className="grid grid-cols-3 divide-x divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted/45 text-center">
              <div className="px-2 py-2.5">
                <p className="font-mono text-base font-semibold tabular-nums text-brand">
                  {documents.total}
                </p>
                <p className="text-xs font-medium text-text-muted">
                  {t(K.dashboard.documents.statDocuments)}
                </p>
              </div>
              <div className="px-2 py-2.5">
                <p className="font-mono text-base font-semibold tabular-nums text-text-primary">
                  {documents.folders}
                </p>
                <p className="text-xs font-medium text-text-muted">
                  {t(K.dashboard.documents.statFolders)}
                </p>
              </div>
              <div className="px-2 py-2.5">
                <p className="font-mono text-base font-semibold tabular-nums text-success">
                  {documents.aiSummaries}
                </p>
                <p className="text-xs font-medium text-text-muted">
                  {t(K.dashboard.documents.aiReady)}
                </p>
              </div>
            </div>

            <div className="mt-4 flex-1 space-y-1">
              <p className="section-eyebrow px-1 pb-1">{t(K.dashboard.documents.recentUploads)}</p>
              {documents.recent.length === 0 ? (
                <Link
                  href="/my-vault/documents"
                  className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-subtle bg-surface-muted/30 px-4 py-6 text-center text-xs text-text-muted transition-colors hover:border-brand/40 hover:text-text-primary"
                >
                  <span>{t(K.dashboard.documents.emptyUploads)}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-brand">
                    <Plus className="h-3.5 w-3.5" />
                    {t(K.dashboard.documents.open)}
                  </span>
                </Link>
              ) : (
                documents.recent.slice(0, 3).map((doc) => (
                  <Link
                    key={doc.id}
                    href={`/my-vault/documents/${doc.id}`}
                    className="group flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-surface-muted"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-brand/20 bg-brand-subtle text-brand">
                      <FileText className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold text-text-primary">
                        {doc.name}
                      </p>
                      <p className="truncate text-xs text-text-muted">
                        {doc.folder?.name || t(K.dashboard.urgency.unfiled)} ·{" "}
                        {formatDate(doc.createdAt)}
                      </p>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))
              )}
            </div>

            <Link
              href="/my-vault/documents/library"
              className="mt-4 inline-flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2 text-xs font-semibold text-text-secondary transition-colors hover:border-border hover:text-text-primary"
            >
              <span>{t(K.dashboard.documents.browseLibrary)}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* 2. Wealth */}
        <section className="card flex flex-col overflow-hidden p-0 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <Wallet className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <h2 className="text-sm font-medium text-text-primary">{t(K.nav.wealth)}</h2>
                <p className="text-xs text-text-muted">
                  {wealth.summary.accountCount === 1
                    ? t(K.dashboard.wealth.subtitleOne, { count: wealth.summary.accountCount })
                    : t(K.dashboard.wealth.subtitleOther, {
                        count: wealth.summary.accountCount,
                      })}
                </p>
              </div>
            </div>
            <Link
              href="/my-vault/wealth"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              {t(K.common.open)} <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-1 flex-col p-5">
            {nonUsdTotals.length > 1 ? (
              <div className="space-y-2.5">
                {nonUsdTotals.map((total) => (
                  <div
                    key={total.currency}
                    className="rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-text-muted">
                        {t(K.dashboard.wealth.netWorthShort, { currency: total.currency })}
                      </span>
                      <span className="privacy-sensitive font-mono text-sm font-semibold tabular-nums text-text-primary">
                        {formatCurrency(total.netWorth, total.currency)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-text-muted">
                      <span className="privacy-sensitive text-success tabular-nums">
                        +{formatCurrency(total.totalAssets, total.currency)}
                      </span>
                      <span className="privacy-sensitive text-danger tabular-nums">
                        -{formatCurrency(total.totalLiabilities, total.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div>
                <p className="section-eyebrow">
                  {t(K.dashboard.wealth.netWorth, { currency: primaryCurrency })}
                </p>
                <p className="privacy-sensitive mt-1 font-mono text-2xl font-medium leading-8 tracking-tight tabular-nums text-text-primary">
                  {formatCurrency(primaryNetWorth, primaryCurrency)}
                </p>

                {totalGross > 0 && (
                  <div className="mt-3">
                    <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-muted">
                      <div className="bg-success" style={{ width: `${assetRatio}%` }} />
                      <div className="bg-danger" style={{ width: `${100 - assetRatio}%` }} />
                    </div>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-border-subtle bg-surface-muted/45 px-2.5 py-2">
                    <p className="text-xs font-medium text-text-muted">
                      {t(K.dashboard.wealth.assets)}
                    </p>
                    <p className="privacy-sensitive mt-0.5 truncate font-mono text-xs font-medium tabular-nums text-success">
                      {formatCurrency(primaryAssets, primaryCurrency)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border-subtle bg-surface-muted/45 px-2.5 py-2">
                    <p className="text-xs font-medium text-text-muted">
                      {t(K.dashboard.wealth.liabilities)}
                    </p>
                    <p className="privacy-sensitive mt-0.5 truncate font-mono text-xs font-medium tabular-nums text-danger">
                      {formatCurrency(primaryLiabilities, primaryCurrency)}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 flex-1 space-y-1 border-t border-border-subtle pt-3">
              {wealth.accounts.length === 0 ? (
                <Link
                  href="/my-vault/wealth/accounts?action=new"
                  className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-subtle bg-surface-muted/30 px-4 py-5 text-center text-xs text-text-muted transition-colors hover:border-brand/40 hover:text-text-primary"
                >
                  <span>{t(K.dashboard.wealth.empty)}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-brand">
                    <Plus className="h-3.5 w-3.5" />
                    {t(K.common.open)}
                  </span>
                </Link>
              ) : (
                wealth.accounts.slice(0, 2).map((account) => {
                  const liability = isLiabilityType(account.type);
                  return (
                    <Link
                      key={account.id}
                      href={`/my-vault/wealth/accounts/${account.id}`}
                      className="group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-surface-muted"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={cn(
                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border",
                            liability
                              ? "border-danger/20 bg-danger-subtle text-danger"
                              : "border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                          )}
                        >
                          {liability ? (
                            <CreditCard className="h-3.5 w-3.5" strokeWidth={1.5} />
                          ) : (
                            <Wallet className="h-3.5 w-3.5" strokeWidth={1.5} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-text-primary">
                            {account.name}
                          </p>
                          <p className="truncate text-xs capitalize text-text-muted">
                            {account.type.replace(/_/g, " ").toLowerCase()}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "privacy-sensitive shrink-0 font-mono text-xs font-medium tabular-nums",
                          liability ? "text-danger" : "text-text-primary",
                        )}
                      >
                        {formatCurrency(account.currentBalance, account.currency)}
                      </span>
                    </Link>
                  );
                })
              )}
            </div>

            <Link
              href="/my-vault/wealth/accounts"
              className="mt-4 inline-flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-border hover:text-text-primary"
            >
              <span>{t(K.dashboard.wealth.manageAccounts)}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* 3. Credentials */}
        <section className="card flex flex-col overflow-hidden p-0 lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400">
                <Lock className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <h2 className="text-sm font-medium text-text-primary">{t(K.nav.credentials)}</h2>
                <p className="text-xs text-text-muted">
                  {credentials.hasVault
                    ? t(K.dashboard.credentials.securedItems, { count: credentialCount })
                    : t(K.dashboard.credentials.encryptedVault)}
                </p>
              </div>
            </div>
            <Link
              href="/my-vault/credentials"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              {t(K.common.open)} <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-1 flex-col p-5">
            {!credentials.hasVault ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface-muted/35 p-4 text-center">
                <Lock
                  className="mb-2 h-6 w-6 text-purple-600 dark:text-purple-400"
                  strokeWidth={1.5}
                />
                <p className="text-xs font-medium text-text-primary">
                  {t(K.dashboard.credentials.noVaultTitle)}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-text-muted">
                  {t(K.dashboard.credentials.noVaultBody)}
                </p>
              </div>
            ) : (
              <div className="flex-1 space-y-4">
                <div className="grid grid-cols-3 divide-x divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted/45 text-center">
                  <Link
                    href="/my-vault/credentials/account"
                    className="px-2 py-2.5 transition-colors hover:bg-surface-muted"
                  >
                    <p className="font-mono text-base font-medium tabular-nums text-text-primary">
                      {credentials.appCount}
                    </p>
                    <p className="text-xs font-medium text-text-muted">
                      {t(K.dashboard.credentials.apps)}
                    </p>
                  </Link>
                  <Link
                    href="/my-vault/credentials/bank"
                    className="px-2 py-2.5 transition-colors hover:bg-surface-muted"
                  >
                    <p className="font-mono text-base font-medium tabular-nums text-text-primary">
                      {credentials.bankCount}
                    </p>
                    <p className="text-xs font-medium text-text-muted">
                      {t(K.dashboard.credentials.banks)}
                    </p>
                  </Link>
                  <Link
                    href="/my-vault/credentials?tab=AUTH"
                    className="px-2 py-2.5 transition-colors hover:bg-surface-muted"
                  >
                    <p className="font-mono text-base font-medium tabular-nums text-brand">
                      {authenticatorCount}
                    </p>
                    <p className="text-xs font-medium text-text-muted">2FA</p>
                  </Link>
                </div>

                <dl className="divide-y divide-border-subtle rounded-lg border border-border-subtle text-xs">
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <dt className="flex items-center gap-1.5 text-text-muted">
                      <ShieldCheck className="h-3.5 w-3.5 text-success" strokeWidth={1.5} />
                      {t(K.dashboard.credentials.cipher)}
                    </dt>
                    <dd className="font-mono text-xs font-medium text-text-primary">AES-256-GCM</dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <dt className="flex items-center gap-1.5 text-text-muted">
                      <Star className="h-3.5 w-3.5 text-warning" strokeWidth={1.5} />{" "}
                      {t(K.dashboard.credentials.favorites)}
                    </dt>
                    <dd className="font-mono font-medium tabular-nums text-text-primary">
                      {credentials.favoriteCount}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2.5">
                    <dt className="flex items-center gap-1.5 text-text-muted">
                      <Users className="h-3.5 w-3.5 text-text-muted" strokeWidth={1.5} />{" "}
                      {t(K.dashboard.credentials.sharedWithYou)}
                    </dt>
                    <dd className="font-mono font-medium tabular-nums text-text-primary">
                      {credentials.sharedCount}
                    </dd>
                  </div>
                </dl>
              </div>
            )}

            <Link
              href="/my-vault/credentials"
              className="mt-4 inline-flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-border hover:text-text-primary"
            >
              <span>{t(K.dashboard.credentials.manage)}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* 4. Reminders */}
        <section className="card flex flex-col overflow-hidden p-0 lg:col-span-3">
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <BellRing className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <h2 className="text-sm font-medium text-text-primary">{t(K.nav.reminders)}</h2>
                <p className="text-xs text-text-muted">
                  {attentionCount === 0
                    ? t(K.dashboard.reminders.allClear)
                    : attentionCount === 1
                      ? t(K.dashboard.reminders.upcomingOne, { count: attentionCount })
                      : t(K.dashboard.reminders.upcomingOther, { count: attentionCount })}
                </p>
              </div>
            </div>
            <Link
              href="/planning-sharing/reminders"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              {t(K.common.open)} <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-1 flex-col p-5">
            <div className="grid grid-cols-3 divide-x divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted/45 text-center">
              <div className="px-2 py-2.5">
                <p className="font-mono text-base font-medium tabular-nums text-text-primary">
                  {customReminders.length}
                </p>
                <p className="text-xs font-medium text-text-muted">
                  {t(K.dashboard.reminders.tasks)}
                </p>
              </div>
              <div className="px-2 py-2.5">
                <p className="font-mono text-base font-medium tabular-nums text-warning">
                  {documents.expiring.length}
                </p>
                <p className="text-xs font-medium text-text-muted">
                  {t(K.dashboard.reminders.expiring)}
                </p>
              </div>
              <div className="px-2 py-2.5">
                <p className="font-mono text-base font-medium tabular-nums text-danger">
                  {wealth.reminders.length}
                </p>
                <p className="text-xs font-medium text-text-muted">
                  {t(K.dashboard.reminders.dues)}
                </p>
              </div>
            </div>

            <div className="mt-4 flex-1 space-y-1">
              <p className="section-eyebrow px-1 pb-1">
                {t(K.dashboard.reminders.upcomingSchedule)}
              </p>
              {combinedAlerts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-subtle bg-surface-muted/30 px-4 py-6 text-center text-xs text-text-muted">
                  {t(K.dashboard.reminders.empty)}
                </div>
              ) : (
                combinedAlerts.slice(0, 3).map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="group flex items-center justify-between gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-surface-muted"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-warning/25 bg-warning-subtle text-warning">
                        <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-text-primary">
                          {item.title}
                        </p>
                        <p className="truncate font-mono text-xs tabular-nums text-text-muted">
                          {item.sub}
                        </p>
                      </div>
                    </div>
                    <Badge variant={item.badge.variant} className="shrink-0">
                      {item.badge.label}
                    </Badge>
                  </Link>
                ))
              )}
            </div>

            <Link
              href="/planning-sharing/reminders"
              className="mt-4 inline-flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-border hover:text-text-primary"
            >
              <span>{t(K.dashboard.reminders.manage)}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        {/* 5. Notes */}
        <section className="card flex flex-col overflow-hidden p-0 md:col-span-2 lg:col-span-3">
          <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-teal-500/10 text-teal-600 dark:text-teal-400">
                <StickyNote className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <h2 className="text-sm font-medium text-text-primary">{t(K.nav.notes)}</h2>
                <p className="text-xs text-text-muted">
                  {notesSummary.total === 0
                    ? t(K.dashboard.notes.subtitleEmpty)
                    : notesSummary.total === 1
                      ? t(K.dashboard.notes.activePagesOne, { count: notesSummary.total })
                      : t(K.dashboard.notes.activePagesOther, { count: notesSummary.total })}
                </p>
              </div>
            </div>
            <Link
              href="/my-vault/notes"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              {t(K.common.open)} <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-1 flex-col p-5">
            <div className="grid grid-cols-3 divide-x divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted/45 text-center">
              <div className="px-2 py-2.5">
                <p className="font-mono text-base font-medium tabular-nums text-text-primary">
                  {notesSummary.total}
                </p>
                <p className="text-xs font-medium text-text-muted">{t(K.dashboard.notes.pages)}</p>
              </div>
              <div className="px-2 py-2.5">
                <p className="font-mono text-base font-medium tabular-nums text-teal-600 dark:text-teal-400">
                  {notesSummary.pinnedCount}
                </p>
                <p className="text-xs font-medium text-text-muted">{t(K.dashboard.notes.pinned)}</p>
              </div>
              <div className="px-2 py-2.5">
                <p className="font-mono text-base font-medium tabular-nums text-brand">
                  {openTasksCount}
                </p>
                <p className="text-xs font-medium text-text-muted">
                  {t(K.dashboard.notes.openTasks)}
                </p>
              </div>
            </div>

            <div className="mt-4 flex-1 space-y-1">
              <div className="flex items-center justify-between px-1 pb-1">
                <p className="section-eyebrow">{t(K.dashboard.notes.recentPinned)}</p>
                <Link
                  href="/my-vault/notes?action=new"
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                >
                  <Plus className="h-3 w-3" /> {t(K.dashboard.notes.newNote)}
                </Link>
              </div>
              {notesSummary.recent.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border-subtle bg-surface-muted/30 px-4 py-6 text-center text-xs text-text-muted">
                  {t(K.dashboard.notes.empty)}
                </div>
              ) : (
                notesSummary.recent.slice(0, 3).map((note) => {
                  const hexColor = note.color?.startsWith("#") ? note.color : null;
                  return (
                    <Link
                      key={note.id}
                      href={`/my-vault/notes?noteId=${note.id}`}
                      className="group flex items-center justify-between gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-surface-muted"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-teal-500/20 bg-teal-500/10 text-teal-600 dark:text-teal-400"
                          style={
                            hexColor
                              ? {
                                  borderColor: `${hexColor}40`,
                                  backgroundColor: `${hexColor}18`,
                                  color: hexColor,
                                }
                              : undefined
                          }
                        >
                          {note.isPinned ? (
                            <Pin className="h-3.5 w-3.5" strokeWidth={1.5} />
                          ) : (
                            <StickyNote className="h-3.5 w-3.5" strokeWidth={1.5} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-text-primary">
                            {note.title}
                          </p>
                          <p className="truncate text-xs text-text-muted">
                            {note.snippet ||
                              t(K.dashboard.notes.updatedOn, {
                                date: formatDate(note.updatedAt),
                              })}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {note.checklistTotal > 0 && (
                          <span className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-muted px-1.5 py-0.5 font-mono text-xs tabular-nums text-text-secondary">
                            <CheckSquare className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                            {note.checklistCompleted}/{note.checklistTotal}
                          </span>
                        )}
                        <ChevronRight className="h-3.5 w-3.5 text-text-muted transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </Link>
                  );
                })
              )}
            </div>

            <Link
              href="/my-vault/notes"
              className="mt-4 inline-flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-border hover:text-text-primary"
            >
              <span>{t(K.dashboard.notes.manage)}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
