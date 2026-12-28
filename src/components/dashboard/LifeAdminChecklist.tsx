"use client";

import { ArrowRight, CheckCircle2, FolderPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Button } from "@/components/ui/Button";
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
      label: "Structure your archive",
      done: hasFolders,
      href: "/my-vault/folders",
      detail: "Apply 6 household starter folders",
    },
    {
      id: "document",
      label: "Protect 1 key document",
      done: documentsCount > 0,
      href: "/my-vault/documents",
      detail: isDriveConnected
        ? "Upload or scan an ID, policy, or deed"
        : "Connect Google Drive, then upload a file",
    },
    {
      id: "credentials",
      label: "Lock & back up credentials",
      done: hasVault && hasRecovery,
      href: hasVault ? "/settings" : "/my-vault/credentials",
      detail: hasVault
        ? "Save your offline recovery key in Settings"
        : "Create master password & recovery key",
    },
    {
      id: "wealth-or-reminder",
      label: "Track an account or due date",
      done: accountCount > 0 || remindersCount > 0,
      href: "/my-vault/wealth/accounts",
      detail: "Add a bank/card account or renewal alert",
    },
    {
      id: "family",
      label: "Add an emergency contact",
      done: familyCount > 0,
      href: "/planning-sharing/family",
      detail: "Invite a trusted family member (read-only)",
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
        throw new Error(data?.error || "Failed to apply household folders.");
      }
      setFoldersApplied(true);
      toast(
        `Applied ${data?.createdCount ?? 6} household folder${
          (data?.createdCount ?? 0) === 1 ? "" : "s"
        }.`,
        "success",
      );
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not create starter folders.", "error");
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
        toast("Could not save checklist state.", "error");
        return;
      }
      router.refresh();
    } catch {
      setDismissed(false);
      toast("Could not save checklist state.", "error");
    } finally {
      setSavingDismiss(false);
    }
  };

  return (
    <section className="card overflow-hidden p-0" aria-label="Life Admin Readiness">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface-muted/40 px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-semibold tabular-nums text-brand">
            {completedCount}/{tasks.length}
          </span>
          <div>
            <h2 className="text-sm font-medium text-text-primary">Life Admin Readiness</h2>
            <p className="text-xs text-text-muted">
              {allComplete
                ? "Your household essentials are in place."
                : "Complete these essentials to make your vault emergency-ready."}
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
            aria-label={allComplete ? "Complete checklist" : "Dismiss checklist"}
          >
            {allComplete ? (
              "Done"
            ) : (
              <>
                <X className="h-3.5 w-3.5" />
                Dismiss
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
                    {task.done ? "Ready" : task.detail}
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
                          : pack.id === "uae"
                            ? "UAE"
                            : pack.id === "india"
                              ? "India"
                              : "All"}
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
                    {applyingFolders ? "Applying..." : "Apply starter folders"}
                  </Button>
                </div>
              )}

              {!task.done && !isFolderAction && (
                <div className="pl-8">
                  <Link
                    href={task.href}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-brand hover:underline"
                  >
                    Set up <ArrowRight className="h-3 w-3" />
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
