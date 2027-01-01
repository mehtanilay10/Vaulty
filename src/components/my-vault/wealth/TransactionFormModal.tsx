"use client";

import { AlertCircle, ArrowLeftRight, Check, FileText, Info, X } from "lucide-react";
import { useState } from "react";

import { Alert } from "@/components/ui/Alert";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { DocumentLinkPicker } from "@/components/ui/DocumentLinkPicker";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { isLiabilityType } from "@/lib/wealth";
import type { WealthTransactionDTO } from "@/types";

const TRANSACTION_TYPES = [
  "DEPOSIT",
  "WITHDRAWAL",
  "PURCHASE",
  "SALE",
  "INTEREST",
  "DIVIDEND",
  "FEE",
  "PAYMENT",
  "REFUND",
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "ADJUSTMENT",
] as const;

type TransactionType = (typeof TRANSACTION_TYPES)[number];

const TRANSACTION_TYPE_KEYS: Record<
  TransactionType,
  `wealth.modals.transactionForm.types.${TransactionType}`
> = {
  DEPOSIT: K.wealth.modals.transactionForm.types.DEPOSIT,
  WITHDRAWAL: K.wealth.modals.transactionForm.types.WITHDRAWAL,
  PURCHASE: K.wealth.modals.transactionForm.types.PURCHASE,
  SALE: K.wealth.modals.transactionForm.types.SALE,
  INTEREST: K.wealth.modals.transactionForm.types.INTEREST,
  DIVIDEND: K.wealth.modals.transactionForm.types.DIVIDEND,
  FEE: K.wealth.modals.transactionForm.types.FEE,
  PAYMENT: K.wealth.modals.transactionForm.types.PAYMENT,
  REFUND: K.wealth.modals.transactionForm.types.REFUND,
  TRANSFER_IN: K.wealth.modals.transactionForm.types.TRANSFER_IN,
  TRANSFER_OUT: K.wealth.modals.transactionForm.types.TRANSFER_OUT,
  ADJUSTMENT: K.wealth.modals.transactionForm.types.ADJUSTMENT,
};

interface TransactionFormState {
  type: string;
  amount: string;
  description: string;
  date: string;
  category: string;
  referenceNumber: string;
  notes: string;
  documentId: string | null;
}

function todayInputValue(): string {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function getDefaultType(accountType?: string): string {
  if (accountType === "CREDIT_CARD") return "PURCHASE";
  if (accountType === "LOAN") return "PAYMENT";
  return "DEPOSIT";
}

function getCurrencySymbol(currency: string): string {
  try {
    return (
      new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency,
      })
        .formatToParts(0)
        .find((part) => part.type === "currency")?.value || currency
    );
  } catch {
    return currency;
  }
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

