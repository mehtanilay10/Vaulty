"use client";

import { ArrowRight, CheckCircle2, FolderPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Button } from "@/components/ui/Button";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { FOLDER_PACK_OPTIONS, type FolderTemplatePack } from "@/lib/folder-templates";
import { cn } from "@/lib/utils";

export interface LifeAdminChecklistProps {
  foldersCount: number;
  documentsCount: number;
  hasVault: boolean;
  hasRecovery: boolean;
  accountCount: number;
  remindersCount: number;
  familyCount: number;
  isDriveConnected: boolean;
  initialOnboardingCompletedAt?: string | null;
}

export function LifeAdminChecklist({
  foldersCount,
  documentsCount,
  hasVault,
  hasRecovery,
  accountCount,
  remindersCount,
  familyCount,
  isDriveConnected,
  initialOnboardingCompletedAt = null,
}: LifeAdminChecklistProps) {
  const router = useRouter();
  const { toast } = useFeedback();
  const { t } = useTranslation();
  const [dismissed, setDismissed] = useState(Boolean(initialOnboardingCompletedAt));
  const [foldersApplied, setFoldersApplied] = useState(false);
  const [selectedPack, setSelectedPack] = useState<FolderTemplatePack>("global");
  const [applyingFolders, setApplyingFolders] = useState(false);
  const [savingDismiss, setSavingDismiss] = useState(false);

  if (dismissed) {
    return null;
  }

  const hasFolders = foldersCount > 0 || foldersApplied;
  const tasks = [
    {
      id: "folders",
      label: t(K.dashboard.checklist.tasks.folders.label),
      done: hasFolders,
      href: "/my-vault/folders",
      detail: t(K.dashboard.checklist.tasks.folders.detail),
    },
    {
      id: "document",
      label: t(K.dashboard.checklist.tasks.document.label),
      done: documentsCount > 0,
      href: "/my-vault/documents",
      detail: isDriveConnected
        ? t(K.dashboard.checklist.tasks.document.detailDrive)
        : t(K.dashboard.checklist.tasks.document.detailNoDrive),
    },
    {
      id: "credentials",
      label: t(K.dashboard.checklist.tasks.credentials.label),
      done: hasVault && hasRecovery,
      href: hasVault ? "/settings" : "/my-vault/credentials",
      detail: hasVault
        ? t(K.dashboard.checklist.tasks.credentials.detailHasVault)
        : t(K.dashboard.checklist.tasks.credentials.detailNoVault),
    },
    {
      id: "wealth-or-reminder",
      label: t(K.dashboard.checklist.tasks.wealthOrReminder.label),
      done: accountCount > 0 || remindersCount > 0,
      href: "/my-vault/wealth/accounts",
      detail: t(K.dashboard.checklist.tasks.wealthOrReminder.detail),
    },
    {
      id: "family",
      label: t(K.dashboard.checklist.tasks.family.label),
      done: familyCount > 0,
      href: "/planning-sharing/family",
      detail: t(K.dashboard.checklist.tasks.family.detail),
    },
  ];

  const completedCount = tasks.filter((t) => t.done).length;
  const allComplete = completedCount === tasks.length;

  const handleApplyTemplates = async () => {
    if (applyingFolders) return;
    setApplyingFolders(true);
    try {
      const res = await fetch("/api/folders/templates", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(selectedPack === "global" ? {} : { pack: selectedPack }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || t(K.dashboard.checklist.applyingError));
      }
      setFoldersApplied(true);
      toast(t(K.dashboard.checklist.appliedToast, { count: data?.createdCount ?? 6 }), "success");
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : t(K.dashboard.checklist.createError), "error");
    } finally {
      setApplyingFolders(false);
    }
  };

  const handleDismiss = async () => {
    if (savingDismiss) return;
    setSavingDismiss(true);
    setDismissed(true);
    try {
      const res = await fetch("/api/user/onboarding", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ completed: true }),
      });
      if (!res.ok) {
        setDismissed(false);
        toast(t(K.dashboard.checklist.saveError), "error");
        return;
      }
      router.refresh();
    } catch {
      setDismissed(false);
      toast(t(K.dashboard.checklist.saveError), "error");
    } finally {
      setSavingDismiss(false);
    }
  };

  return (
    <section className="card overflow-hidden p-0" aria-label={t(K.dashboard.checklist.ariaLabel)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface-muted/40 px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-semibold tabular-nums text-brand">
            {completedCount}/{tasks.length}
          </span>
          <div>
            <h2 className="text-sm font-medium text-text-primary">
              {t(K.dashboard.checklist.title)}
            </h2>
            <p className="text-xs text-text-muted">
              {allComplete
                ? t(K.dashboard.checklist.complete)
                : t(K.dashboard.checklist.incomplete)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full bg-brand transition-[width] duration-300"
              style={{ width: `${(completedCount / tasks.length) * 100}%` }}
            />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleDismiss}
            disabled={savingDismiss}
            className="h-7 px-2 text-xs text-text-muted hover:text-text-primary"
            aria-label={
              allComplete
                ? t(K.dashboard.checklist.ariaComplete)
                : t(K.dashboard.checklist.ariaDismiss)
            }
          >
            {allComplete ? (
              t(K.dashboard.checklist.done)
            ) : (
              <>
                <X className="h-3.5 w-3.5" />
                {t(K.dashboard.checklist.dismiss)}
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 divide-y divide-border-subtle sm:grid-cols-2 sm:divide-y-0 sm:divide-x xl:grid-cols-5">
        {tasks.map((task) => {
          const isFolderAction = task.id === "folders" && !task.done;
          return (
            <div
              key={task.id}
              className="flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-surface-muted/35"
            >
              <Link href={task.href} className="group flex items-start gap-3">
                <span
                  className={cn(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                    task.done
                      ? "border-success/30 bg-success-subtle text-success"
                      : "border-border bg-surface-muted text-text-muted",
                  )}
                >
                  {task.done ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-text-muted/60" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold text-text-primary group-hover:text-brand">
                    {task.label}
                  </span>
                  <span className="mt-0.5 block text-[11.5px] leading-snug text-text-muted">
                    {task.done ? t(K.dashboard.checklist.ready) : task.detail}
                  </span>
                </span>
              </Link>

              {isFolderAction && (
                <div className="space-y-1.5 pl-8">
                  <div className="flex flex-wrap gap-1">
                    {FOLDER_PACK_OPTIONS.map((pack) => (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => setSelectedPack(pack.id)}
                        className={cn(
                          "rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                          selectedPack === pack.id
                            ? "border-brand/40 bg-brand-subtle text-brand"
                            : "border-border-subtle bg-surface text-text-muted hover:text-text-primary",
                        )}
                      >
                        {pack.id === "global"
                          ? "Global"
                          : pack.id === "regional"
                            ? "Regional"
                            : pack.id === "india"
                              ? "India"
                              : t(K.dashboard.checklist.packAll)}
                      </button>
                    ))}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleApplyTemplates}
                    disabled={applyingFolders}
                    className="h-7 px-2.5 text-[11.5px]"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                    {applyingFolders
                      ? t(K.dashboard.checklist.applying)
                      : t(K.dashboard.checklist.applyFolders)}
                  </Button>
                </div>
              )}

              {!task.done && !isFolderAction && (
                <div className="pl-8">
                  <Link
                    href={task.href}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-brand hover:underline"
                  >
                    {t(K.dashboard.checklist.setUp)} <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
