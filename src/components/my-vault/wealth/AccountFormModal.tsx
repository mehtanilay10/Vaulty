"use client";

import { AlertCircle, Check, Eye, EyeOff, Info, Tags, Wallet, X } from "lucide-react";
import { useState } from "react";

import { Alert } from "@/components/ui/Alert";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { MultiSelectPills } from "@/components/ui/MultiSelectPills";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { K, useTranslation } from "@/i18n";
import {
  CURRENCY_OPTIONS,
  DEFAULT_EXPIRY_NOTIFY_DAYS,
  DEFAULT_PAYMENT_NOTIFY_DAYS,
  GIFT_CARD_ACCOUNT_TYPES,
  MATURITY_END_DATE_TYPES,
} from "@/lib/constants";
import { csrfHeaders } from "@/lib/csrf-client";
import { getCurrencySymbol, isValidVoucherPin, normalizeWealthAccountType } from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";

const PAYMENT_REMINDER_OPTIONS = [
  {
    value: 0,
    labelKey: K.wealth.accountForm.paymentReminders.onDueDate.label,
    hintKey: K.wealth.accountForm.paymentReminders.onDueDate.hint,
  },
  {
    value: 1,
    labelKey: K.wealth.accountForm.paymentReminders.d1.label,
    hintKey: K.wealth.accountForm.paymentReminders.d1.hint,
  },
  { value: 3, labelKey: K.wealth.accountForm.paymentReminders.d3.label },
  {
    value: 7,
    labelKey: K.wealth.accountForm.paymentReminders.d7.label,
    hintKey: K.wealth.accountForm.paymentReminders.d7.hint,
  },
  {
    value: 14,
    labelKey: K.wealth.accountForm.paymentReminders.d14.label,
    hintKey: K.wealth.accountForm.paymentReminders.d14.hint,
  },
] as const;

const EXPIRY_REMINDER_OPTIONS = [
  {
    value: 0,
    labelKey: K.wealth.accountForm.expiryReminders.onExpiryDate.label,
    hintKey: K.wealth.accountForm.expiryReminders.onExpiryDate.hint,
  },
  {
    value: 1,
    labelKey: K.wealth.accountForm.expiryReminders.d1.label,
    hintKey: K.wealth.accountForm.expiryReminders.d1.hint,
  },
  {
    value: 7,
    labelKey: K.wealth.accountForm.expiryReminders.d7.label,
    hintKey: K.wealth.accountForm.expiryReminders.d7.hint,
  },
  { value: 15, labelKey: K.wealth.accountForm.expiryReminders.d15.label },
  {
    value: 30,
    labelKey: K.wealth.accountForm.expiryReminders.d30.label,
    hintKey: K.wealth.accountForm.expiryReminders.d30.hint,
  },
  {
    value: 60,
    labelKey: K.wealth.accountForm.expiryReminders.d60.label,
    hintKey: K.wealth.accountForm.expiryReminders.d60.hint,
  },
] as const;

const COMMON_TAG_SUGGESTIONS = [
  "family",
  "personal",
  "salary",
  "emergency",
  "tax-saving",
  "retirement",
  "investments",
] as const;

const ACCOUNT_TAG_LABEL_KEYS: Record<
  string,
  | typeof K.wealth.accountForm.tagLabels.family
  | typeof K.wealth.accountForm.tagLabels.personal
  | typeof K.wealth.accountForm.tagLabels.salary
  | typeof K.wealth.accountForm.tagLabels.emergency
  | (typeof K.wealth.accountForm.tagLabels)["tax-saving"]
  | typeof K.wealth.accountForm.tagLabels.retirement
  | typeof K.wealth.accountForm.tagLabels.investments
> = {
  family: K.wealth.accountForm.tagLabels.family,
  personal: K.wealth.accountForm.tagLabels.personal,
  salary: K.wealth.accountForm.tagLabels.salary,
  emergency: K.wealth.accountForm.tagLabels.emergency,
  "tax-saving": K.wealth.accountForm.tagLabels["tax-saving"],
  retirement: K.wealth.accountForm.tagLabels.retirement,
  investments: K.wealth.accountForm.tagLabels.investments,
};

