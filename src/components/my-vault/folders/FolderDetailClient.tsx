/* eslint-disable @next/next/no-img-element */
"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";

import { useUpload } from "@/app/contexts/UploadContext";
import { PageHeader } from "@/components/shell/PageHeader";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";

const CreateFolderModal = dynamic(
  () =>
    import("@/components/my-vault/folders/CreateFolderModal").then((mod) => mod.CreateFolderModal),
  { ssr: false },
);
const UploadModal = dynamic(
  () => import("@/components/my-vault/documents/UploadModal").then((mod) => mod.UploadModal),
  { ssr: false },
);
const FolderPropertiesModal = dynamic(
  () =>
    import("@/components/my-vault/folders/FolderPropertiesModal").then(
      (mod) => mod.FolderPropertiesModal,
    ),
  { ssr: false },
);
const DocumentQA = dynamic(
  () => import("@/components/my-vault/documents/DocumentQA").then((mod) => mod.DocumentQA),
  { ssr: false },
);
import {
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  Layers,
  Lock,
  Settings,
  Sparkles,
  Upload,
} from "lucide-react";
import { useRouter } from "next/navigation";

import {
  type FolderTreeItem,
  FolderTreeSidebar,
} from "@/components/my-vault/folders/FolderTreeSidebar";
import { AiStatusBadge } from "@/components/ui/AiStatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { useGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";
import { K, useTranslation } from "@/i18n";
import type { FolderWithCounts } from "@/types";

