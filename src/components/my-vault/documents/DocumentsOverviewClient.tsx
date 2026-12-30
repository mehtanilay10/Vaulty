/* eslint-disable @next/next/no-img-element */
"use client";

import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cloud,
  FileText,
  Folder,
  FolderPlus,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { useUpload } from "@/app/contexts/UploadContext";
import { PageHeader } from "@/components/shell/PageHeader";
import { AiStatusBadge } from "@/components/ui/AiStatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatCard } from "@/components/ui/StatCard";
import { useGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";
import { K, useTranslation } from "@/i18n";
import type { DocumentWithRelations, FolderWithCounts } from "@/types";

const UploadModal = dynamic(
  () => import("@/components/my-vault/documents/UploadModal").then((mod) => mod.UploadModal),
  { ssr: false },
);
const CreateFolderModal = dynamic(
  () =>
    import("@/components/my-vault/folders/CreateFolderModal").then((mod) => mod.CreateFolderModal),
  { ssr: false },
);

export function DocumentsOverviewClient({
  recentDocuments,
  myFolders,
  sharedFolders,
  expiringDocuments = [],
  stats,
  initialDriveConnected = false,
}: {
  recentDocuments: DocumentWithRelations[];
  myFolders: FolderWithCounts[];
  sharedFolders: FolderWithCounts[];
  expiringDocuments?: {
    id: string;
    name: string;
    expiryDate: string | null;
    folder?: { id: string; name: string } | null;
  }[];
  stats: { totalDocuments: number; totalFolders: number; aiSummaries: number };
  initialDriveConnected?: boolean;
}) {
  const { t, formatDate } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { openUpload, closeUpload, isOpen: isUploadOpen, openCamera } = useUpload();
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const { isConnected: liveIsConnected, loading: driveLoading } = useGoogleDriveStatus();
  const isConnected = liveIsConnected || initialDriveConnected;

  useEffect(() => {
    if (searchParams.get("upload") === "true" || searchParams.get("action") === "upload") {
      openUpload();
    }
  }, [searchParams, openUpload]);

  const refreshData = () => {
    router.refresh();
  };

  const getUrgency = (expiryDate: string | null) => {
    const unknown = { label: t(K.documents.overview.urgencyUnknown), variant: "default" as const };
    if (!expiryDate) return unknown;
    try {
      const now = new Date();
      const expiry = new Date(expiryDate);
      if (isNaN(expiry.getTime())) return unknown;
      const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      if (diffDays < 0)
        return { label: t(K.documents.overview.urgencyExpired), variant: "danger" as const };
      return {
        label: t(K.documents.overview.urgencyDaysLeft, { days: diffDays }),
        variant: (diffDays <= 14 ? "danger" : diffDays <= 30 ? "warning" : "success") as
          "danger" | "warning" | "success",
      };
    } catch {
      return unknown;
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader title={t(K.documents.overview.title)} icon={<FileText className="h-5 w-5" />} />

        <CommandBar>
          <CommandBarButton
            primary
            icon={<Upload className="h-3.5 w-3.5 text-white" />}
            onClick={openUpload}
            disabled={!isConnected}
          >
            {t(K.documents.overview.upload)}
          </CommandBarButton>
          <CommandBarButton
            icon={<Camera className="h-3.5 w-3.5" />}
            onClick={() => openCamera()}
            disabled={!isConnected}
          >
            {t(K.documents.overview.scan)}
          </CommandBarButton>
          <CommandBarButton
            icon={<FolderPlus className="h-3.5 w-3.5" />}
            onClick={() => setIsCreateFolderOpen(true)}
            disabled={!isConnected}
          >
            {t(K.documents.overview.newFolder)}
          </CommandBarButton>
          <CommandBarDivider />
          <CommandBarButton
            icon={<FileText className="h-3.5 w-3.5" />}
            item={{
              key: "browse",
              label: t(K.documents.overview.browseLibrary),
              href: "/my-vault/documents/library",
            }}
          />
        </CommandBar>
      </div>

      {!isConnected && !driveLoading && (
        <div className="flex flex-col gap-3 rounded-xl border border-warning/35 bg-warning-subtle/30 px-4 py-3.5 sm:flex-row sm:items-center">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-warning/25 bg-surface text-warning">
            <Cloud className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-text-primary">
              {t(K.documents.overview.driveNotConnectedTitle)}
            </p>
            <p className="mt-0.5 text-xs text-text-muted">
              {t(K.documents.overview.driveNotConnectedDesc)}
            </p>
          </div>
          <Link href="/settings" className="shrink-0">
            <Button size="sm" variant="secondary" className="gap-1.5">
              <Cloud className="h-3.5 w-3.5" />
              {t(K.documents.overview.connectDrive)}
            </Button>
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label={t(K.documents.overview.statDocuments)}
          value={stats.totalDocuments}
          icon={<FileText className="h-4 w-4" />}
          href="/my-vault/documents/library"
        />
        <StatCard
          label={t(K.documents.overview.statFolders)}
          value={stats.totalFolders}
          icon={<Folder className="h-4 w-4" />}
          tone="info"
          href="/my-vault/folders"
        />
        <StatCard
          label={t(K.documents.overview.statAiSummaries)}
          value={stats.aiSummaries}
          icon={<Sparkles className="h-4 w-4" strokeWidth={1.5} />}
          tone="success"
          href="/my-vault/documents/library"
        />
      </div>

      {/* 2x2 Module Grid: Expiring documents, Recent documents, My folders, Shared with me */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* 1. Expiring documents */}
        <section className="flex flex-col space-y-3">
          <SectionHeader
            icon={<AlertTriangle className="h-4 w-4 text-warning" />}
            title={t(K.documents.overview.expiringTitle)}
            description={t(K.documents.overview.expiringDesc)}
            count={expiringDocuments.length}
            action={
              expiringDocuments.length > 0 ? (
                <Badge variant="warning">{t(K.documents.overview.needsAttention)}</Badge>
              ) : (
                <Link
                  href="/planning-sharing/reminders"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  {t(K.documents.overview.reminders)}
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              )
            }
          />

          {expiringDocuments.length === 0 ? (
            <Card className="flex min-h-[12rem] flex-1 items-center justify-center p-5">
              <div className="text-center">
                <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-success/25 bg-success-subtle text-success">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <p className="text-xs font-medium text-text-secondary">
                  {t(K.documents.overview.noExpiringTitle)}
                </p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  {t(K.documents.overview.noExpiringDesc)}
                </p>
              </div>
            </Card>
          ) : (
            <div className="flex-1 overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xs">
              <div className="divide-y divide-border-subtle">
                {expiringDocuments.slice(0, 6).map((doc) => {
                  const urgency = getUrgency(doc.expiryDate);
                  return (
                    <Link
                      key={doc.id}
                      href={`/my-vault/documents/${doc.id}`}
                      className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-surface-muted/70"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-warning/25 bg-warning-subtle/60 text-warning">
                        <AlertTriangle className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-text-primary group-hover:text-brand">
                          {doc.name}
                        </p>
                        <p className="truncate font-mono text-[11px] tabular-nums text-text-muted">
                          {doc.folder?.name || t(K.documents.overview.unfiled)}
                          {doc.expiryDate
                            ? ` · ${t(K.documents.overview.expiresOn, {
                                date: (() => {
                                  try {
                                    const d = new Date(doc.expiryDate);
                                    return isNaN(d.getTime()) ? doc.expiryDate : formatDate(d);
                                  } catch {
                                    return doc.expiryDate;
                                  }
                                })(),
                              })}`
                            : ""}
                        </p>
                      </div>
                      <Badge variant={urgency.variant}>{urgency.label}</Badge>
                      <ChevronRight className="hidden h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5 sm:block" />
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 2. Recent documents */}
        <section className="flex flex-col space-y-3">
          <SectionHeader
            icon={<Clock className="h-4 w-4" />}
            title={t(K.documents.overview.recentTitle)}
            description={t(K.documents.overview.recentDesc)}
            count={stats.totalDocuments}
            action={
              <Link
                href="/my-vault/documents/library"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                {t(K.documents.overview.browseLibraryLink)}
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            }
          />

          {recentDocuments.length === 0 ? (
            <Card className="flex min-h-[12rem] flex-1 items-center justify-center">
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title={t(K.documents.overview.noDocsTitle)}
                description={t(K.documents.overview.noDocsDesc)}
                action={
                  <Button onClick={openUpload} disabled={!isConnected}>
                    <Upload className="h-4 w-4" />
                    {t(K.documents.overview.uploadFirstDoc)}
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="flex-1 overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xs">
              <div className="divide-y divide-border-subtle">
                {recentDocuments.slice(0, 6).map((doc) => (
                  <Link
                    key={doc.id}
                    href={`/my-vault/documents/${doc.id}`}
                    className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-surface-muted/70"
                  >
                    {doc.thumbnailUrl ? (
                      <img
                        src={doc.thumbnailUrl}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-lg border border-border-subtle object-cover shadow-xs"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand transition-colors group-hover:border-brand/30 group-hover:bg-brand-subtle">
                        <FileText className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[13px] font-semibold text-text-primary group-hover:text-brand">
                        {doc.name}
                      </h3>
                      <p className="truncate font-mono text-[11px] tabular-nums text-text-muted">
                        {doc.folder?.name || t(K.documents.overview.unfiled)} ·{" "}
                        {formatDate(doc.createdAt)} · {Math.round(doc.sizeBytes / 1024)} KB
                      </p>
                    </div>
                    <AiStatusBadge
                      status={doc.aiProcessing?.status}
                      createdAt={doc.aiProcessing?.createdAt}
                    />
                    <ChevronRight className="hidden h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5 sm:block" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 3. My folders */}
        <section className="flex flex-col space-y-3">
          <SectionHeader
            icon={<Folder className="h-4 w-4" />}
            title={t(K.documents.overview.myFoldersTitle)}
            description={t(K.documents.overview.myFoldersDesc)}
            count={myFolders.length}
            action={
              <Link
                href="/my-vault/folders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                {t(K.documents.overview.viewAll)}
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            }
          />

          {myFolders.length === 0 ? (
            <Card className="flex min-h-[12rem] flex-1 items-center justify-center">
              <EmptyState
                icon={<Folder className="h-6 w-6" />}
                title={t(K.documents.overview.noFoldersTitle)}
                description={t(K.documents.overview.noFoldersDesc)}
                action={
                  <Button onClick={() => setIsCreateFolderOpen(true)} disabled={!isConnected}>
                    <FolderPlus className="h-4 w-4" />
                    {t(K.documents.overview.createRootFolder)}
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="flex-1 overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xs">
              <div className="divide-y divide-border-subtle">
                {myFolders.slice(0, 6).map((folder) => (
                  <Link
                    key={folder.id}
                    href={`/my-vault/folders/${folder.id}`}
                    className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-surface-muted/70"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand transition-colors group-hover:border-brand/25 group-hover:bg-brand-subtle">
                      <Folder className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[13px] font-semibold text-text-primary group-hover:text-brand">
                        {folder.name}
                      </h3>
                      <p className="font-mono text-[11px] tabular-nums text-text-muted">
                        {t(K.documents.overview.filesCount, {
                          files: folder._count?.documents || 0,
                        })}{" "}
                        ·{" "}
                        {t(K.documents.overview.subfoldersCount, {
                          count: folder._count?.children || 0,
                        })}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 4. Shared with me */}
        <section className="flex flex-col space-y-3">
          <SectionHeader
            icon={<Users className="h-4 w-4 text-success" />}
            title={t(K.documents.overview.sharedTitle)}
            description={t(K.documents.overview.sharedDesc)}
            count={sharedFolders.length}
            action={
              <Link
                href="/planning-sharing/shared"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                {t(K.documents.overview.viewShared)}
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            }
          />

          {sharedFolders.length === 0 ? (
            <Card className="flex min-h-[12rem] flex-1 items-center justify-center p-5">
              <div className="text-center">
                <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface-muted text-text-muted">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <p className="text-xs font-medium text-text-secondary">
                  {t(K.documents.overview.noSharedTitle)}
                </p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  {t(K.documents.overview.noSharedDesc)}
                </p>
              </div>
            </Card>
          ) : (
            <div className="flex-1 overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xs">
              <div className="divide-y divide-border-subtle">
                {sharedFolders.slice(0, 6).map((folder) => (
                  <Link
                    key={folder.id}
                    href={`/my-vault/folders/${folder.id}`}
                    className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-surface-muted/70"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-success/20 bg-success-subtle text-success">
                      <Folder className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[13px] font-semibold text-text-primary group-hover:text-brand">
                        {folder.name}
                      </h3>
                      <p className="truncate text-[11px] text-text-muted">
                        {t(K.documents.overview.ownerLine, {
                          owner:
                            folder.owner?.name ||
                            folder.owner?.email ||
                            t(K.documents.overview.unknownOwner),
                        })}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-text-muted transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <UploadModal isOpen={isUploadOpen} onClose={closeUpload} onUploadSuccess={refreshData} />

      <CreateFolderModal
        isOpen={isCreateFolderOpen}
        onClose={() => setIsCreateFolderOpen(false)}
        onFolderCreated={refreshData}
      />
    </div>
  );
}