const ACCOUNT_TYPES = [
  "SAVINGS_ACCOUNT",
  "CURRENT_ACCOUNT",
  "CREDIT_CARD",
  "MUTUAL_FUND",
  "STOCK_PORTFOLIO",
  "LOAN",
  "PPF",
  "PF",
  "GIFT_CARD",
  "FIXED_DEPOSIT",
  "RECURRING_DEPOSIT",
  "CASH",
  "OTHER",
] as const;

type AccountTypeValue = (typeof ACCOUNT_TYPES)[number];

const ACCOUNT_TYPE_KEYS: Record<AccountTypeValue, `wealth.accountForm.types.${AccountTypeValue}`> =
  {
    SAVINGS_ACCOUNT: K.wealth.accountForm.types.SAVINGS_ACCOUNT,
    CURRENT_ACCOUNT: K.wealth.accountForm.types.CURRENT_ACCOUNT,
    CREDIT_CARD: K.wealth.accountForm.types.CREDIT_CARD,
    MUTUAL_FUND: K.wealth.accountForm.types.MUTUAL_FUND,
    STOCK_PORTFOLIO: K.wealth.accountForm.types.STOCK_PORTFOLIO,
    LOAN: K.wealth.accountForm.types.LOAN,
    PPF: K.wealth.accountForm.types.PPF,
    PF: K.wealth.accountForm.types.PF,
    GIFT_CARD: K.wealth.accountForm.types.GIFT_CARD,
    FIXED_DEPOSIT: K.wealth.accountForm.types.FIXED_DEPOSIT,
    RECURRING_DEPOSIT: K.wealth.accountForm.types.RECURRING_DEPOSIT,
    CASH: K.wealth.accountForm.types.CASH,
    OTHER: K.wealth.accountForm.types.OTHER,
  };

const ACCOUNT_STATUSES = ["ACTIVE", "INACTIVE", "CLOSED", "FROZEN"] as const;

const ACCOUNT_STATUS_KEYS: Record<
  (typeof ACCOUNT_STATUSES)[number],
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

const INVESTMENT_TYPES = ["MUTUAL_FUND", "STOCK_PORTFOLIO"];
const BANK_TYPES = ["SAVINGS_ACCOUNT", "CURRENT_ACCOUNT"];
const NO_EXPIRY_TYPES = ["SAVINGS_ACCOUNT", "CURRENT_ACCOUNT", "CASH"];

interface AccountFormState {
  name: string;
  type: string;
  status: string;
  currentBalance: string;
  currency: string;
  category: string;
  accountNumber: string;
  provider: string;
  branchName: string;
  creditLimit: string;
  billingCycle: string;
  dueDate: string;
  isin: string;
  broker: string;
  dematAccount: string;
  loanType: string;
  interestRate: string;
  emiAmount: string;
  tenureMonths: string;
  startDate: string;
  endDate: string;
  maturityAmount: string;
  expiryDate: string;
  pin: string;
  notes: string;
  tags: string[];
  paymentNotifyDaysBefore: number[];
  expiryNotifyDaysBefore: number[];
}

const EMPTY_FORM: AccountFormState = {
  name: "",
  type: "SAVINGS_ACCOUNT",
  status: "ACTIVE",
  currentBalance: "0",
  currency: "INR",
  category: "",
  accountNumber: "",
  provider: "",
  branchName: "",
  creditLimit: "",
  billingCycle: "",
  dueDate: "",
  isin: "",
  broker: "",
  dematAccount: "",
  loanType: "",
  interestRate: "",
  emiAmount: "",
  tenureMonths: "",
  startDate: "",
  endDate: "",
  maturityAmount: "",
  expiryDate: "",
  pin: "",
  notes: "",
  tags: [],
  paymentNotifyDaysBefore: [...DEFAULT_PAYMENT_NOTIFY_DAYS],
  expiryNotifyDaysBefore: [...DEFAULT_EXPIRY_NOTIFY_DAYS],
};

