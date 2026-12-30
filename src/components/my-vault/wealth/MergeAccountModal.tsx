"use client";

import { AlertTriangle, ArrowRight, GitMerge, Loader2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Alert } from "@/components/ui/Alert";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { formatCurrency } from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";

interface MergeAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Accounts the user has selected to be merged away (sources). */
  sourceAccounts: WealthAccountDTO[];
  /** All accounts available to merge into (master). */
  availableAccounts: WealthAccountDTO[];
  onMerged?: (targetAccountId: string) => void;
  isLoading?: boolean;
}

export function MergeAccountModal({
  isOpen,
  onClose,
  sourceAccounts,
  availableAccounts,
  onMerged,
  isLoading = false,
}: MergeAccountModalProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const { toast } = useFeedback();

  // Eligible master accounts: same currency as first source, not one of the sources
  const sourceIds = new Set(sourceAccounts.map((a) => a.id));
  const sourceCurrency = sourceAccounts[0]?.currency ?? "INR";
  const eligibleTargets = availableAccounts.filter(
    (acc) => !sourceIds.has(acc.id) && acc.currency === sourceCurrency,
  );

  const [explicitTargetId, setExplicitTargetId] = useState<string>("");
  const targetAccountId =
    explicitTargetId && eligibleTargets.some((t) => t.id === explicitTargetId)
      ? explicitTargetId
      : (eligibleTargets[0]?.id ?? "");

  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const targetAccount = eligibleTargets.find((acc) => acc.id === targetAccountId);

  const totalTransactions = sourceAccounts.reduce(
    (sum, a) => sum + (a._count?.transactions ?? 0),
    0,
  );

  const handleMerge = async () => {
    if (!targetAccountId) {
      setError(t(K.wealth.modals.merge.selectTarget));
      return;
    }
    setLoading(true);
    setError(null);

    try {
      // Merge sources one by one into the target sequentially
      for (let i = 0; i < sourceAccounts.length; i++) {
        const src = sourceAccounts[i];
        setProgress(
          t(K.wealth.modals.merge.mergingProgress, {
            current: i + 1,
            total: sourceAccounts.length,
            name: src.name,
          }),
        );

        const res = await fetch(`/api/wealth/accounts/${src.id}/merge`, {
          method: "POST",
          headers: csrfHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ targetAccountId }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.error || t(K.wealth.modals.merge.mergeFailedNamed, { name: src.name }),
          );
        }
      }

      toast(
        t(K.wealth.modals.merge.mergedToast, {
          count: sourceAccounts.length,
          target: targetAccount?.name ?? "",
          transactions: totalTransactions,
        }),
        "success",
      );
      onClose();
      if (onMerged) {
        onMerged(targetAccountId);
      } else {
        router.push(`/my-vault/wealth/accounts/${targetAccountId}`);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.wealth.modals.merge.mergeFailed));
    } finally {
      setLoading(false);
      setProgress(null);
    }
  };

  return (
    <Blade
      open={isOpen}
      onClose={onClose}
      title={t(K.wealth.modals.merge.title)}
      description={t(K.wealth.modals.merge.description, { count: sourceAccounts.length })}
      icon={<GitMerge className="h-4 w-4" />}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            <X className="w-4 h-4" />
            {t(K.common.cancel)}
          </Button>
          <Button
            variant="danger"
            onClick={handleMerge}
            disabled={loading || isLoading || !targetAccountId || eligibleTargets.length === 0}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t(K.wealth.modals.merge.merging)}
              </>
            ) : (
              <>
                <GitMerge className="w-4 h-4" />
                {t(K.wealth.modals.merge.confirm)}
              </>
            )}
          </Button>
        </>
      }
    >
      <div className="space-y-5 py-2">
        {error && <Alert variant="danger">{error}</Alert>}
        {progress && (
          <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-muted px-3 py-2 text-[12px] text-text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            {progress}
          </div>
        )}

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-10 space-y-3">
            <Loader2 className="h-7 w-7 animate-spin text-brand" />
            <p className="text-xs text-text-muted">{t(K.wealth.modals.merge.loadingTargets)}</p>
          </div>
        ) : eligibleTargets.length === 0 ? (
          <div className="rounded-lg border border-warning/30 bg-warning-subtle p-4 text-center">
            <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-warning" />
            <p className="text-[13px] font-medium text-text-primary">
              {t(K.wealth.modals.merge.noTargetTitle)}
            </p>
            <p className="mt-1 text-[12px] text-text-muted">
              {t(K.wealth.modals.merge.noTargetBody, { currency: sourceCurrency })}
            </p>
          </div>
        ) : (
          <>
            {/* Sources → Target visual */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-text-muted">
                {t(K.wealth.modals.merge.sourcesLabel)}
              </p>
              <div className="rounded-lg border border-border-subtle bg-surface-muted divide-y divide-border-subtle">
                {sourceAccounts.map((src) => (
                  <div key={src.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-text-primary">
                        {src.name}
                      </p>
                      <p className="text-[11px] text-text-muted">
                        {formatCurrency(src.currentBalance, src.currency)} ·{" "}
                        {t(K.wealth.card.txnsShort, { count: src._count?.transactions ?? 0 })}
                      </p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-text-muted" />
                  </div>
                ))}
              </div>
            </div>

            {/* Master account selector */}
            <div className="space-y-1.5">
              <Label htmlFor="target-account-select">
                {t(K.wealth.modals.merge.masterLabel)} <span className="text-danger">*</span>
              </Label>
              <Select
                id="target-account-select"
                value={targetAccountId}
                onChange={(e) => setExplicitTargetId(e.target.value)}
                disabled={loading}
              >
                {eligibleTargets.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.type.replace(/_/g, " ")}) —{" "}
                    {formatCurrency(acc.currentBalance, acc.currency)}
                  </option>
                ))}
              </Select>
            </div>

            {/* What will happen */}
            <div className="space-y-2 rounded-lg border border-border-subtle bg-surface-subtle p-3.5 text-[12px] text-text-muted">
              <p className="font-semibold text-text-primary">
                {t(K.wealth.modals.merge.whatHappens)}
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  All <strong className="text-text-primary">{totalTransactions}</strong>{" "}
                  {t(K.wealth.modals.merge.txnsMovedTo)}{" "}
                  <strong className="text-text-primary">
                    {targetAccount?.name ?? t(K.wealth.modals.merge.theMasterAccount)}
                  </strong>
                  .
                </li>
                <li>
                  {t(K.wealth.modals.merge.runningBalances)}{" "}
                  <code className="rounded bg-surface-muted px-1 text-[11px]">balanceAfter</code>{" "}
                  {t(K.wealth.modals.merge.recomputedNote)}
                </li>
                <li>{t(K.wealth.modals.merge.importsRelinked)}</li>
                <li>
                  The <strong className="text-text-primary">{sourceAccounts.length}</strong>{" "}
                  {t(K.wealth.modals.merge.sourceAccountsWillBe)}{" "}
                  <strong className="text-danger">
                    {t(K.wealth.modals.bulkDelete.permanentlyDeleted)}
                  </strong>
                  .
                </li>
              </ul>
            </div>
          </>
        )}
      </div>
    </Blade>
  );
}
