"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { TransactionList } from "@/components/my-vault/wealth/TransactionList";
import { DocumentLinkPicker } from "@/components/ui/DocumentLinkPicker";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";

const AccountFormModal = dynamic(
  () => import("@/components/my-vault/wealth/AccountFormModal").then((mod) => mod.AccountFormModal),
  { ssr: false },
);
const AssetFormModal = dynamic(
  () => import("@/components/my-vault/wealth/AssetFormModal").then((mod) => mod.AssetFormModal),
  { ssr: false },
);
const TransactionFormModal = dynamic(
  () =>
    import("@/components/my-vault/wealth/TransactionFormModal").then(
      (mod) => mod.TransactionFormModal,
    ),
  { ssr: false },
);
const MergeAccountModal = dynamic(
  () =>
    import("@/components/my-vault/wealth/MergeAccountModal").then((mod) => mod.MergeAccountModal),
  { ssr: false },
);
const StatementImportClient = dynamic(
  () =>
    import("@/app/(app)/my-vault/wealth/statements/import/StatementImportClient").then(
      (mod) => mod.StatementImportClient,
    ),
  { ssr: false },
);
import {
  AlertTriangle,
  BellRing,
  Briefcase,
  Building2,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  CreditCard,
  Edit,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Gem,
  Gift,
  GitMerge,
  Home,
  Landmark,
  Link2,
  Loader2,
  type LucideIcon,
  Mail,
  Package,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from "lucide-react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton } from "@/components/ui/CommandBar";
import { Modal } from "@/components/ui/Modal";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Tab, Tabs } from "@/components/ui/Tabs";
import { GIFT_CARD_ACCOUNT_TYPES, WEALTH_ACCOUNT_TYPES } from "@/lib/constants";
import {
  calculateAccountInterestAmount,
  formatAccountDuration,
  formatCurrency,
  formatWealthAccountType,
  isLiabilityType,
  isPhysicalAssetType,
  type WealthAccountType,
} from "@/lib/wealth";
import type { BrokerConnectionDTO, WealthAccountDTO, WealthTransactionDTO } from "@/types";
const accountIcons: Record<WealthAccountType, LucideIcon> = {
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

const statusColors: Record<string, string> = {
  ACTIVE: "bg-success-subtle text-success",
  INACTIVE: "bg-warning-subtle text-warning",
  CLOSED: "bg-surface-muted text-text-muted",
  FROZEN: "bg-danger-subtle text-danger",
};

interface AccountDetailClientProps {
  account: WealthAccountDTO & { transactions: WealthTransactionDTO[] };
  linkedBrokers?: BrokerConnectionDTO[];
  readOnly?: boolean;
  familyOwner?: { id: string; name: string | null; email: string | null } | null;
  initialTotal?: number;
}

export function AccountDetailClient({
  account,
  linkedBrokers = [],
  readOnly = false,
  familyOwner = null,
  initialTotal,
}: AccountDetailClientProps) {
  const { t, formatDate, formatDateTime, formatNumber } = useTranslation();
  const { toast, confirmAction } = useFeedback();
  const router = useRouter();
  const demo = useDemo();
  const [isSyncingBroker, setIsSyncingBroker] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isMergeOpen, setIsMergeOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<"statement" | "broker-csv">(
    account.type === "STOCK_PORTFOLIO" || account.type === "MUTUAL_FUND"
      ? "broker-csv"
      : "statement",
  );
  const [csvText, setCsvText] = useState("");
  const [csvFilename, setCsvFilename] = useState("");
  const [csvImporting, setCsvImporting] = useState(false);
  const [activeSectionTab, setActiveSectionTab] = useState<"holdings" | "transactions">(
    account.holdings && account.holdings.length > 0 ? "holdings" : "transactions",
  );
  const [availableAccounts, setAvailableAccounts] = useState<WealthAccountDTO[]>([]);
  const [isFetchingAccounts, setIsFetchingAccounts] = useState(false);
  const [isAddTransactionOpen, setIsAddTransactionOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<WealthTransactionDTO | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showPin, setShowPin] = useState(false);
  const [linkedDocuments, setLinkedDocuments] = useState(account.linkedDocuments || []);
  const [showDocLinker, setShowDocLinker] = useState(false);
  const [linkingDoc, setLinkingDoc] = useState(false);

  // Paginated transactions
  const [transactions, setTransactions] = useState<WealthTransactionDTO[]>(
    account.transactions || [],
  );
  const [totalTransactions, setTotalTransactions] = useState<number>(
    initialTotal ?? (account.transactions?.length || 0),
  );
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [isLoadingPage, setIsLoadingPage] = useState(false);

  const fetchPage = useCallback(
    async (newPage: number) => {
      setIsLoadingPage(true);
      try {
        const res = await fetch(
          `/api/wealth/accounts/${account.id}/transactions?limit=${pageSize}&offset=${(newPage - 1) * pageSize}`,
        );
        if (res.ok) {
          const data = await res.json();
          setTransactions(data.transactions || []);
          if (typeof data.total === "number") setTotalTransactions(data.total);
          setPage(newPage);
        }
      } catch (e) {
        console.error("Failed to fetch transactions page", e);
      } finally {
        setIsLoadingPage(false);
      }
    },
    [account.id, pageSize],
  );

  const refreshTransactions = useCallback(
    async (targetPage = 1) => {
      router.refresh();
      await fetchPage(targetPage);
    },
    [router, fetchPage],
  );

  const [prevAccount, setPrevAccount] = useState(account);
  if (account !== prevAccount) {
    setPrevAccount(account);
    if (account.transactions) {
      setTransactions(account.transactions);
    }
    setLinkedDocuments(account.linkedDocuments || []);
  }

  const [prevTotal, setPrevTotal] = useState(initialTotal);
  if (initialTotal !== prevTotal) {
    setPrevTotal(initialTotal);
    if (typeof initialTotal === "number") {
      setTotalTransactions(initialTotal);
    }
  }

  const statusColor = statusColors[account.status] || statusColors.INACTIVE;
  const liability = isLiabilityType(account.type);
  const isPhysicalAsset = isPhysicalAssetType(account.type);
  const duration = formatAccountDuration(account.startDate, account.endDate);
  const interestAmount = calculateAccountInterestAmount(account);
  const accountTypeLabel = (type: string) =>
    (WEALTH_ACCOUNT_TYPES as readonly string[]).includes(type)
      ? t(`wealth.accountTypes.${type as WealthAccountType}`)
      : formatWealthAccountType(type);

  const isAutoDiscovered =
    account.name.includes("(Auto-Discovered)") ||
    account.name.includes("(Discovered)") ||
    account.notes?.includes("Auto-created by email");

  const handleOpenMerge = async () => {
    setIsMergeOpen(true);
    setIsFetchingAccounts(true);
    try {
      const res = await fetch("/api/wealth/accounts");
      const data = await res.json();
      if (res.ok && Array.isArray(data.accounts)) {
        setAvailableAccounts(data.accounts);
      }
    } catch (err) {
      console.error("Failed to load accounts for merge:", err);
    } finally {
      setIsFetchingAccounts(false);
    }
  };

  const WEALTH_STATUS_LABEL_KEYS: Partial<Record<string, TranslationKey>> = {
    ACTIVE: K.wealth.status.active,
    INACTIVE: K.wealth.status.inactive,
    CLOSED: K.wealth.status.closed,
    FROZEN: K.wealth.status.frozen,
  };

  type CopyFieldKey =
    "accountNumberUan" | "cardCodeNumber" | "accountNumber" | "isin" | "dematAccount" | "pin";

  const handleCopy = async (value: string, fieldKey: CopyFieldKey) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldKey);
      toast(
        t(K.wealth.accountDetail.copiedToClipboard, {
          field: t(`wealth.accountDetail.${fieldKey}`),
        }),
        "success",
      );
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast(t(K.wealth.accountDetail.copyFailed), "error");
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/wealth/accounts/${account.id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || t(K.wealth.accountDetail.deleteFailedAccount));
      }

      const targetRoute = isPhysicalAsset ? "/my-vault/wealth/assets" : "/my-vault/wealth/accounts";
      if (demo.isDemo) {
        demo.navigate(targetRoute);
      } else {
        router.push(targetRoute);
        router.refresh();
      }
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : isPhysicalAsset
            ? t(K.wealth.accountDetail.deleteFailedAsset)
            : t(K.wealth.accountDetail.deleteFailedAccount),
      );
      setIsDeleting(false);
    }
  };

  const handleDeleteTransaction = async (transaction: WealthTransactionDTO) => {
    if (
      !(await confirmAction({
        title: t(K.wealth.accountDetail.deleteTransactionTitle),
        description: t(K.wealth.accountDetail.deleteTransactionDesc),
        confirmLabel: t(K.wealth.accountDetail.deleteTransactionConfirm),
        tone: "danger",
      }))
    )
      return;
    try {
      const res = await fetch(`/api/wealth/accounts/${account.id}/transactions/${transaction.id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t(K.wealth.accountDetail.deleteTransactionFailed));
      }
      await refreshTransactions(page);
      toast(t(K.wealth.accountDetail.transactionDeleted), "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : t(K.wealth.accountDetail.deleteTransactionFailed),
        "error",
      );
    }
  };

  const handleSyncLinkedBroker = async (broker: BrokerConnectionDTO) => {
    setIsSyncingBroker(true);
    try {
      const res = await fetch(`/api/integrations/brokers/${broker.id}/sync`, {
        method: "POST",
        headers: csrfHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || t(K.wealth.accountDetail.brokerSyncFailed));
      }
      if (data.result?.status === "RECONNECT_REQUIRED") {
        toast(data.result.error || t(K.wealth.accountDetail.brokerSessionExpired), "info");
      } else {
        toast(t(K.wealth.accountDetail.brokerSynced), "success");
      }
      await refreshTransactions(1);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : t(K.wealth.accountDetail.syncBrokerFailed),
        "error",
      );
    } finally {
      setIsSyncingBroker(false);
    }
  };

  return (
    <>
      <div className="space-y-3">
        <div className="space-y-3">
          <PageHeader
            breadcrumbs={
              familyOwner
                ? [
                    { label: t(K.nav.family), href: "/planning-sharing/family" },
                    {
                      label: t(K.wealth.accountDetail.familyWealth, {
                        name:
                          familyOwner.name ||
                          familyOwner.email ||
                          t(K.wealth.accountDetail.familyMemberFallback),
                      }),
                      href: `/planning-sharing/family/${familyOwner.id}/wealth`,
                    },
                    { label: account.name },
                  ]
                : [
                    { label: t(K.nav.dashboard), href: "/dashboard" },
                    { label: t(K.nav.wealth), href: "/my-vault/wealth" },
                    {
                      label: isPhysicalAsset ? t(K.nav.assets) : t(K.nav.accounts),
                      href: isPhysicalAsset
                        ? "/my-vault/wealth/assets"
                        : "/my-vault/wealth/accounts",
                    },
                    { label: account.name },
                  ]
            }
            title={account.name}
            icon={(() => {
              const Icon = accountIcons[account.type as keyof typeof accountIcons] || Building2;
              return <Icon className="h-5 w-5" />;
            })()}
          />

          {!readOnly && (
            <CommandBar
              farItems={
                <CommandBarButton
                  danger
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => setIsDeleteOpen(true)}
                >
                  {t(K.common.delete)}
                </CommandBarButton>
              }
            >
              <CommandBarButton
                primary
                icon={<Edit className="h-3.5 w-3.5 text-white" />}
                onClick={() => setIsEditOpen(true)}
              >
                {isPhysicalAsset
                  ? t(K.wealth.accountDetail.editAsset)
                  : t(K.wealth.accountDetail.editAccount)}
              </CommandBarButton>
              {!isPhysicalAsset && (
                <>
                  <CommandBarButton
                    icon={<Upload className="h-3.5 w-3.5" />}
                    onClick={() => setIsImportOpen(true)}
                  >
                    {t(K.wealth.accountDetail.importStatement)}
                  </CommandBarButton>
                  <CommandBarButton
                    icon={<GitMerge className="h-3.5 w-3.5" />}
                    onClick={handleOpenMerge}
                  >
                    {t(K.wealth.accountDetail.merge)}
                  </CommandBarButton>
                </>
              )}
              {linkedBrokers.map((broker) => {
                const needsReconnect =
                  broker.authMode === "OAUTH_DAILY" &&
                  (broker.status !== "CONNECTED" ||
                    !broker.hasAccessToken ||
                    broker.isTokenExpired);
                if (needsReconnect) {
                  const href =
                    broker.provider === "ZERODHA"
                      ? `/api/integrations/brokers/zerodha/connect?connectionId=${encodeURIComponent(broker.id)}`
                      : `/api/integrations/brokers/upstox/connect?connectionId=${encodeURIComponent(broker.id)}`;
                  return (
                    <CommandBarButton
                      key={broker.id}
                      icon={<Link2 className="h-3.5 w-3.5" />}
                      item={{
                        key: `reconnect-${broker.id}`,
                        label: t(K.wealth.accountDetail.reconnect, { label: broker.label }),
                        href,
                      }}
                    />
                  );
                }
                return (
                  <CommandBarButton
                    key={broker.id}
                    icon={
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isSyncingBroker ? "animate-spin" : ""}`}
                      />
                    }
                    onClick={() => handleSyncLinkedBroker(broker)}
                    disabled={isSyncingBroker}
                  >
                    {isSyncingBroker
                      ? t(K.wealth.accountDetail.syncing)
                      : t(K.wealth.accountDetail.sync, { label: broker.label })}
                  </CommandBarButton>
                );
              })}
            </CommandBar>
          )}
        </div>
      </div>

      {isAutoDiscovered && !readOnly && (
        <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl border border-brand/20 bg-brand-subtle p-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
              <Mail className="h-4 w-4" strokeWidth={1.5} />
            </div>
            <div>
              <p className="text-[13px] font-semibold text-text-primary">
                {t(K.wealth.accountDetail.autoDiscoveredTitle)}
              </p>
              <p className="text-[11px] text-text-muted">
                {t(K.wealth.accountDetail.autoDiscoveredDesc)}
              </p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={handleOpenMerge} className="shrink-0">
            <GitMerge className="h-3.5 w-3.5" />
            {t(K.wealth.accountDetail.mergeAccount)}
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <Card className="overflow-hidden p-0">
            <div className="flex items-center gap-3 border-b border-border-subtle px-5 py-4">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md border ${
                  liability
                    ? "border-danger/20 bg-danger-subtle text-danger"
                    : "border-brand/15 bg-brand-subtle text-brand"
                }`}
              >
                {(function () {
                  const Icon = accountIcons[account.type as keyof typeof accountIcons] || Building2;
                  return <Icon className="h-5 w-5" />;
                })()}
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  className="break-words line-clamp-2 text-[13px] font-semibold text-text-primary"
                  title={account.name}
                >
                  {account.name}
                </h3>
                <p className="truncate text-[11px] text-text-muted">
                  {accountTypeLabel(account.type)}
                </p>
              </div>
              <Badge className={statusColor}>
                {t(WEALTH_STATUS_LABEL_KEYS[account.status] ?? K.wealth.status.inactive)}
              </Badge>
            </div>

            <dl className="divide-y divide-border-subtle">
              <div className="flex items-center justify-between gap-4 px-5 py-3">
                <dt className="text-[11px] text-text-muted">
                  {liability
                    ? t(K.wealth.accountDetail.outstandingBalance)
                    : isPhysicalAsset
                      ? t(K.wealth.accountDetail.currentValuation)
                      : t(K.wealth.accountDetail.currentBalance)}
                </dt>
                <dd
                  className={`privacy-sensitive text-lg font-semibold ${
                    liability ? "text-danger" : "text-text-primary"
                  }`}
                >
                  {formatCurrency(account.currentBalance, account.currency)}
                </dd>
              </div>

              {account.creditLimit !== null && account.creditLimit !== undefined && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.creditLimit)}
                  </dt>
                  <dd className="privacy-sensitive text-[13px] font-medium text-text-primary">
                    {formatCurrency(account.creditLimit, account.currency)}
                  </dd>
                </div>
              )}

              {account.accountNumber && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {account.type === "PF"
                      ? t(K.wealth.accountDetail.accountNumberUan)
                      : GIFT_CARD_ACCOUNT_TYPES.includes(account.type)
                        ? t(K.wealth.accountDetail.cardCodeNumber)
                        : t(K.wealth.accountDetail.accountNumber)}
                  </dt>
                  <dd className="flex items-center gap-1.5 truncate font-mono text-[12px] font-medium text-text-primary">
                    <span>{account.accountNumber}</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          account.accountNumber!,
                          account.type === "PF"
                            ? "accountNumberUan"
                            : GIFT_CARD_ACCOUNT_TYPES.includes(account.type)
                              ? "cardCodeNumber"
                              : "accountNumber",
                        )
                      }
                      className="rounded p-1 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
                      aria-label={t(K.wealth.accountDetail.copyAria, {
                        field: t(
                          `wealth.accountDetail.${
                            account.type === "PF"
                              ? "accountNumberUan"
                              : GIFT_CARD_ACCOUNT_TYPES.includes(account.type)
                                ? "cardCodeNumber"
                                : "accountNumber"
                          }`,
                        ),
                      })}
                    >
                      {copiedField === "accountNumber" ||
                      copiedField === "accountNumberUan" ||
                      copiedField === "cardCodeNumber" ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              )}

              {(account.provider || account.bankName) && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {isPhysicalAsset
                      ? t(K.wealth.accountDetail.custodianLocation)
                      : t(K.wealth.accountDetail.bankProvider)}
                  </dt>
                  <dd className="truncate text-[13px] font-medium text-text-primary">
                    {account.provider || account.bankName}
                  </dd>
                </div>
              )}

              {account.branchName && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.branch)}
                  </dt>
                  <dd className="truncate text-[13px] font-medium text-text-primary">
                    {account.branchName}
                  </dd>
                </div>
              )}

              {account.billingCycle && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.billingCycle)}
                  </dt>
                  <dd className="truncate text-[13px] font-medium text-text-primary">
                    {account.billingCycle}
                  </dd>
                </div>
              )}

              {account.dueDate !== null && account.dueDate !== undefined && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {account.type === "LOAN"
                      ? t(K.wealth.accountDetail.emiDueDay)
                      : t(K.wealth.accountDetail.dueDateDay)}
                  </dt>
                  <dd className="text-[13px] font-medium text-text-primary">{account.dueDate}</dd>
                </div>
              )}

              {account.loanType && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.loanType)}
                  </dt>
                  <dd className="truncate text-[13px] font-medium text-text-primary">
                    {account.loanType}
                  </dd>
                </div>
              )}

              {account.interestRate !== null && account.interestRate !== undefined && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.interestRate)}
                  </dt>
                  <dd className="text-[13px] font-medium text-text-primary">
                    {Number(account.interestRate)}%
                  </dd>
                </div>
              )}

              {account.emiAmount !== null && account.emiAmount !== undefined && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {account.type === "RECURRING_DEPOSIT"
                      ? t(K.wealth.accountDetail.monthlyInstallment)
                      : t(K.wealth.accountDetail.emi)}
                  </dt>
                  <dd className="text-[13px] font-medium text-text-primary">
                    {formatCurrency(account.emiAmount, account.currency)}
                  </dd>
                </div>
              )}

              {account.tenureMonths !== null && account.tenureMonths !== undefined && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.tenureMonths)}
                  </dt>
                  <dd className="text-[13px] font-medium text-text-primary">
                    {account.tenureMonths}
                  </dd>
                </div>
              )}

              {account.startDate && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {isPhysicalAsset
                      ? t(K.wealth.accountDetail.acquisitionDate)
                      : t(K.wealth.accountDetail.startDate)}
                  </dt>
                  <dd className="text-[13px] font-medium text-text-primary">
                    {formatDate(account.startDate)}
                  </dd>
                </div>
              )}

              {account.endDate && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.endDate)}
                  </dt>
                  <dd className="text-[13px] font-medium text-text-primary">
                    {formatDate(account.endDate)}
                  </dd>
                </div>
              )}

              {duration && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.duration)}
                  </dt>
                  <dd className="text-[13px] font-medium text-text-primary">{duration}</dd>
                </div>
              )}

              {account.maturityAmount !== null && account.maturityAmount !== undefined && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.maturityAmount)}
                  </dt>
                  <dd className="text-[13px] font-medium text-text-primary">
                    {formatCurrency(
                      account.maturityAmount,
                      account.currency,
                      Number.isInteger(Number(account.maturityAmount)) ? 0 : 2,
                    )}
                  </dd>
                </div>
              )}

              {interestAmount !== null && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.interestAmount)}
                  </dt>
                  <dd
                    className={`text-[13px] font-medium ${
                      interestAmount > 0 ? "text-success" : "text-text-primary"
                    }`}
                  >
                    {formatCurrency(
                      interestAmount,
                      account.currency,
                      Number.isInteger(interestAmount) ? 0 : 2,
                    )}
                  </dd>
                </div>
              )}

              {account.expiryDate && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.expiryDate)}
                  </dt>
                  <dd className="text-[13px] font-medium text-text-primary">
                    {formatDate(account.expiryDate)}
                  </dd>
                </div>
              )}

              {account.isin && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">{t(K.wealth.accountDetail.isin)}</dt>
                  <dd className="flex items-center gap-1.5 truncate font-mono text-[12px] font-medium text-text-primary">
                    <span>{account.isin}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(account.isin!, "isin")}
                      className="rounded p-1 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
                      aria-label={t(K.wealth.accountDetail.copyAria, {
                        field: t(K.wealth.accountDetail.isin),
                      })}
                    >
                      {copiedField === "isin" ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              )}

              {account.broker && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.broker)}
                  </dt>
                  <dd className="truncate text-[13px] font-medium text-text-primary">
                    {account.broker}
                  </dd>
                </div>
              )}

              {account.dematAccount && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.dematAccount)}
                  </dt>
                  <dd className="flex items-center gap-1.5 truncate font-mono text-[12px] font-medium text-text-primary">
                    <span>{account.dematAccount}</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(account.dematAccount!, "dematAccount")}
                      className="rounded p-1 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
                      aria-label={t(K.wealth.accountDetail.copyAria, {
                        field: t(K.wealth.accountDetail.dematAccount),
                      })}
                    >
                      {copiedField === "dematAccount" ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              )}

              {account.tags && account.tags.length > 0 && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">{t(K.wealth.accountDetail.tags)}</dt>
                  <dd className="flex flex-wrap gap-1">
                    {account.tags.map((tag) => (
                      <Badge key={tag} variant="default">
                        {tag}
                      </Badge>
                    ))}
                  </dd>
                </div>
              )}

              {account.pin && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">{t(K.wealth.accountDetail.pin)}</dt>
                  <dd className="flex items-center gap-1.5 truncate font-mono text-[12px] font-medium text-text-primary">
                    <span>
                      {showPin ? account.pin : "•".repeat(Math.min(account.pin.length, 8))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPin((prev) => !prev)}
                      className="rounded p-1 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
                      aria-label={
                        showPin
                          ? t(K.wealth.accountDetail.hidePin)
                          : t(K.wealth.accountDetail.showPin)
                      }
                    >
                      {showPin ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(account.pin!, "pin")}
                      className="rounded p-1 text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
                      aria-label={t(K.wealth.accountDetail.copyAria, {
                        field: t(K.wealth.accountDetail.pin),
                      })}
                    >
                      {copiedField === "pin" ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              )}

              {account.category && (
                <div className="flex items-center justify-between gap-4 px-5 py-2.5">
                  <dt className="text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.category)}
                  </dt>
                  <dd>
                    <Badge variant="default">{account.category}</Badge>
                  </dd>
                </div>
              )}

              {account.notes && (
                <div className="px-5 py-3">
                  <dt className="mb-1 text-[11px] text-text-muted">
                    {t(K.wealth.accountDetail.notes)}
                  </dt>
                  <dd className="whitespace-pre-wrap text-[12px] leading-relaxed text-text-secondary">
                    {account.notes}
                  </dd>
                </div>
              )}
            </dl>
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-brand" />
                <h2 className="text-[13px] font-semibold text-text-primary">
                  {t(K.wealth.accountDetail.linkedDocsTitle)}
                </h2>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setShowDocLinker((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-brand transition-colors hover:bg-brand-subtle/60"
                >
                  <Plus className="h-3 w-3" />
                  {t(K.wealth.accountDetail.linkDoc)}
                </button>
              )}
            </div>

            <div className="space-y-3 p-4">
              {showDocLinker && !readOnly && (
                <div className="rounded-lg border border-border-subtle bg-surface-muted/40 p-2.5">
                  <DocumentLinkPicker
                    value={null}
                    excludeDocumentIds={linkedDocuments.map((l) => l.documentId)}
                    placeholder={
                      linkingDoc
                        ? t(K.wealth.accountDetail.linking)
                        : t(K.wealth.accountDetail.searchDocToLink)
                    }
                    onChange={async (docId) => {
                      if (!docId || linkingDoc) return;
                      setLinkingDoc(true);
                      try {
                        const res = await fetch(`/api/wealth/accounts/${account.id}/documents`, {
                          method: "POST",
                          headers: csrfHeaders({ "Content-Type": "application/json" }),
                          body: JSON.stringify({ documentId: docId }),
                        });
                        const data = await res.json();
                        if (!res.ok)
                          throw new Error(data.error || t(K.wealth.accountDetail.linkDocFailed));
                        if (data.link) {
                          setLinkedDocuments((prev) => [
                            data.link,
                            ...prev.filter((item) => item.documentId !== docId),
                          ]);
                        }
                        setShowDocLinker(false);
                        toast(t(K.wealth.accountDetail.docLinked), "success");
                      } catch (err) {
                        toast(
                          err instanceof Error
                            ? err.message
                            : t(K.wealth.accountDetail.linkDocFailed),
                          "error",
                        );
                      } finally {
                        setLinkingDoc(false);
                      }
                    }}
                  />
                </div>
              )}

              <div>
                <p className="mb-1.5 text-[11px] font-medium text-text-muted">
                  {t(K.wealth.accountDetail.documents)}
                </p>
                {linkedDocuments.length === 0 ? (
                  <p className="text-xs text-text-muted">
                    {t(K.wealth.accountDetail.noDocsLinked)}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {linkedDocuments.map((link) => (
                      <div
                        key={link.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/30 px-2.5 py-2"
                      >
                        <Link
                          href={`/my-vault/documents/${link.document.id}`}
                          className="flex min-w-0 items-center gap-2 text-xs font-medium text-text-primary hover:text-brand hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0 text-brand" />
                          <span className="truncate">{link.document.name}</span>
                        </Link>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await fetch(
                                  `/api/wealth/accounts/${account.id}/documents?documentId=${encodeURIComponent(link.documentId)}`,
                                  {
                                    method: "DELETE",
                                    headers: csrfHeaders(),
                                  },
                                );
                                if (!res.ok)
                                  throw new Error(t(K.wealth.accountDetail.unlinkDocFailed));
                                setLinkedDocuments((prev) =>
                                  prev.filter((item) => item.documentId !== link.documentId),
                                );
                                toast(t(K.wealth.accountDetail.docUnlinked), "success");
                              } catch (err) {
                                toast(
                                  err instanceof Error
                                    ? err.message
                                    : t(K.wealth.accountDetail.unlinkDocFailed),
                                  "error",
                                );
                              }
                            }}
                            aria-label={t(K.wealth.accountDetail.unlinkAria, {
                              name: link.document.name,
                            })}
                            className="rounded p-1 text-text-muted transition-colors hover:bg-danger-subtle hover:text-danger"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-border-subtle pt-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <p className="text-[11px] font-medium text-text-muted">
                    {t(K.wealth.accountDetail.reminders)}
                  </p>
                  {!readOnly && (
                    <Link
                      href={`/planning-sharing/reminders?action=new&wealthAccountId=${encodeURIComponent(account.id)}`}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
                    >
                      <Plus className="h-3 w-3" />
                      {t(K.wealth.accountDetail.addReminder)}
                    </Link>
                  )}
                </div>
                {!account.reminders || account.reminders.length === 0 ? (
                  <p className="text-xs text-text-muted">{t(K.wealth.accountDetail.noReminders)}</p>
                ) : (
                  <div className="space-y-1.5">
                    {account.reminders.map((rem) => (
                      <Link
                        key={rem.id}
                        href="/planning-sharing/reminders"
                        className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/30 px-2.5 py-2 text-xs transition-colors hover:bg-surface-muted"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <BellRing className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                          <span className="truncate font-medium text-text-primary">
                            {rem.title}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[10.5px] text-text-muted">
                          {formatDate(rem.dueAt)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-2 space-y-4">
          {(() => {
            const isInvestmentAccount =
              account.type === "STOCK_PORTFOLIO" ||
              account.type === "MUTUAL_FUND" ||
              Boolean(account.holdings && account.holdings.length > 0);
            const holdingsList = account.holdings ?? [];
            const showHoldingsPanel = !isInvestmentAccount || activeSectionTab === "holdings";
            const showTransactionsPanel =
              !isInvestmentAccount || activeSectionTab === "transactions";

            return (
              <>
                {isInvestmentAccount && (
                  <Tabs>
                    <Tab
                      value="holdings"
                      active={activeSectionTab === "holdings"}
                      onClick={() => setActiveSectionTab("holdings")}
                      icon={<TrendingUp className="h-3.5 w-3.5" />}
                    >
                      {t(K.wealth.accountDetail.holdingsTab, { count: holdingsList.length })}
                    </Tab>
                    <Tab
                      value="transactions"
                      active={activeSectionTab === "transactions"}
                      onClick={() => setActiveSectionTab("transactions")}
                      icon={<Wallet className="h-3.5 w-3.5" />}
                    >
                      {t(K.wealth.accountDetail.transactionsTab, { count: totalTransactions })}
                    </Tab>
                  </Tabs>
                )}

                {isInvestmentAccount && showHoldingsPanel && (
                  <div className="space-y-3">
                    {holdingsList.length > 0 ? (
                      (() => {
                        const totalInvested = holdingsList.reduce(
                          (acc, h) => acc + Number(h.investedValue || 0),
                          0,
                        );
                        const totalCurrent = holdingsList.reduce(
                          (acc, h) => acc + Number(h.currentValue || 0),
                          0,
                        );
                        const totalPnl = holdingsList.reduce(
                          (acc, h) => acc + Number(h.pnl || 0),
                          0,
                        );
                        const pnlPct = totalInvested > 0 ? (totalPnl / totalInvested) * 100 : 0;

                        return (
                          <>
                            <SectionHeader
                              icon={<TrendingUp className="h-4 w-4" />}
                              title={t(K.wealth.accountDetail.holdingsBreakdown)}
                              description={
                                account.holdingsLastSyncedAt
                                  ? t(K.wealth.accountDetail.syncedAt, {
                                      date: formatDateTime(account.holdingsLastSyncedAt),
                                    })
                                  : t(K.wealth.accountDetail.holdingsSnapshotDesc)
                              }
                              count={holdingsList.length}
                              action={
                                <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
                                  <span className="text-text-muted">
                                    {t(K.wealth.accountDetail.invested)}
                                    <strong className="text-text-primary">
                                      {formatCurrency(totalInvested, account.currency, 2)}
                                    </strong>
                                  </span>
                                  <span
                                    className={
                                      totalPnl >= 0
                                        ? "font-semibold text-success"
                                        : "font-semibold text-danger"
                                    }
                                  >
                                    {t(K.wealth.accountDetail.pnl)}
                                    {totalPnl >= 0 ? "+" : ""}
                                    {formatCurrency(totalPnl, account.currency, 2)} (
                                    {totalPnl >= 0 ? "+" : ""}
                                    {pnlPct.toFixed(2)}%)
                                  </span>
                                </div>
                              }
                            />
                            <Card className="overflow-hidden p-0">
                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                  <thead className="border-b border-border-subtle bg-surface-muted/60 font-mono text-[11px] font-medium text-text-muted">
                                    <tr>
                                      <th className="px-4 py-2.5">
                                        {t(K.wealth.accountDetail.instrumentCol)}
                                      </th>
                                      <th className="px-3 py-2.5 text-right">
                                        {t(K.wealth.accountDetail.qtyCol)}
                                      </th>
                                      <th className="px-3 py-2.5 text-right">
                                        {t(K.wealth.accountDetail.avgCol)}
                                      </th>
                                      <th className="px-3 py-2.5 text-right">
                                        {t(K.wealth.accountDetail.ltpNavCol)}
                                      </th>
                                      <th className="px-3 py-2.5 text-right">
                                        {t(K.wealth.accountDetail.valueCol)}
                                      </th>
                                      <th className="px-4 py-2.5 text-right">
                                        {t(K.wealth.accountDetail.pnlCol)}
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-border-subtle">
                                    {holdingsList.map((holding) => {
                                      const totalQty =
                                        Number(holding.quantity || 0) +
                                        Number(holding.t1Quantity || 0);
                                      const pnl = Number(holding.pnl || 0);
                                      const invested = Number(holding.investedValue || 0);
                                      const pct = invested > 0 ? (pnl / invested) * 100 : 0;

                                      return (
                                        <tr
                                          key={holding.id}
                                          className="transition-colors hover:bg-surface-muted/40"
                                        >
                                          <td className="px-4 py-2.5">
                                            <p className="font-semibold text-text-primary">
                                              {holding.instrumentName}
                                            </p>
                                            <p className="font-mono text-[10px] text-text-muted">
                                              {holding.symbol}
                                              {holding.exchange ? ` · ${holding.exchange}` : ""}
                                              {holding.folio ? ` · Folio ${holding.folio}` : ""}
                                            </p>
                                          </td>
                                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-primary">
                                            {formatNumber(totalQty, {
                                              maximumFractionDigits: 4,
                                            })}
                                            {Number(holding.t1Quantity || 0) > 0 && (
                                              <span className="block text-[10px] text-text-muted">
                                                {t(K.wealth.accountDetail.t1Label, {
                                                  qty: Number(holding.t1Quantity),
                                                })}
                                              </span>
                                            )}
                                          </td>
                                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-secondary">
                                            {formatCurrency(
                                              holding.averagePrice,
                                              account.currency,
                                              2,
                                            )}
                                          </td>
                                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-primary">
                                            {formatCurrency(holding.lastPrice, account.currency, 2)}
                                          </td>
                                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-text-primary">
                                            {formatCurrency(
                                              holding.currentValue,
                                              account.currency,
                                              2,
                                            )}
                                          </td>
                                          <td
                                            className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                                              pnl >= 0 ? "text-success" : "text-danger"
                                            }`}
                                          >
                                            {pnl >= 0 ? "+" : ""}
                                            {formatCurrency(pnl, account.currency, 2)}
                                            <span className="block text-[10px] font-normal">
                                              {pnl >= 0 ? "+" : ""}
                                              {pct.toFixed(2)}%
                                            </span>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                  <tfoot className="border-t border-border-subtle bg-surface-muted/40 font-mono text-xs font-semibold tabular-nums">
                                    <tr>
                                      <td className="px-4 py-2.5 text-text-secondary" colSpan={4}>
                                        {t(K.wealth.accountDetail.totalHoldings, {
                                          count: holdingsList.length,
                                        })}
                                      </td>
                                      <td className="px-3 py-2.5 text-right text-text-primary">
                                        {formatCurrency(totalCurrent, account.currency, 2)}
                                      </td>
                                      <td
                                        className={`px-4 py-2.5 text-right ${
                                          totalPnl >= 0 ? "text-success" : "text-danger"
                                        }`}
                                      >
                                        {totalPnl >= 0 ? "+" : ""}
                                        {formatCurrency(totalPnl, account.currency, 2)}
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            </Card>
                          </>
                        );
                      })()
                    ) : (
                      <Card className="p-6 text-center space-y-2">
                        <p className="text-[13px] font-semibold text-text-primary">
                          {t(K.wealth.accountDetail.noHoldingsTitle)}
                        </p>
                        <p className="text-xs text-text-muted">
                          {t(K.wealth.accountDetail.noHoldingsDesc)}
                        </p>
                      </Card>
                    )}
                  </div>
                )}

                {showTransactionsPanel && (
                  <div className="space-y-3">
                    <SectionHeader
                      icon={<Wallet className="h-4 w-4" />}
                      title={t(K.wealth.accountDetail.transactionsTitle)}
                      description={t(K.wealth.accountDetail.transactionsDesc)}
                      count={totalTransactions}
                      action={
                        readOnly ? undefined : (
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setIsImportOpen(true)}
                            >
                              <Upload className="h-3.5 w-3.5" />
                              {t(K.wealth.accountDetail.import)}
                            </Button>
                            <Button size="sm" onClick={() => setIsAddTransactionOpen(true)}>
                              <Plus className="h-4 w-4" />
                              {t(K.wealth.accountDetail.addTransaction)}
                            </Button>
                          </div>
                        )
                      }
                    />
                    <div className="relative">
                      {isLoadingPage && (
                        <div className="absolute inset-0 z-10 bg-surface/50 backdrop-blur-[1px] flex items-center justify-center rounded-xl">
                          <Loader2 className="h-6 w-6 animate-spin text-brand" />
                        </div>
                      )}
                      <TransactionList
                        transactions={transactions}
                        accountType={account.type}
                        onEdit={readOnly ? undefined : (t) => setEditingTransaction(t)}
                        onDelete={readOnly ? undefined : handleDeleteTransaction}
                      />
                    </div>

                    {totalTransactions > pageSize && (
                      <div className="flex items-center justify-between border-t border-border-subtle px-1 pt-3 text-xs text-text-muted">
                        <span className="font-mono text-[11px] tabular-nums">
                          {t(K.wealth.accountDetail.showingRange, {
                            from: Math.min((page - 1) * pageSize + 1, totalTransactions),
                            to: Math.min(page * pageSize, totalTransactions),
                            total: totalTransactions,
                          })}
                        </span>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => fetchPage(page - 1)}
                            disabled={page <= 1 || isLoadingPage}
                            aria-label={t(K.wealth.accountDetail.previousPage)}
                          >
                            <ChevronLeft className="h-4 w-4" />
                            {t(K.wealth.accountDetail.previous)}
                          </Button>
                          <span className="px-2 font-mono text-[11px] font-medium tabular-nums">
                            {t(K.wealth.accountDetail.pageOf, {
                              page,
                              total: Math.ceil(totalTransactions / pageSize),
                            })}
                          </span>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => fetchPage(page + 1)}
                            disabled={page * pageSize >= totalTransactions || isLoadingPage}
                            aria-label={t(K.wealth.accountDetail.nextPage)}
                          >
                            {t(K.common.next)}
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </div>

      {isEditOpen &&
        (isPhysicalAsset ? (
          <AssetFormModal
            isOpen={isEditOpen}
            onClose={() => setIsEditOpen(false)}
            asset={account}
            onSaved={() => router.refresh()}
          />
        ) : (
          <AccountFormModal
            isOpen={isEditOpen}
            onClose={() => setIsEditOpen(false)}
            account={account}
            onSaved={() => router.refresh()}
          />
        ))}

      {isAddTransactionOpen && (
        <TransactionFormModal
          isOpen={isAddTransactionOpen}
          onClose={() => setIsAddTransactionOpen(false)}
          accountId={account.id}
          accountCurrency={account.currency}
          accountType={account.type}
          onSaved={async () => {
            await refreshTransactions(1);
          }}
        />
      )}

      {editingTransaction && (
        <TransactionFormModal
          isOpen={!!editingTransaction}
          onClose={() => setEditingTransaction(null)}
          accountId={account.id}
          accountCurrency={account.currency}
          accountType={account.type}
          transaction={editingTransaction}
          onSaved={async () => {
            setEditingTransaction(null);
            await refreshTransactions(page);
          }}
        />
      )}

      {isMergeOpen && (
        <MergeAccountModal
          isOpen={isMergeOpen}
          onClose={() => setIsMergeOpen(false)}
          sourceAccounts={[account]}
          availableAccounts={availableAccounts}
          isLoading={isFetchingAccounts}
        />
      )}

      {isImportOpen && (
        <Modal
          open={isImportOpen}
          onClose={() => setIsImportOpen(false)}
          title={t(K.wealth.accountDetail.importTitle, { name: account.name })}
        >
          <div className="space-y-4">
            {(account.type === "STOCK_PORTFOLIO" || account.type === "MUTUAL_FUND") && (
              <Tabs>
                <Tab
                  value="broker-csv"
                  active={importMode === "broker-csv"}
                  onClick={() => setImportMode("broker-csv")}
                  icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                >
                  {t(K.wealth.accountDetail.brokerCsvTab)}
                </Tab>
                <Tab
                  value="statement"
                  active={importMode === "statement"}
                  onClick={() => setImportMode("statement")}
                  icon={<Upload className="h-3.5 w-3.5" />}
                >
                  {t(K.wealth.accountDetail.statementTab)}
                </Tab>
              </Tabs>
            )}

            {(account.type === "STOCK_PORTFOLIO" || account.type === "MUTUAL_FUND") &&
            importMode === "broker-csv" ? (
              <div className="space-y-4">
                <p className="text-xs text-text-muted">
                  {t(K.wealth.accountDetail.csvDescPrefix)} <strong>{account.name}</strong>{" "}
                  {t(K.wealth.accountDetail.csvDescSuffix)} {t(K.wealth.accountDetail.csvDescNote)}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs font-medium text-text-primary hover:bg-surface-elevated">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{csvFilename || t(K.wealth.accountDetail.chooseCsv)}</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setCsvFilename(file.name);
                        setCsvText(await file.text());
                      }}
                    />
                  </label>
                  <Button
                    size="sm"
                    disabled={csvImporting || !csvText.trim()}
                    onClick={async () => {
                      setCsvImporting(true);
                      try {
                        const res = await fetch("/api/integrations/brokers/import-csv", {
                          method: "POST",
                          headers: csrfHeaders({ "Content-Type": "application/json" }),
                          body: JSON.stringify({
                            accountId: account.id,
                            csvText,
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) {
                          throw new Error(data.error || t(K.wealth.accountDetail.csvImportFailed));
                        }
                        toast(
                          t(K.wealth.accountDetail.csvImported, {
                            imported: data.importedCount,
                            skipped: data.skippedDuplicates,
                          }),
                          "success",
                        );
                        setCsvText("");
                        setCsvFilename("");
                        setIsImportOpen(false);
                        setActiveSectionTab("transactions");
                        await refreshTransactions(1);
                      } catch (err) {
                        toast(
                          err instanceof Error ? err.message : t(K.wealth.accountDetail.csvFailed),
                          "error",
                        );
                      } finally {
                        setCsvImporting(false);
                      }
                    }}
                  >
                    {csvImporting
                      ? t(K.wealth.accountDetail.csvImporting)
                      : t(K.wealth.accountDetail.importTradebookCsv)}
                  </Button>
                </div>
              </div>
            ) : (
              <StatementImportClient
                accounts={[account]}
                defaultAccountId={account.id}
                onImported={async () => {
                  setIsImportOpen(false);
                  if (account.type === "STOCK_PORTFOLIO" || account.type === "MUTUAL_FUND") {
                    setActiveSectionTab("transactions");
                  }
                  await refreshTransactions(1);
                }}
              />
            )}
          </div>
        </Modal>
      )}

      {isDeleteOpen && (
        <Blade
          open={isDeleteOpen}
          onClose={() => setIsDeleteOpen(false)}
          title={
            isPhysicalAsset
              ? t(K.wealth.accountDetail.deleteTitleAsset)
              : t(K.wealth.accountDetail.deleteTitleAccount)
          }
          description={t(K.wealth.accountDetail.deleteIrreversible)}
          icon={<Trash2 className="h-4 w-4" />}
          size="md"
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setIsDeleteOpen(false)}
                disabled={isDeleting}
              >
                <X className="w-4 h-4" />
                {t(K.common.cancel)}
              </Button>
              <Button variant="danger" onClick={handleDelete} disabled={isDeleting}>
                {isDeleting ? (
                  t(K.wealth.accountDetail.deleting)
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    {isPhysicalAsset
                      ? t(K.wealth.accountDetail.deleteTitleAsset)
                      : t(K.wealth.accountDetail.deleteTitleAccount)}
                  </>
                )}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            {deleteError && (
              <Alert variant="danger">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </Alert>
            )}
            <Alert variant="warning">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {t(K.wealth.accountDetail.deleteWarningPrefix)} &quot;{account.name}&quot;{" "}
                {t(K.wealth.accountDetail.deleteWarningSuffix)}{" "}
                {isPhysicalAsset
                  ? t(K.wealth.accountDetail.deleteWarningAsset)
                  : t(K.wealth.accountDetail.deleteWarningAccount)}
                .
              </span>
            </Alert>
          </div>
        </Blade>
      )}
    </>
  );
}