export function TransactionFormModal({
  isOpen,
  onClose,
  accountId,
  accountCurrency = "INR",
  accountType,
  onSaved,
  transaction = null,
}: {
  isOpen: boolean;
  onClose: () => void;
  accountId: string;
  accountCurrency?: string;
  accountType?: string;
  onSaved?: () => void;
  transaction?: WealthTransactionDTO | null;
}) {
  const { t } = useTranslation();
  const [form, setForm] = useState<TransactionFormState>({
    type: getDefaultType(accountType),
    amount: "",
    description: "",
    date: todayInputValue(),
    category: "",
    referenceNumber: "",
    notes: "",
    documentId: null,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEdit = !!transaction;
  const resetKey = isOpen ? `${transaction?.id ?? "new"}:${accountType}` : "closed";
  const [prevResetKey, setPrevResetKey] = useState(resetKey);

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    if (isOpen) {
      if (transaction) {
        setForm({
          type: transaction.type,
          amount: String(transaction.amount),
          description: transaction.description,
          date: new Date(transaction.date).toISOString().slice(0, 10),
          category: transaction.category || "",
          referenceNumber: transaction.referenceNumber || "",
          notes: transaction.notes || "",
          documentId: transaction.documentId ?? transaction.document?.id ?? null,
        });
      } else {
        setForm({
          type: getDefaultType(accountType),
          amount: "",
          description: "",
          date: todayInputValue(),
          category: "",
          referenceNumber: "",
          notes: "",
          documentId: null,
        });
      }
    }
  }

  const update = (field: keyof TransactionFormState, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const currencySymbol = getCurrencySymbol(accountCurrency);
  const liability = isLiabilityType(accountType || "");
  const isAdjustment = form.type === "ADJUSTMENT";

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();

    const amount = Number(form.amount);
    if (!form.amount || !Number.isFinite(amount) || amount === 0) {
      setError(t(K.wealth.modals.transactionForm.amountRequired));
      return;
    }

    if (!form.description.trim()) {
      setError(t(K.wealth.modals.transactionForm.descriptionRequired));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch(
        isEdit
          ? `/api/wealth/accounts/${accountId}/transactions/${transaction!.id}`
          : `/api/wealth/accounts/${accountId}/transactions`,
        {
          method: isEdit ? "PATCH" : "POST",
          headers: csrfHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            ...form,
            currency: accountCurrency,
          }),
        },
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            t(
              isEdit
                ? K.wealth.modals.transactionForm.updateFailed
                : K.wealth.modals.transactionForm.addFailed,
            ),
        );
      }

      onClose();
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.wealth.modals.transactionForm.addFailed));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Blade
      open={isOpen}
      onClose={onClose}
      title={
        isEdit
          ? t(K.wealth.modals.transactionForm.editTitle)
          : t(K.wealth.modals.transactionForm.addTitle)
      }
      description={
        isEdit
          ? t(K.wealth.modals.transactionForm.editDesc)
          : t(K.wealth.modals.transactionForm.addDesc)
      }
      icon={<ArrowLeftRight className="h-4 w-4" />}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            <X className="w-4 h-4" />
            {t(K.common.cancel)}
          </Button>
          <Button onClick={handleSubmit} disabled={loading}>
            {loading ? (
              t(K.common.saving)
            ) : (
              <>
                <Check className="h-4 w-4" />
                {isEdit
                  ? t(K.wealth.modals.transactionForm.updateConfirm)
                  : t(K.wealth.modals.transactionForm.addTitle)}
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
          icon={<ArrowLeftRight className="h-4 w-4" />}
          title={t(K.wealth.modals.transactionForm.detailsTitle)}
          description={t(K.wealth.modals.transactionForm.detailsDesc)}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">
                {t(K.common.type)} <span className="text-danger">*</span>
              </Label>
              <Select
                value={form.type}
                onChange={(event) => update("type", event.target.value)}
                className="h-10 w-full"
              >
                {TRANSACTION_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {t(TRANSACTION_TYPE_KEYS[value])}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label className="mb-1.5 block">{t(K.common.date)}</Label>
              <Input
                type="date"
                value={form.date}
                onChange={(event) => update("date", event.target.value)}
                className="h-10"
              />
            </div>

            <div className="sm:col-span-2">
              <Label className="mb-1.5 block">
                {t(K.common.amount)} <span className="text-danger">*</span>
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-semibold text-text-muted">
                  {currencySymbol}
                </span>
                <Input
                  type="number"
                  step="0.01"
                  value={form.amount}
                  onChange={(event) => update("amount", event.target.value)}
                  placeholder="0.00"
                  className="h-12 pl-10 text-lg font-semibold"
                  autoFocus
                />
              </div>
              <p className="mt-1.5 text-xs text-text-muted">
                {isAdjustment
                  ? t(K.wealth.modals.transactionForm.adjustmentHint)
                  : t(K.wealth.modals.transactionForm.amountHint)}
              </p>
            </div>

            <div className="sm:col-span-2">
              <Label className="mb-1.5 block">
                {t(K.common.description)} <span className="text-danger">*</span>
              </Label>
              <Input
                value={form.description}
                onChange={(event) => update("description", event.target.value)}
                placeholder={t(K.wealth.modals.transactionForm.descPlaceholder)}
                className="h-10"
              />
            </div>
          </div>
        </FieldSection>

        <FieldSection
          icon={<Info className="h-4 w-4" />}
          title={t(K.wealth.modals.transactionForm.categorizationTitle)}
          description={t(K.wealth.modals.transactionForm.categorizationDesc)}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label className="mb-1.5 block">{t(K.common.category)}</Label>
              <Input
                value={form.category}
                onChange={(event) => update("category", event.target.value)}
                placeholder={t(K.wealth.modals.transactionForm.categoryPlaceholder)}
                className="h-10"
              />
            </div>

            <div>
              <Label className="mb-1.5 block">
                {t(K.wealth.modals.transactionForm.referenceLabel)}
              </Label>
              <Input
                value={form.referenceNumber}
                onChange={(event) => update("referenceNumber", event.target.value)}
                placeholder={t(K.common.optional)}
                className="h-10"
              />
            </div>
          </div>

          <p className="mt-3 text-xs text-text-muted">
            {liability
              ? t(K.wealth.modals.transactionForm.liabilityHint)
              : t(K.wealth.modals.transactionForm.assetHint)}
          </p>
        </FieldSection>

        <FieldSection
          icon={<FileText className="h-4 w-4" />}
          title={t(K.wealth.modals.transactionForm.notesDocTitle)}
          description={t(K.wealth.modals.transactionForm.notesDocDesc)}
        >
          <div className="space-y-4">
            <div>
              <Label className="mb-1.5 block">
                {t(K.wealth.modals.transactionForm.linkedDocLabel)}
              </Label>
              <DocumentLinkPicker
                value={form.documentId}
                selectedDocument={transaction?.document ?? null}
                onChange={(docId) => setForm((current) => ({ ...current, documentId: docId }))}
                placeholder={t(K.wealth.modals.transactionForm.docPickerPlaceholder)}
              />
            </div>
            <div>
              <Label className="mb-1.5 block">{t(K.common.notes)}</Label>
              <Textarea
                value={form.notes}
                onChange={(event) => update("notes", event.target.value)}
                placeholder={t(K.wealth.modals.transactionForm.notesPlaceholder)}
              />
            </div>
          </div>
        </FieldSection>
      </form>
    </Blade>
  );
}