export function FolderDetailClient({
  folder,
  breadcrumbs,
  isOwner,
  allFolders = [],
}: {
  folder: FolderWithCounts;
  breadcrumbs: { id: string; name: string }[];
  isOwner: boolean;
  allFolders?: FolderTreeItem[];
}) {
  const { t, formatDate } = useTranslation();
  const router = useRouter();
  const [isCreateSubfolderOpen, setIsCreateSubfolderOpen] = useState(false);
  const { openUpload, closeUpload, isOpen: isUploadOpen } = useUpload();
  const [isPropertiesOpen, setIsPropertiesOpen] = useState(false);
  const [isQaOpen, setIsQaOpen] = useState(false);
  const { isConnected } = useGoogleDriveStatus();

  const canAskAi = (folder.children?.length || 0) === 0 && (folder.documents?.length || 0) > 0;

  const refreshData = () => {
    router.refresh();
  };

  const isFamily = !isOwner;
  const owner = folder.owner;

  const crumbItems = isFamily
    ? [
        { label: t(K.nav.family), href: "/planning-sharing/family" },
        {
          label: owner?.name || owner?.email || t(K.folders.detail.familyMemberFallback),
          href: `/planning-sharing/family/${owner?.id}/documents`,
        },
        {
          label: t(K.documents.overview.title),
          href: `/planning-sharing/family/${owner?.id}/documents`,
        },
        ...breadcrumbs.map((crumb, index) => ({
          label: crumb.name,
          href: index === breadcrumbs.length - 1 ? undefined : `/my-vault/folders/${crumb.id}`,
        })),
      ]
    : [
        { label: t(K.nav.dashboard), href: "/dashboard" },
        { label: t(K.documents.overview.title), href: "/my-vault/documents" },
        { label: t(K.folders.pageTitle), href: "/my-vault/folders" },
        ...breadcrumbs.map((crumb, index) => ({
          label: crumb.name,
          href: index === breadcrumbs.length - 1 ? undefined : `/my-vault/folders/${crumb.id}`,
        })),
      ];

  return (
    <>
      <div className="space-y-3">
        <div className="space-y-3">
          <PageHeader
            breadcrumbs={crumbItems}
            title={folder.name}
            icon={<Folder className="h-5 w-5" />}
            actions={
              !isOwner ? (
                <Badge variant="info">
                  <Lock className="h-3 w-3" />
                  {t(K.folders.detail.sharedReadOnly)}
                </Badge>
              ) : undefined
            }
          />

          <CommandBar>
            {isOwner && isConnected && (
              <>
                <CommandBarButton
                  primary
                  icon={<Upload className="h-3.5 w-3.5 text-white" />}
                  onClick={openUpload}
                >
                  {t(K.folders.detail.uploadFile)}
                </CommandBarButton>
                <CommandBarButton
                  icon={<FolderPlus className="h-3.5 w-3.5" />}
                  onClick={() => setIsCreateSubfolderOpen(true)}
                >
                  {t(K.folders.detail.newSubfolder)}
                </CommandBarButton>
              </>
            )}
            <CommandBarButton
              icon={<Settings className="h-3.5 w-3.5" />}
              onClick={() => setIsPropertiesOpen(true)}
              title={t(K.folders.detail.editTitle)}
            >
              {t(K.folders.detail.edit)}
            </CommandBarButton>
            {canAskAi && (
              <>
                <CommandBarDivider />
                <CommandBarButton
                  icon={<Sparkles className="h-3.5 w-3.5 text-brand" strokeWidth={1.5} />}
                  onClick={() => setIsQaOpen(true)}
                >
                  {t(K.folders.detail.askAi)}
                </CommandBarButton>
              </>
            )}
          </CommandBar>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-5">
        {isOwner && allFolders.length > 0 && (
          <FolderTreeSidebar
            folders={allFolders}
            activeFolderId={folder.id}
            hrefForFolder={(id) => `/my-vault/folders/${id}`}
            allDocumentsHref="/my-vault/documents/library"
          />
        )}
        <div className="min-w-0 flex-1 space-y-6">
          {folder.children && folder.children.length > 0 && (
            <section className="space-y-3">
              <SectionHeader
                icon={<Layers className="h-4 w-4" />}
                title={t(K.folders.detail.subfolders)}
                description={t(K.folders.detail.subfoldersDesc)}
                count={folder.children.length}
              />
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
                {folder.children.map((sub) => (
                  <Link
                    key={sub.id}
                    href={`/my-vault/folders/${sub.id}`}
                    className="group flex items-center gap-3 rounded-xl border border-border-subtle bg-surface p-3.5 shadow-xs transition-[background-color,border-color,box-shadow] duration-150 hover:border-border-strong hover:bg-surface-elevated hover:shadow-sm"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand transition-colors group-hover:border-brand/25 group-hover:bg-brand-subtle">
                      <Folder className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[13px] font-semibold text-text-primary group-hover:text-brand">
                        {sub.name}
                      </h3>
                      <p className="font-mono text-[11px] tabular-nums text-text-muted">
                        {t(K.folders.detail.filesCount, { n: sub._count?.documents || 0 })}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <SectionHeader
              icon={<FileText className="h-4 w-4" />}
              title={t(K.folders.detail.filesInFolder)}
              description={t(K.folders.detail.filesInFolderDesc)}
              count={folder.documents?.length || 0}
            />

            {folder.documents?.length === 0 ? (
              <Card className="p-0">
                <EmptyState
                  icon={<FileText className="h-6 w-6" />}
                  title={t(K.folders.detail.emptyTitle)}
                  description={t(K.folders.detail.emptyDesc)}
                  action={
                    isOwner && isConnected ? (
                      <Button onClick={openUpload}>
                        <Upload className="h-4 w-4" />
                        {t(K.folders.detail.uploadTo, { name: folder.name })}
                      </Button>
                    ) : undefined
                  }
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {(folder.documents ?? []).map((doc) => (
                  <Link
                    key={doc.id}
                    href={
                      isFamily && owner?.id
                        ? `/planning-sharing/family/${owner.id}/documents/${doc.id}`
                        : `/my-vault/documents/${doc.id}`
                    }
                    className="group flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4 shadow-xs transition-[background-color,border-color,box-shadow] duration-150 hover:border-border-strong hover:bg-surface-elevated hover:shadow-sm"
                  >
                    <div>
                      <div className="mb-3 flex items-start justify-between gap-2">
                        {doc.thumbnailUrl ? (
                          <img
                            src={doc.thumbnailUrl}
                            alt=""
                            className="h-10 w-10 rounded-lg border border-border-subtle object-cover shadow-2xs"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand transition-colors group-hover:border-brand/25 group-hover:bg-brand-subtle">
                            <FileText className="h-5 w-5" />
                          </div>
                        )}
                        <AiStatusBadge
                          status={doc.aiProcessing?.status}
                          createdAt={doc.aiProcessing?.createdAt}
                        />
                      </div>

                      <h3 className="mb-1 truncate text-[13.5px] font-semibold tracking-tight text-text-primary group-hover:text-brand">
                        {doc.name}
                      </h3>

                      {doc.tags?.length > 0 && (
                        <div className="mb-3 flex flex-wrap gap-1">
                          {doc.tags.map((tag) => (
                            <span
                              key={tag.tag.id}
                              className="rounded-full border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono text-[10px] text-text-secondary"
                            >
                              #{tag.tag.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-2.5 font-mono text-[11px] tabular-nums text-text-muted">
                      <span>{formatDate(doc.createdAt)}</span>
                      <span>{Math.round(doc.sizeBytes / 1024)} KB</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <CreateFolderModal
        isOpen={isCreateSubfolderOpen}
        onClose={() => setIsCreateSubfolderOpen(false)}
        parentId={folder.id}
        onFolderCreated={refreshData}
      />

      <UploadModal
        isOpen={isUploadOpen}
        onClose={closeUpload}
        initialFolderId={folder.id}
        onUploadSuccess={refreshData}
      />

      <FolderPropertiesModal
        isOpen={isPropertiesOpen}
        onClose={() => setIsPropertiesOpen(false)}
        folder={folder}
        isOwner={isOwner}
        onFolderUpdated={refreshData}
      />

      {canAskAi && (
        <DocumentQA
          folderId={folder.id}
          folderName={folder.name}
          isOpen={isQaOpen}
          onClose={() => setIsQaOpen(false)}
        />
      )}
    </>
  );
}