function toInputValue(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function toDateInputValue(value: unknown): string {
  if (!value) return "";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

function parseDaysArray(val: unknown, fallback: number[]): number[] {
  if (Array.isArray(val)) {
    return val.map(Number).filter((n) => Number.isInteger(n) && n >= 0);
  }
  if (typeof val === "string") {
    if (!val.trim()) return [];
    return val
      .split(",")
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => Number.isInteger(n) && n >= 0);
  }
  return fallback;
}

function parseTagsArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map(String).filter(Boolean);
  }
  if (typeof val === "string") {
    return val
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function buildForm(account?: Partial<WealthAccountDTO>): AccountFormState {
  if (!account) return { ...EMPTY_FORM };

  return {
    name: toInputValue(account.name),
    type: normalizeWealthAccountType(toInputValue(account.type) || "SAVINGS_ACCOUNT"),
    status: toInputValue(account.status) || "ACTIVE",
    currentBalance: toInputValue(account.currentBalance),
    currency: toInputValue(account.currency) || "INR",
    category: toInputValue(account.category),
    accountNumber: toInputValue(account.accountNumber),
    provider: toInputValue(account.provider || account.bankName),
    branchName: toInputValue(account.branchName),
    creditLimit: toInputValue(account.creditLimit),
    billingCycle: toInputValue(account.billingCycle),
    dueDate: toInputValue(account.dueDate),
    isin: toInputValue(account.isin),
    broker: toInputValue(account.broker),
    dematAccount: toInputValue(account.dematAccount),
    loanType: toInputValue(account.loanType),
    interestRate: toInputValue(account.interestRate),
    emiAmount: toInputValue(account.emiAmount),
    tenureMonths: toInputValue(account.tenureMonths),
    startDate: toDateInputValue(account.startDate),
    endDate: toDateInputValue(account.endDate),
    maturityAmount: toInputValue(account.maturityAmount),
    expiryDate: toDateInputValue(account.expiryDate),
    pin: toInputValue(account.pin),
    notes: toInputValue(account.notes),
    tags: parseTagsArray(account.tags),
    paymentNotifyDaysBefore: parseDaysArray(account.paymentNotifyDaysBefore, [
      ...DEFAULT_PAYMENT_NOTIFY_DAYS,
    ]),
    expiryNotifyDaysBefore: parseDaysArray(account.expiryNotifyDaysBefore, [
      ...DEFAULT_EXPIRY_NOTIFY_DAYS,
    ]),
  };
}

function FieldSection({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border-subtle bg-surface-muted/40 p-4">
      <div className="mb-4 flex items-start gap-3">
        <div className="rounded-lg bg-brand-subtle p-2 text-brand">{icon}</div>
        <div>
          <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
          {description && <p className="mt-0.5 text-xs text-text-muted">{description}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

export function AccountFormModal({
  isOpen,
  onClose,
  account,
  onSaved,
}: {
  isOpen: boolean;
  onClose: () => void;
  account?: Partial<WealthAccountDTO> | null;
  onSaved?: () => void;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<AccountFormState>(() => buildForm(account || undefined));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPin, setShowPin] = useState(false);
  const [pinDirty, setPinDirty] = useState(false);

  const update = <K extends keyof AccountFormState>(field: K, value: AccountFormState[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const isEditing = Boolean(account?.id);
  const isCreditCard = form.type === "CREDIT_CARD";
  const isLoan = form.type === "LOAN";
  const isFixedDeposit = form.type === "FIXED_DEPOSIT";
  const isRecurringDeposit = form.type === "RECURRING_DEPOSIT";
  const isPf = form.type === "PF";
  const isGiftCard = GIFT_CARD_ACCOUNT_TYPES.includes(form.type);
  const isInvestment = INVESTMENT_TYPES.includes(form.type);
  const isBank = BANK_TYPES.includes(form.type);
  const hasPaymentDue = isCreditCard || isLoan;
  const hasMaturityEndDate = MATURITY_END_DATE_TYPES.includes(form.type);
  const hasExpiryDate =
    !isBank && !isLoan && !hasMaturityEndDate && !NO_EXPIRY_TYPES.includes(form.type);
  const hasExpiryOrMaturityReminders = hasExpiryDate || hasMaturityEndDate;
  const hasAccountNumber =
    isBank || isCreditCard || isLoan || hasMaturityEndDate || isPf || isGiftCard;
  const hasBranchName = isBank || isCreditCard || isLoan || hasMaturityEndDate;
  const currencySymbol = getCurrencySymbol(form.currency);
  const currencyOptions = CURRENCY_OPTIONS.some((option) => option.code === form.currency)
    ? CURRENCY_OPTIONS
    : [...CURRENCY_OPTIONS, { code: form.currency, label: `${form.currency} — Custom` }];

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();

    if (!form.name.trim()) {
      setError(t(K.wealth.accountForm.nameRequired));
      return;
    }

    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      setError(t(K.wealth.accountForm.dateOrderError));
      return;
    }

    if (isGiftCard && form.pin.trim() && !isValidVoucherPin(form.pin)) {
      setError(t(K.wealth.accountForm.pinError));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: Partial<AccountFormState> = { ...form };
      if (!isGiftCard || (isEditing && account?.pin === undefined && !pinDirty)) {
        delete payload.pin;
      }

      const res = await fetch(
        isEditing ? `/api/wealth/accounts/${account?.id}` : "/api/wealth/accounts",
        {
          method: isEditing ? "PATCH" : "POST",
          headers: csrfHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(payload),
        },
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || t(K.wealth.accountForm.saveFailed));
      }

      onClose();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.wealth.accountForm.saveFailed));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Blade
      open={isOpen}
      onClose={onClose}
      title={isEditing ? t(K.wealth.accountForm.editTitle) : t(K.wealth.accountForm.addTitle)}
      description={isEditing ? t(K.wealth.accountForm.editDesc) : t(K.wealth.accountForm.addDesc)}
      icon={<Wallet className="h-4 w-4" />}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            <X className="w-4 h-4" />
            {t(K.common.cancel)}
          </Button>
          <Button onClick={handleSubmit} disabled={loading || !form.name.trim()}>
            {loading ? (
              t(K.common.saving)
            ) : (
              <>
                <Check className="w-4 h-4" />
                {isEditing
                  ? t(K.wealth.modals.assetForm.saveChanges)
                  : t(K.wealth.accountForm.addAccountBtn)}
              </>
            )}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="danger">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </Alert>
        )}

        <FieldSection
          icon={<Wallet className="h-4 w-4" />}
          title={t(K.wealth.accountForm.detailsTitle)}
          description={t(K.wealth.accountForm.detailsDesc)}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">
                {t(K.wealth.accountForm.accountTypeLabel)} <span className="text-danger">*</span>
              </Label>
              <Select
                value={form.type}
                onChange={(event) => update("type", event.target.value)}
                className="h-10 w-full"
              >
                {ACCOUNT_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {t(ACCOUNT_TYPE_KEYS[value as AccountTypeValue] ?? ACCOUNT_TYPE_KEYS.OTHER)}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="mb-1.5 block">
                {t(K.wealth.accountForm.accountNameLabel)} <span className="text-danger">*</span>
              </Label>
              <Input
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder={t(K.wealth.accountForm.namePlaceholder)}
                className="h-10"
                autoFocus
              />
            </div>

            <div>
              <Label className="mb-1.5 block">{t(K.wealth.accountForm.providerLabel)}</Label>
              <Input
                value={form.provider}
                onChange={(event) => update("provider", event.target.value)}
                placeholder={t(K.wealth.accountForm.providerPlaceholder)}
                className="h-10"
              />
            </div>

            <div>
              <Label className="mb-1.5 block">{t(K.wealth.accountForm.currencyLabel)}</Label>
              <Select
                value={form.currency}
                onChange={(event) => update("currency", event.target.value)}
                className="h-10 w-full"
              >
                {currencyOptions.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="sm:col-span-2">
              <Label className="mb-1.5 block">
                {isCreditCard || isLoan
                  ? t(K.wealth.accountForm.balanceOutstanding)
                  : t(K.wealth.accountForm.balanceCurrent)}
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-text-muted">
                  {currencySymbol}
                </span>
                <Input
                  type="number"
                  step="0.01"
                  value={form.currentBalance}
                  onChange={(event) => update("currentBalance", event.target.value)}
                  placeholder="0.00"
                  className="h-12 pl-10 text-lg font-semibold"
                />
              </div>
              <p className="mt-1.5 text-xs text-text-muted">
                {isCreditCard || isLoan
                  ? t(K.wealth.accountForm.balanceHintOwed)
                  : isFixedDeposit
                    ? t(K.wealth.accountForm.balanceHintDeposit)
                    : t(K.wealth.accountForm.balanceHintAvailable)}
              </p>
            </div>
          </div>
        </FieldSection>

        <FieldSection
          icon={<Info className="h-4 w-4" />}
          title={t(K.wealth.accountForm.additionalTitle)}
          description={t(K.wealth.accountForm.additionalDesc)}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">{t(K.wealth.accountForm.statusLabel)}</Label>
              <Select
                value={form.status}
                onChange={(event) => update("status", event.target.value)}
                className="h-10 w-full"
              >
                {ACCOUNT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {t(ACCOUNT_STATUS_KEYS[value])}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="mb-1.5 block">{t(K.common.category)}</Label>
              <Input
                value={form.category}
                onChange={(event) => update("category", event.target.value)}
                placeholder={t(K.wealth.accountForm.categoryPlaceholder)}
                className="h-10"
              />
            </div>

            {hasAccountNumber && (
              <div>
                <Label className="mb-1.5 block">
                  {isPf
                    ? t(K.wealth.accountForm.accountNumberUan)
                    : isGiftCard
                      ? t(K.wealth.accountForm.cardCodeNumber)
                      : t(K.wealth.accountForm.accountNumberLabel)}
                </Label>
                <Input
                  value={form.accountNumber}
                  onChange={(event) => update("accountNumber", event.target.value)}
                  placeholder={t(K.common.optional)}
                  className="h-10"
                />
              </div>
            )}

            {hasBranchName && (
              <div>
                <Label className="mb-1.5 block">{t(K.wealth.accountForm.branchLabel)}</Label>
                <Input
                  value={form.branchName}
                  onChange={(event) => update("branchName", event.target.value)}
                  placeholder={t(K.common.optional)}
                  className="h-10"
                />
              </div>
            )}

            {isCreditCard && (
              <>
                <div>
                  <Label className="mb-1.5 block">{t(K.wealth.accountForm.creditLimitLabel)}</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.creditLimit}
                    onChange={(event) => update("creditLimit", event.target.value)}
                    placeholder="0.00"
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">
                    {t(K.wealth.accountForm.billingCycleLabel)}
                  </Label>
                  <Input
                    value={form.billingCycle}
                    onChange={(event) => update("billingCycle", event.target.value)}
                    placeholder={t(K.wealth.accountForm.billingCyclePlaceholder)}
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t(K.wealth.accountForm.dueDayLabel)}</Label>
                  <Input
                    type="number"
                    min={1}
                    max={31}
                    value={form.dueDate}
                    onChange={(event) => update("dueDate", event.target.value)}
                    placeholder={t(K.wealth.accountForm.dueDayPlaceholder)}
                    className="h-10"
                  />
                </div>
              </>
            )}

            {isInvestment && (
              <>
                <div>
                  <Label className="mb-1.5 block">{t(K.wealth.accountForm.isinLabel)}</Label>
                  <Input
                    value={form.isin}
                    onChange={(event) => update("isin", event.target.value)}
                    placeholder={t(K.common.optional)}
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t(K.wealth.accountForm.brokerLabel)}</Label>
                  <Input
                    value={form.broker}
                    onChange={(event) => update("broker", event.target.value)}
                    placeholder={t(K.wealth.accountForm.brokerPlaceholder)}
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t(K.wealth.accountForm.dematLabel)}</Label>
                  <Input
                    value={form.dematAccount}
                    onChange={(event) => update("dematAccount", event.target.value)}
                    placeholder={t(K.common.optional)}
                    className="h-10"
                  />
                </div>
              </>
            )}

            {isLoan && (
              <div>
                <Label className="mb-1.5 block">{t(K.wealth.accountForm.loanTypeLabel)}</Label>
                <Input
                  value={form.loanType}
                  onChange={(event) => update("loanType", event.target.value)}
                  placeholder={t(K.wealth.accountForm.loanTypePlaceholder)}
                  className="h-10"
                />
              </div>
            )}

            {(isLoan || isRecurringDeposit) && (
              <>
                <div>
                  <Label className="mb-1.5 block">
                    {isRecurringDeposit
                      ? t(K.wealth.accountForm.monthlyInstallment)
                      : t(K.wealth.accountForm.emiAmount)}
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    value={form.emiAmount}
                    onChange={(event) => update("emiAmount", event.target.value)}
                    placeholder="0.00"
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t(K.wealth.accountForm.tenureLabel)}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.tenureMonths}
                    onChange={(event) => update("tenureMonths", event.target.value)}
                    placeholder={
                      isRecurringDeposit
                        ? t(K.wealth.accountForm.tenurePlaceholderRD)
                        : t(K.wealth.accountForm.tenurePlaceholderLoan)
                    }
                    className="h-10"
                  />
                </div>
              </>
            )}

            {isLoan && (
              <div>
                <Label className="mb-1.5 block">{t(K.wealth.accountForm.emiDueDay)}</Label>
                <Input
                  type="number"
                  min={1}
                  max={31}
                  value={form.dueDate}
                  onChange={(event) => update("dueDate", event.target.value)}
                  placeholder={t(K.wealth.accountForm.emiDueDayPlaceholder)}
                  className="h-10"
                />
              </div>
            )}

            {(isLoan || hasMaturityEndDate) && (
              <>
                <div>
                  <Label className="mb-1.5 block">
                    {t(K.wealth.accountForm.interestRateLabel)}
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    max={100}
                    value={form.interestRate}
                    onChange={(event) => update("interestRate", event.target.value)}
                    placeholder={t(K.wealth.accountForm.interestRatePlaceholder)}
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t(K.wealth.accountForm.startDateLabel)}</Label>
                  <Input
                    type="date"
                    value={form.startDate}
                    onChange={(event) => update("startDate", event.target.value)}
                    className="h-10"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block">{t(K.wealth.accountForm.endDateLabel)}</Label>
                  <Input
                    type="date"
                    value={form.endDate}
                    onChange={(event) => update("endDate", event.target.value)}
                    className="h-10"
                  />
                </div>
              </>
            )}

            {(isFixedDeposit || isRecurringDeposit) && (
              <div>
                <Label className="mb-1.5 block">
                  {t(K.wealth.accountForm.maturityAmountLabel)}
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.maturityAmount}
                  onChange={(event) => update("maturityAmount", event.target.value)}
                  placeholder="0.00"
                  className="h-10"
                />
              </div>
            )}

            {isGiftCard && (
              <div>
                <Label className="mb-1.5 block">{t(K.wealth.accountForm.pinLabel)}</Label>
                <div className="relative">
                  <Input
                    type={showPin ? "text" : "password"}
                    value={form.pin}
                    onChange={(event) => {
                      setPinDirty(true);
                      update("pin", event.target.value);
                    }}
                    autoComplete="off"
                    placeholder={
                      isEditing && account?.pin === undefined && !pinDirty
                        ? t(K.wealth.accountForm.pinKeepPlaceholder)
                        : t(K.wealth.accountForm.pinPlaceholder)
                    }
                    className="h-10 pr-10 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((prev) => !prev)}
                    className="absolute inset-y-0 right-2 flex items-center rounded p-1 text-text-muted transition-colors hover:text-text-primary"
                    aria-label={
                      showPin ? t(K.wealth.accountForm.hidePin) : t(K.wealth.accountForm.showPin)
                    }
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {hasExpiryDate && (
              <div>
                <Label className="mb-1.5 block">{t(K.wealth.accountForm.expiryDateLabel)}</Label>
                <Input
                  type="date"
                  value={form.expiryDate}
                  onChange={(event) => update("expiryDate", event.target.value)}
                  className="h-10"
                />
              </div>
            )}
          </div>
        </FieldSection>

        {(hasPaymentDue || hasExpiryOrMaturityReminders) && (
          <FieldSection
            icon={<Info className="h-4 w-4" />}
            title={t(K.wealth.accountForm.remindersTitle)}
            description={t(K.wealth.accountForm.remindersDesc)}
          >
            <div className="space-y-4">
              {hasPaymentDue && (
                <div>
                  <Label className="mb-1.5 block">
                    {t(K.wealth.accountForm.paymentScheduleLabel)}
                  </Label>
                  <MultiSelectPills
                    options={PAYMENT_REMINDER_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: t(opt.labelKey),
                      hint: "hintKey" in opt ? t(opt.hintKey) : undefined,
                    }))}
                    value={form.paymentNotifyDaysBefore}
                    onChange={(vals) => update("paymentNotifyDaysBefore", vals as number[])}
                    placeholder={t(K.wealth.accountForm.paymentSchedulePlaceholder)}
                    badgeClassName="bg-primary/10 text-primary border-primary/20"
                  />
                  <p className="mt-1.5 text-xs text-text-muted">
                    {t(K.wealth.accountForm.paymentScheduleHint)}
                  </p>
                </div>
              )}
              {hasExpiryOrMaturityReminders && (
                <div>
                  <Label className="mb-1.5 block">
                    {hasMaturityEndDate
                      ? t(K.wealth.accountForm.maturityScheduleLabel)
                      : t(K.wealth.accountForm.expiryScheduleLabel)}
                  </Label>
                  <MultiSelectPills
                    options={EXPIRY_REMINDER_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: t(opt.labelKey),
                      hint: "hintKey" in opt ? t(opt.hintKey) : undefined,
                    }))}
                    value={form.expiryNotifyDaysBefore}
                    onChange={(vals) => update("expiryNotifyDaysBefore", vals as number[])}
                    placeholder={t(K.wealth.accountForm.expirySchedulePlaceholder)}
                    badgeClassName="bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20"
                  />
                  <p className="mt-1.5 text-xs text-text-muted">
                    {hasMaturityEndDate
                      ? t(K.wealth.accountForm.maturityHint)
                      : t(K.wealth.accountForm.expiryHint)}
                  </p>
                </div>
              )}
            </div>
          </FieldSection>
        )}

        <FieldSection icon={<Tags className="h-4 w-4" />} title={t(K.wealth.accountForm.tagsTitle)}>
          <div className="space-y-3">
            <div>
              <Label className="mb-1.5 block">{t(K.wealth.accountForm.tagsLabel)}</Label>
              <MultiSelectPills
                options={COMMON_TAG_SUGGESTIONS.map((value) => ({
                  value,
                  label: ACCOUNT_TAG_LABEL_KEYS[value] ? t(ACCOUNT_TAG_LABEL_KEYS[value]) : value,
                }))}
                value={form.tags}
                onChange={(vals) => update("tags", vals as string[])}
                allowCustom
                placeholder={t(K.wealth.accountForm.tagsPlaceholder)}
              />
              <p className="mt-1.5 text-xs text-text-muted">{t(K.wealth.accountForm.tagsHint)}</p>
            </div>
            <div>
              <Label className="mb-1.5 block">{t(K.common.notes)}</Label>
              <Textarea
                value={form.notes}
                onChange={(event) => update("notes", event.target.value)}
                placeholder={t(K.wealth.accountForm.notesPlaceholder)}
                className="h-32 w-full"
              />
            </div>
          </div>
        </FieldSection>
      </form>
    </Blade>
  );
}
