"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/PageHeader";
import { CommandBar, CommandBarButton } from "@/components/ui/CommandBar";
import { CreateFolderModal } from "@/components/folders/CreateFolderModal";
import { UploadModal } from "@/components/documents/UploadModal";
import { useUpload } from "@/app/contexts/UploadContext";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Folder, FolderPlus, ChevronRight, Users, FileText, Layers, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { csrfHeaders } from "@/lib/csrf-client";
import { HOUSEHOLD_FOLDER_TEMPLATES } from "@/lib/folder-templates";
import { cn } from "@/lib/utils";
import type { FolderWithCounts } from "@/types";

export function FoldersClient({ initialFolders }: { initialFolders: FolderWithCounts[] }) {
  const router = useRouter();
  const { toast } = useFeedback();
  const [folders, setFolders] = useState(initialFolders);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedTemplates, setSelectedTemplates] = useState<string[]>(() =>
    HOUSEHOLD_FOLDER_TEMPLATES.map((t) => t.id),
  );
  const [isApplyingTemplates, setIsApplyingTemplates] = useState(false);
  const { closeUpload, isOpen: isUploadOpen } = useUpload();
  const { isConnected } = useGoogleDriveStatus();

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setFolders(initialFolders);
  }, [initialFolders]);
  /* eslint-enable react-hooks/set-state-in-effect */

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
        throw new Error(data?.error || "Failed to create starter folders.");
      }
      if (Array.isArray(data?.folders)) {
        setFolders(data.folders);
      }
      toast(
        `Created ${data?.createdCount ?? selectedTemplates.length} household folder${
          (data?.createdCount ?? 0) === 1 ? "" : "s"
        }.`,
        "success",
      );
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not apply folder templates.", "error");
    } finally {
      setIsApplyingTemplates(false);
    }
  };

  const totalDocuments = folders.reduce((sum, f) => sum + (f._count?.documents || 0), 0);
  const totalChildren = folders.reduce((sum, f) => sum + (f._count?.children || 0), 0);

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader title="My Folders" icon={<Folder className="h-5 w-5" />} />

        <CommandBar>
          <CommandBarButton
            primary
            icon={<FolderPlus className="h-3.5 w-3.5 text-white" />}
            onClick={() => setIsCreateOpen(true)}
            disabled={!isConnected}
          >
            Create folder
          </CommandBarButton>
        </CommandBar>
      </div>

      <section className="space-y-3">
        <SectionHeader
          icon={<Layers className="h-4 w-4" />}
          title="Root folders"
          description="Top-level categories organizing your archive."
          count={folders.length}
          action={
            folders.length > 0 ? (
              <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-text-muted">
                <span className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  {totalDocuments} files
                </span>
                <span className="flex items-center gap-1.5">
                  <Folder className="h-3.5 w-3.5" />
                  {totalChildren} subfolders
                </span>
              </div>
            ) : undefined
          }
        />

        {folders.length === 0 ? (
          <Card className="p-0 overflow-hidden">
            <EmptyState
              icon={<Folder className="h-6 w-6" />}
              title="No folders created yet"
              description="Start with a curated household folder structure or create your own custom root folder."
              className="pb-6"
            />
            <div className="border-t border-border-subtle bg-surface-muted/35 px-5 py-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-[13px] font-semibold text-text-primary">
                    Household starter folders
                  </h4>
                  <p className="text-xs text-text-muted">
                    Select folders to provision now. They sync to Google Drive automatically when
                    you upload your first file.
                  </p>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-text-muted">
                  {selectedTemplates.length}/{HOUSEHOLD_FOLDER_TEMPLATES.length} selected
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {HOUSEHOLD_FOLDER_TEMPLATES.map((template) => {
                  const selected = selectedTemplates.includes(template.id);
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
                      <span className="min-w-0">
                        <span className="block text-[13px] font-medium text-text-primary">
                          {template.name}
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
                <Button
                  variant="secondary"
                  onClick={() => setIsCreateOpen(true)}
                  disabled={!isConnected || isApplyingTemplates}
                >
                  <FolderPlus className="h-4 w-4" />
                  Create custom folder
                </Button>
                <Button
                  onClick={handleApplyTemplates}
                  disabled={selectedTemplates.length === 0 || isApplyingTemplates}
                >
                  {isApplyingTemplates
                    ? "Applying folders..."
                    : `Apply starter folders (${selectedTemplates.length})`}
                </Button>
              </div>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {folders.map((folder) => (
              <Link
                key={folder.id}
                href={`/folders/${folder.id}`}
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
                        Shared ({folder.shares?.length ?? 0})
                      </Badge>
                    )}
                  </div>

                  <h3 className="mb-1 truncate text-[14px] font-semibold tracking-tight text-text-primary group-hover:text-brand">
                    {folder.name}
                  </h3>
                  <p className="font-mono text-[11px] tabular-nums text-text-muted">
                    {folder._count?.documents || 0} files · {folder._count?.children || 0}{" "}
                    subfolders
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-2.5 text-[11px] font-semibold text-brand">
                  <span>Open folder</span>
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
