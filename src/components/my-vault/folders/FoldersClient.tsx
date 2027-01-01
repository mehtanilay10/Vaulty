"use client";

import {
  Check,
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  Layers,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useUpload } from "@/app/contexts/UploadContext";
import { UploadModal } from "@/components/my-vault/documents/UploadModal";
import { CreateFolderModal } from "@/components/my-vault/folders/CreateFolderModal";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton } from "@/components/ui/CommandBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { useGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import {
  FOLDER_PACK_OPTIONS,
  type FolderTemplatePack,
  HOUSEHOLD_FOLDER_TEMPLATES,
  resolveFolderTemplatePack,
} from "@/lib/folder-templates";
import { cn } from "@/lib/utils";
import { startViewTransition } from "@/lib/view-transition";
import type { FolderWithCounts } from "@/types";

const PACK_LABEL_KEYS: Record<string, { label: TranslationKey; subtitle: TranslationKey }> = {
  global: { label: K.folders.packGlobal, subtitle: K.folders.packGlobalSub },
  regional: { label: K.folders.packRegional, subtitle: K.folders.packRegionalSub },
  india: { label: K.folders.packIndia, subtitle: K.folders.packIndiaSub },
  all: { label: K.folders.packAll, subtitle: K.folders.packAllSub },
};

