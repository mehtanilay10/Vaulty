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
    if (!expiryDate) return { label: "Unknown", variant: "default" as const };
    try {
      const now = new Date();
      const expiry = new Date(expiryDate);
      if (isNaN(expiry.getTime())) return { label: "Unknown", variant: "default" as const };
      const diffDays = Math.ceil((expiry.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      if (diffDays < 0) return { label: "Expired", variant: "danger" as const };
      if (diffDays <= 14) return { label: `${diffDays}d left`, variant: "danger" as const };
      if (diffDays <= 30) return { label: `${diffDays}d left`, variant: "warning" as const };
      return { label: `${diffDays}d left`, variant: "success" as const };
    } catch {
      return { label: "Unknown", variant: "default" as const };
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <PageHeader title="Documents" icon={<FileText className="h-5 w-5" />} />

        <CommandBar>
          <CommandBarButton
            primary
            icon={<Upload className="h-3.5 w-3.5 text-white" />}
            onClick={openUpload}
            disabled={!isConnected}
          >
            Upload
          </CommandBarButton>
          <CommandBarButton
            icon={<Camera className="h-3.5 w-3.5" />}
            onClick={() => openCamera()}
            disabled={!isConnected}
          >
            Scan
          </CommandBarButton>
          <CommandBarButton
            icon={<FolderPlus className="h-3.5 w-3.5" />}
            onClick={() => setIsCreateFolderOpen(true)}
            disabled={!isConnected}
          >
            New folder
          </CommandBarButton>
          <CommandBarDivider />
          <CommandBarButton
            icon={<FileText className="h-3.5 w-3.5" />}
            item={{ key: "browse", label: "Browse library", href: "/my-vault/documents/library" }}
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
              Google Drive is not connected
            </p>
            <p className="mt-0.5 text-xs text-text-muted">
              Connect your Google Drive in Settings to enable encrypted document storage, sync, and
              AI extraction.
            </p>
          </div>
          <Link href="/settings" className="shrink-0">
            <Button size="sm" variant="secondary" className="gap-1.5">
              <Cloud className="h-3.5 w-3.5" />
              Connect Drive
            </Button>
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Documents secured"
          value={stats.totalDocuments}
          icon={<FileText className="h-4 w-4" />}
          href="/my-vault/documents/library"
        />
        <StatCard
          label="Folders organized"
          value={stats.totalFolders}
          icon={<Folder className="h-4 w-4" />}
          tone="info"
          href="/my-vault/folders"
        />
        <StatCard
          label="AI summaries ready"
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
            title="Expiring documents"
            description="Renew or review documents with upcoming deadlines."
            count={expiringDocuments.length}
            action={
              expiringDocuments.length > 0 ? (
                <Badge variant="warning">Needs attention</Badge>
              ) : (
                <Link
                  href="/planning-sharing/reminders"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  Reminders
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
                  No documents expiring in the next 90 days
                </p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  AI-extracted and manual expiry dates will surface here automatically.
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
                          {doc.folder?.name || "Unfiled"}
                          {doc.expiryDate
                            ? ` · Expires ${(() => {
                                try {
                                  const d = new Date(doc.expiryDate);
                                  return isNaN(d.getTime())
                                    ? doc.expiryDate
                                    : d.toLocaleDateString();
                                } catch {
                                  return doc.expiryDate;
                                }
                              })()}`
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
            title="Recent documents"
            description="The latest records indexed into your vault."
            count={stats.totalDocuments}
            action={
              <Link
                href="/my-vault/documents/library"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                Browse library
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            }
          />

          {recentDocuments.length === 0 ? (
            <Card className="flex min-h-[12rem] flex-1 items-center justify-center">
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title="No documents uploaded yet"
                description="Upload medical reports, passports, tax returns, or certificates to build your archive."
                action={
                  <Button onClick={openUpload} disabled={!isConnected}>
                    <Upload className="h-4 w-4" />
                    Upload first document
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
                        {doc.folder?.name || "Unfiled"} ·{" "}
                        {new Date(doc.createdAt).toLocaleDateString()} ·{" "}
                        {Math.round(doc.sizeBytes / 1024)} KB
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
            title="My folders"
            description="Organize your files into nested collections."
            count={myFolders.length}
            action={
              <Link
                href="/my-vault/folders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                View all
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            }
          />

          {myFolders.length === 0 ? (
            <Card className="flex min-h-[12rem] flex-1 items-center justify-center">
              <EmptyState
                icon={<Folder className="h-6 w-6" />}
                title="No folders created yet"
                description="Create custom folders like Medical, Government, Education, or Financial to organize files."
                action={
                  <Button onClick={() => setIsCreateFolderOpen(true)} disabled={!isConnected}>
                    <FolderPlus className="h-4 w-4" />
                    Create root folder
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
                        {folder._count?.documents || 0} files · {folder._count?.children || 0}{" "}
                        subfolders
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
            title="Shared with me"
            description="Read-only folders shared with you by family members."
            count={sharedFolders.length}
            action={
              <Link
                href="/planning-sharing/shared"
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                View shared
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
                <p className="text-xs font-medium text-text-secondary">No shared folders</p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  Collections shared by family members will appear here.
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
                        Owner: {folder.owner?.name || folder.owner?.email} · Read only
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
