"use client";

import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Alert } from "@/components/ui/Alert";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { formatCurrency } from "@/lib/wealth";
import type { WealthAccountDTO } from "@/types";

interface BulkDeleteAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Accounts the user has selected to delete. */
  accounts: WealthAccountDTO[];
  onDeleted?: () => void;
}

export function BulkDeleteAccountModal({
  isOpen,
  onClose,
  accounts,
  onDeleted,
}: BulkDeleteAccountModalProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const { toast } = useFeedback();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalTransactions = accounts.reduce((sum, a) => sum + (a._count?.transactions ?? 0), 0);

  const handleDelete = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/wealth/accounts/bulk-delete", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ accountIds: accounts.map((a) => a.id) }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t(K.wealth.modals.bulkDelete.deleteFailed));
      }

      toast(
        t(K.wealth.modals.bulkDelete.deletedToast, {
          accounts: accounts.length,
          transactions: totalTransactions,
        }),
        "success",
      );
      onClose();
      if (onDeleted) {
        onDeleted();
      } else {
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.wealth.modals.bulkDelete.deleteFailed));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Blade
      open={isOpen}
      onClose={onClose}
      title={t(K.wealth.modals.bulkDelete.title)}
      description={t(K.wealth.modals.bulkDelete.description, { count: accounts.length })}
      icon={<Trash2 className="h-4 w-4" />}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            <X className="w-4 h-4" />
            {t(K.common.cancel)}
          </Button>
          <Button variant="danger" onClick={handleDelete} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t(K.wealth.modals.bulkDelete.deleting)}
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                {t(K.wealth.modals.bulkDelete.confirm, { count: accounts.length })}
              </>
            )}
          </Button>
        </>
      }
    >
      <div className="space-y-5 py-2">
        {error && <Alert variant="danger">{error}</Alert>}

        {/* Accounts to be deleted */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-text-muted">
            {t(K.wealth.modals.bulkDelete.accountsToDelete)}
          </p>
          <div className="rounded-lg border border-danger/30 bg-danger-subtle divide-y divide-danger/20">
            {accounts.map((acc) => (
              <div key={acc.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-text-primary">{acc.name}</p>
                  <p className="text-[11px] text-text-muted">
                    {formatCurrency(acc.currentBalance, acc.currency)} ·{" "}
                    {t(K.wealth.card.txnsShort, { count: acc._count?.transactions ?? 0 })}
                  </p>
                </div>
                <Trash2 className="h-4 w-4 shrink-0 text-danger" />
              </div>
            ))}
          </div>
        </div>

        {/* Warning */}
        <div className="rounded-lg border border-warning/30 bg-warning-subtle p-4 text-center">
          <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-warning" />
          <p className="text-[13px] font-medium text-text-primary">
            {t(K.wealth.modals.bulkDelete.cannotUndo)}
          </p>
          <p className="mt-1 text-[12px] text-text-muted">
            All <strong className="text-text-primary">{totalTransactions}</strong>{" "}
            {t(K.wealth.modals.bulkDelete.warnTransactions)}
          </p>
        </div>

        {/* What will happen */}
        <div className="space-y-2 rounded-lg border border-border-subtle bg-surface-subtle p-3.5 text-[12px] text-text-muted">
          <p className="font-semibold text-text-primary">
            {t(K.wealth.modals.bulkDelete.whatHappens)}
          </p>
          <ul className="list-disc space-y-1 pl-4">
            <li>
              The <strong className="text-text-primary">{accounts.length}</strong>{" "}
              {t(K.wealth.modals.bulkDelete.selectedAccountsWillBe)}{" "}
              <strong className="text-danger">
                {t(K.wealth.modals.bulkDelete.permanentlyDeleted)}
              </strong>
              .
            </li>
            <li>
              All <strong className="text-text-primary">{totalTransactions}</strong>{" "}
              {t(K.wealth.modals.bulkDelete.linkedTransactionsWillBeDeleted)}
            </li>
            <li>{t(K.wealth.modals.bulkDelete.importsDeleted)}</li>
            <li>{t(K.wealth.modals.bulkDelete.cannotUndo)}.</li>
          </ul>
        </div>
      </div>
    </Blade>
  );
}