export function FoldersClient({ initialFolders }: { initialFolders: FolderWithCounts[] }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { toast } = useFeedback();
  const [folders, setFolders] = useState(initialFolders);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [showStarterPacks, setShowStarterPacks] = useState(false);
  const [activePack, setActivePack] = useState<FolderTemplatePack>("global");
  const [selectedTemplates, setSelectedTemplates] = useState<string[]>(() =>
    HOUSEHOLD_FOLDER_TEMPLATES.map((t) => t.id),
  );
  const [isApplyingTemplates, setIsApplyingTemplates] = useState(false);
  const { closeUpload, isOpen: isUploadOpen } = useUpload();
  const { isConnected } = useGoogleDriveStatus();

  const [prevInitialFolders, setPrevInitialFolders] = useState(initialFolders);

  if (initialFolders !== prevInitialFolders) {
    setPrevInitialFolders(initialFolders);
    setFolders(initialFolders);
  }

  const existingFolderNames = new Set(folders.map((f) => f.name.trim().toLowerCase()));
  const visibleTemplates = resolveFolderTemplatePack(activePack);

  const handleSelectPack = (pack: FolderTemplatePack) => {
    setActivePack(pack);
    const packTemplates = resolveFolderTemplatePack(pack);
    const newIds = packTemplates
      .filter((t) => !existingFolderNames.has(t.name.trim().toLowerCase()))
      .map((t) => t.id);
    setSelectedTemplates(newIds.length > 0 ? newIds : packTemplates.map((t) => t.id));
  };

  const toggleTemplate = (id: string) => {
    setSelectedTemplates((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleApplyTemplates = async () => {
    if (selectedTemplates.length === 0 || isApplyingTemplates) return;
    setIsApplyingTemplates(true);
    try {
      const res = await fetch("/api/folders/templates", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ templateIds: selectedTemplates }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || t(K.folders.errApplyFailed));
      }
      if (Array.isArray(data?.folders)) {
        setFolders(data.folders);
      }
      const created = data?.createdCount ?? selectedTemplates.length;
      const skipped = data?.skippedCount ? Number(data.skippedCount) : 0;
      toast(
        t(K.folders.createdToast, {
          n: created,
          plural: created === 1 ? "" : "s",
          skipped: skipped ? t(K.folders.alreadyExisted, { n: skipped }) : "",
        }),
        "success",
      );
      setShowStarterPacks(false);
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : t(K.folders.applyFailed), "error");
    } finally {
      setIsApplyingTemplates(false);
    }
  };

  const totalDocuments = folders.reduce((sum, f) => sum + (f._count?.documents || 0), 0);
  const totalChildren = folders.reduce((sum, f) => sum + (f._count?.children || 0), 0);

  const starterPackPanel = (
    <div className="border-t border-border-subtle bg-surface-muted/35 px-5 py-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-[13px] font-semibold text-text-primary">{t(K.folders.packsTitle)}</h4>
          <p className="text-xs text-text-muted">{t(K.folders.packsDesc)}</p>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-text-muted">
          {t(K.folders.selectedCount, {
            sel: selectedTemplates.length,
            total: visibleTemplates.length,
          })}
        </span>
      </div>

      <div
        className="mb-4 flex flex-wrap gap-1.5"
        role="tablist"
        aria-label={t(K.folders.packsAria)}
      >
        {FOLDER_PACK_OPTIONS.map((pack) => {
          const active = activePack === pack.id;
          return (
            <button
              key={pack.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (!active) startViewTransition(() => handleSelectPack(pack.id));
              }}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-left transition-colors",
                active
                  ? "border-brand/50 bg-brand-subtle text-brand"
                  : "border-border-subtle bg-surface text-text-secondary hover:text-text-primary",
              )}
            >
              <span className="block text-xs font-semibold">
                {t(PACK_LABEL_KEYS[pack.id]?.label ?? K.folders.packAll)}
              </span>
              <span className="block text-[10px] opacity-80">
                {t(PACK_LABEL_KEYS[pack.id]?.subtitle ?? K.folders.packAllSub)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {visibleTemplates.map((template) => {
          const selected = selectedTemplates.includes(template.id);
          const alreadyExists = existingFolderNames.has(template.name.trim().toLowerCase());
          return (
            <button
              key={template.id}
              type="button"
              onClick={() => toggleTemplate(template.id)}
              aria-pressed={selected}
              className={cn(
                "flex items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                selected
                  ? "border-brand/40 bg-brand-subtle/40"
                  : "border-border-subtle bg-surface hover:border-border-strong",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                  selected
                    ? "border-brand bg-brand text-white"
                    : "border-border bg-surface text-transparent",
                )}
              >
                <Check className="h-3 w-3" strokeWidth={2.5} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-1.5">
                  <span className="text-[13px] font-medium text-text-primary">{template.name}</span>
                  {alreadyExists && (
                    <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[9.5px] text-text-muted">
                      {t(K.folders.addedBadge)}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-snug text-text-muted">
                  {template.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
        {folders.length > 0 && (
          <Button
            variant="ghost"
            onClick={() => setShowStarterPacks(false)}
            disabled={isApplyingTemplates}
          >
            {t(K.folders.close)}
          </Button>
        )}
        <Button
          variant="secondary"
          onClick={() => setIsCreateOpen(true)}
          disabled={!isConnected || isApplyingTemplates}
        >
          <FolderPlus className="h-4 w-4" />
          {t(K.folders.createCustom)}
        </Button>
        <Button
          onClick={handleApplyTemplates}
          disabled={selectedTemplates.length === 0 || isApplyingTemplates}
        >
          {isApplyingTemplates
            ? t(K.folders.applying)
            : t(K.folders.applyStarter, { n: selectedTemplates.length })}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader title={t(K.folders.pageTitle)} icon={<Folder className="h-5 w-5" />} />

        <CommandBar>
          <CommandBarButton
            primary
            icon={<FolderPlus className="h-3.5 w-3.5 text-white" />}
            onClick={() => setIsCreateOpen(true)}
            disabled={!isConnected}
          >
            {t(K.folders.createFolderBtn)}
          </CommandBarButton>
          {folders.length > 0 && (
            <CommandBarButton
              icon={<Sparkles className="h-3.5 w-3.5 text-brand" />}
              onClick={() => setShowStarterPacks((prev) => !prev)}
            >
              {showStarterPacks ? t(K.folders.hideStarterPacks) : t(K.folders.showStarterPacks)}
            </CommandBarButton>
          )}
        </CommandBar>
      </div>

      {folders.length > 0 && showStarterPacks && (
        <Card className="overflow-hidden p-0">{starterPackPanel}</Card>
      )}

      <section className="space-y-3">
        <SectionHeader
          icon={<Layers className="h-4 w-4" />}
          title={t(K.folders.rootFolders)}
          description={t(K.folders.rootFoldersDesc)}
          count={folders.length}
          action={
            folders.length > 0 ? (
              <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-text-muted">
                <span className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  {t(K.folders.filesCount, { n: totalDocuments })}
                </span>
                <span className="flex items-center gap-1.5">
                  <Folder className="h-3.5 w-3.5" />
                  {t(K.folders.subfoldersCount, { n: totalChildren })}
                </span>
              </div>
            ) : undefined
          }
        />

        {folders.length === 0 ? (
          <Card className="p-0 overflow-hidden">
            <EmptyState
              icon={<Folder className="h-6 w-6" />}
              title={t(K.folders.noFoldersTitle)}
              description={t(K.folders.noFoldersDesc)}
              className="pb-6"
            />
            {starterPackPanel}
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {folders.map((folder) => (
              <Link
                key={folder.id}
                href={`/my-vault/folders/${folder.id}`}
                className="group flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4 shadow-xs transition-[background-color,border-color,box-shadow] duration-150 hover:border-border-strong hover:bg-surface-elevated hover:shadow-sm"
              >
                <div>
                  <div className="mb-4 flex items-start justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand transition-colors group-hover:border-brand/25 group-hover:bg-brand-subtle">
                      <Folder className="h-5 w-5" />
                    </div>
                    {(folder.shares?.length ?? 0) > 0 && (
                      <Badge variant="info">
                        <Users className="h-3 w-3" />
                        {t(K.folders.sharedBadge, { n: folder.shares?.length ?? 0 })}
                      </Badge>
                    )}
                  </div>

                  <h3 className="mb-1 truncate text-[14px] font-semibold tracking-tight text-text-primary group-hover:text-brand">
                    {folder.name}
                  </h3>
                  <p className="font-mono text-[11px] tabular-nums text-text-muted">
                    {t(K.folders.filesCount, { n: folder._count?.documents || 0 })} ·{" "}
                    {t(K.folders.subfoldersCount, { n: folder._count?.children || 0 })}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-2.5 text-[11px] font-semibold text-brand">
                  <span>{t(K.folders.openFolder)}</span>
                  <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <CreateFolderModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onFolderCreated={() => router.refresh()}
      />

      <UploadModal
        isOpen={isUploadOpen}
        onClose={closeUpload}
        onUploadSuccess={() => router.refresh()}
      />
    </div>
  );
}
