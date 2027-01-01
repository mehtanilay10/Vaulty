/* eslint-disable @next/next/no-img-element */
"use client";

import {
  ArrowLeft,
  Camera,
  Cloud,
  Download,
  Eye,
  File as FileIcon,
  FileImage,
  FileText,
  FolderInput,
  LayoutGrid,
  List,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";

import { useUpload } from "@/app/contexts/UploadContext";
import { useDemo } from "@/components/demo/DemoContext";
import { UploadModal } from "@/components/my-vault/documents/UploadModal";
import { FolderTreeSidebar } from "@/components/my-vault/folders/FolderTreeSidebar";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { AiStatusBadge } from "@/components/ui/AiStatusBadge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { FolderTreeSelect } from "@/components/ui/FolderTreeSelect";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { useGoogleDriveStatus } from "@/hooks/useGoogleDriveStatus";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { cn } from "@/lib/utils";
import type { DocumentWithRelations } from "@/types";

export function DocumentsClient({
  initialDocuments,
  folders,
  currentUserId,
  initialHasMore,
  initialTotal,
}: {
  initialDocuments: DocumentWithRelations[];
  folders: { id: string; name: string; parentId?: string | null }[];
  currentUserId: string;
  initialHasMore: boolean;
  initialTotal: number;
}) {
  const { t, formatDate } = useTranslation();
  const router = useRouter();
  const demo = useDemo();
  const [documents, setDocuments] = useState(initialDocuments);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [totalCount, setTotalCount] = useState(initialTotal);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadingResults, setLoadingResults] = useState(false);
  const [filterFolderId, setFilterFolderId] = useState("");
  const [searchFilter, setSearchFilter] = useState("");
  const deferredSearchFilter = useDeferredValue(searchFilter);
  const [typeFilter, setTypeFilter] = useState("all");
  const [aiFilter, setAiFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("recent");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveFolderId, setMoveFolderId] = useState("");
  const { confirmAction, toast } = useFeedback();
  const { openUpload, closeUpload, isOpen: isUploadOpen, openCamera } = useUpload();
  const searchParams = useSearchParams();
  const { isConnected } = useGoogleDriveStatus();
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    if (searchParams.get("upload") === "true" || searchParams.get("action") === "upload") {
      openUpload();
    }
  }, [searchParams, openUpload]);

  const handleRetryAi = async (documentId: string) => {
    setRetryingId(documentId);
    try {
      await fetch(`/api/documents/${documentId}/ai`, { method: "POST", headers: csrfHeaders() });
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === documentId
            ? {
                ...doc,
                aiProcessing: {
                  ...(doc.aiProcessing ?? { processedAt: null }),
                  status: "QUEUED",
                  updatedAt: new Date(),
                },
              }
            : doc,
        ),
      );
    } catch (err) {
      console.error(err);
    } finally {
      setRetryingId(null);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      setDocuments(initialDocuments);
      setCurrentPage(1);
      setHasMore(initialHasMore);
      setTotalCount(initialTotal);
    });
  }, [initialDocuments, initialHasMore, initialTotal]);

  const buildQuery = useCallback(
    (page: number) => {
      const params = new URLSearchParams({ page: String(page), limit: "50", sort: sortOrder });
      if (searchFilter.trim()) params.set("q", searchFilter.trim());
      if (typeFilter !== "all") params.set("fileType", typeFilter);
      if (aiFilter !== "all") params.set("aiStatus", aiFilter);
      if (filterFolderId) params.set("folderId", filterFolderId);
      return params.toString();
    },
    [sortOrder, searchFilter, typeFilter, aiFilter, filterFolderId],
  );

  useEffect(() => {
    const hasServerFilters = Boolean(
      searchFilter.trim() ||
      filterFolderId ||
      typeFilter !== "all" ||
      aiFilter !== "all" ||
      sortOrder !== "recent",
    );
    if (!hasServerFilters) {
      queueMicrotask(() => {
        setDocuments(initialDocuments);
        setCurrentPage(1);
        setHasMore(initialHasMore);
        setTotalCount(initialTotal);
        setLoadingResults(false);
      });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingResults(true);
      try {
        const response = await fetch(`/api/documents?${buildQuery(1)}`, {
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || t(K.documents.library.filterFailed));
        if (controller.signal.aborted) return;
        setDocuments(data.documents);
        setCurrentPage(1);
        setHasMore(data.pagination.hasMore);
        setTotalCount(data.pagination.total);
      } catch (error) {
        if (controller.signal.aborted) return;
        setBulkMessage(
          error instanceof Error ? error.message : t(K.documents.library.filterFailed),
        );
      } finally {
        setLoadingResults(false);
      }
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    buildQuery,
    searchFilter,
    filterFolderId,
    typeFilter,
    aiFilter,
    sortOrder,
    initialDocuments,
    initialHasMore,
    initialTotal,
    t,
  ]);

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const response = await fetch(`/api/documents?${buildQuery(currentPage + 1)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t(K.documents.library.loadMoreFailed));
      setDocuments((current) => {
        const existing = new Set(current.map((doc) => doc.id));
        return [
          ...current,
          ...(data.documents as DocumentWithRelations[]).filter((doc) => !existing.has(doc.id)),
        ];
      });
      setCurrentPage(data.pagination.page);
      setHasMore(data.pagination.hasMore);
      setTotalCount(data.pagination.total);
    } catch (error) {
      setBulkMessage(
        error instanceof Error ? error.message : t(K.documents.library.loadMoreFailed),
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const filteredDocs = useMemo(() => {
    const query = deferredSearchFilter.trim().toLowerCase();
    const result = documents.filter((doc) => {
      const matchesFolder = filterFolderId ? doc.folderId === filterFolderId : true;
      const matchesSearch = query
        ? doc.name.toLowerCase().includes(query) ||
          doc.folder?.name?.toLowerCase().includes(query) ||
          (Array.isArray(doc.tags) &&
            doc.tags.some((t) => t?.tag?.name?.toLowerCase().includes(query)))
        : true;
      const matchesType =
        typeFilter === "all" ||
        (typeFilter === "pdf"
          ? doc.mimeType === "application/pdf"
          : doc.mimeType.startsWith("image/"));
      const status = doc.aiProcessing?.status || "NOT_REQUESTED";
      const matchesAi = aiFilter === "all" || status === aiFilter;
      return matchesFolder && matchesSearch && matchesType && matchesAi;
    });
    result.sort((a, b) => {
      if (sortOrder === "name") return a.name.localeCompare(b.name);
      if (sortOrder === "oldest")
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      if (sortOrder === "opened")
        return (
          new Date(b.lastOpenedAt || b.createdAt).getTime() -
          new Date(a.lastOpenedAt || a.createdAt).getTime()
        );
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return result;
  }, [documents, filterFolderId, deferredSearchFilter, typeFilter, aiFilter, sortOrder]);

  const toggleSelected = (id: string) =>
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  const handleBulkAi = async () => {
    const ownedIds = selectedIds.filter((id) =>
      documents.some((doc) => doc.id === id && doc.ownerId === currentUserId),
    );
    if (!ownedIds.length) return;
    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const response = await fetch("/api/documents/ai/batch", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ documentIds: ownedIds }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t(K.documents.library.aiQueueFailed));
      setBulkMessage(t(K.documents.library.aiQueuedMsg, { count: data.queued }));
      const deletedSet = new Set(ownedIds);
      setDocuments((prev) => prev.filter((doc) => !deletedSet.has(doc.id)));
      setTotalCount((prev) => Math.max(0, prev - (data.deleted ?? ownedIds.length)));
      setSelectedIds([]);
    } catch (error) {
      setBulkMessage(error instanceof Error ? error.message : t(K.documents.library.bulkFailed));
    } finally {
      setBulkBusy(false);
    }
  };

  const getOwnedSelectedIds = () =>
    selectedIds.filter((id) =>
      documents.some((doc) => doc.id === id && doc.ownerId === currentUserId),
    );

  const handleBulkMove = async () => {
    const ownedIds = getOwnedSelectedIds();
    if (!ownedIds.length || !moveFolderId) return;
    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const response = await fetch("/api/documents/bulk", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ action: "move", documentIds: ownedIds, folderId: moveFolderId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t(K.documents.library.moveFailedApi));
      setBulkMessage(
        t(K.documents.library.movedMsg, {
          moved: data.moved,
          skipped: data.skipped
            ? t(K.documents.library.skippedSuffix, { count: data.skipped })
            : "",
        }),
      );
      const targetFolder = folders.find((f) => f.id === moveFolderId) ?? null;
      const movedSet = new Set(ownedIds);
      setDocuments((prev) =>
        prev.map((doc) =>
          movedSet.has(doc.id)
            ? {
                ...doc,
                folderId: moveFolderId,
                folder: targetFolder
                  ? { id: targetFolder.id, name: targetFolder.name }
                  : doc.folder,
              }
            : doc,
        ),
      );
      setSelectedIds([]);
      setMoveOpen(false);
      setMoveFolderId("");
    } catch (error) {
      setBulkMessage(
        error instanceof Error ? error.message : t(K.documents.library.bulkMoveFailed),
      );
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    const ownedIds = getOwnedSelectedIds();
    if (!ownedIds.length) return;
    const confirmed = await confirmAction({
      title: t(K.documents.library.deleteTitle, { count: ownedIds.length }),
      description: t(K.documents.library.deleteDesc),
      confirmLabel: t(K.documents.library.deleteConfirm),
      tone: "danger",
    });
    if (!confirmed) return;

    setBulkBusy(true);
    setBulkMessage(null);
    try {
      const response = await fetch("/api/documents/bulk", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ action: "delete", documentIds: ownedIds }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || t(K.documents.library.deleteFailedApi));
      const parts = [t(K.documents.library.deletedPart, { count: data.deleted })];
      if (data.failed) parts.push(t(K.documents.library.failedPart, { count: data.failed }));
      if (data.skipped) parts.push(t(K.documents.library.skippedPart, { count: data.skipped }));
      setBulkMessage(parts.join(", ") + ".");
      if (data.failedNames?.length) {
        toast(
          t(K.documents.library.deleteFailedNames, { names: data.failedNames.join(", ") }),
          "error",
        );
      }
      const deletedSet = new Set(ownedIds);
      setDocuments((prev) => prev.filter((doc) => !deletedSet.has(doc.id)));
      setTotalCount((prev) => Math.max(0, prev - (data.deleted ?? ownedIds.length)));
      setSelectedIds([]);
    } catch (error) {
      setBulkMessage(
        error instanceof Error ? error.message : t(K.documents.library.bulkDeleteFailed),
      );
    } finally {
      setBulkBusy(false);
    }
  };

  const hasFilters = Boolean(
    searchFilter || filterFolderId || typeFilter !== "all" || aiFilter !== "all",
  );

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <PageHeader title={t(K.documents.library.title)} icon={<FileText className="h-5 w-5" />} />

        <CommandBar
          farItems={
            <div className="flex items-center gap-0.5 rounded-lg border border-border-subtle bg-surface-muted/60 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                title={t(K.documents.library.gridView)}
                aria-label={t(K.documents.library.gridView)}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-md text-text-muted transition-colors",
                  viewMode === "grid"
                    ? "bg-surface text-brand shadow-2xs font-semibold"
                    : "hover:text-text-primary",
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                title={t(K.documents.library.listView)}
                aria-label={t(K.documents.library.listView)}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-md text-text-muted transition-colors",
                  viewMode === "list"
                    ? "bg-surface text-brand shadow-2xs font-semibold"
                    : "hover:text-text-primary",
                )}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          }
        >
          <CommandBarButton
            primary
            icon={<Upload className="h-3.5 w-3.5" />}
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
          <CommandBarDivider />
          <CommandBarButton
            icon={<ArrowLeft className="h-3.5 w-3.5" />}
            item={{
              key: "overview",
              label: t(K.documents.library.overview),
              href: "/my-vault/documents",
            }}
          />
          {selectedIds.length > 0 && (
            <>
              <CommandBarDivider />
              <CommandBarButton
                icon={<Sparkles className="h-3.5 w-3.5 text-brand" strokeWidth={1.5} />}
                onClick={handleBulkAi}
                disabled={bulkBusy}
              >
                {t(K.documents.library.queueAi, { count: selectedIds.length })}
              </CommandBarButton>
              <CommandBarButton
                icon={<FolderInput className="h-3.5 w-3.5" />}
                onClick={() => {
                  setMoveFolderId("");
                  setMoveOpen(true);
                }}
                disabled={bulkBusy}
              >
                {t(K.documents.library.move)}
              </CommandBarButton>
              <CommandBarButton onClick={() => setSelectedIds([])}>
                {t(K.documents.library.deselect)}
              </CommandBarButton>
              <CommandBarButton
                danger
                icon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={handleBulkDelete}
                disabled={bulkBusy}
              >
                {t(K.documents.library.delete)}
              </CommandBarButton>
            </>
          )}
        </CommandBar>
      </div>

      <div className="flex items-start gap-5">
        <FolderTreeSidebar
          folders={folders}
          activeFolderId={filterFolderId}
          onSelectFolder={setFilterFolderId}
        />
        <div className="min-w-0 flex-1 space-y-5">
          {!isConnected && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl border border-warning/30 bg-warning-subtle/40 text-text-primary">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning">
                  <Cloud className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-text-primary">
                    {t(K.documents.library.driveNotConnectedTitle)}
                  </p>
                  <p className="text-xs text-text-muted mt-0.5">
                    {t(K.documents.library.driveNotConnectedDesc)}
                  </p>
                </div>
              </div>
              <Link href="/settings">
                <Button size="sm" variant="secondary" className="shrink-0 gap-1.5">
                  <Cloud className="h-4 w-4" />
                  {t(K.documents.library.connectDrive)}
                </Button>
              </Link>
            </div>
          )}

          {filterFolderId && (
            <nav
              aria-label={t(K.documents.library.folderBreadcrumbAria)}
              className="mb-3 flex items-center gap-2 text-sm"
            >
              <button
                type="button"
                onClick={() => setFilterFolderId("")}
                className="text-text-muted hover:text-brand"
              >
                {t(K.documents.library.documentsCrumb)}
              </button>
              <span className="text-text-muted" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-text-primary">
                {folders.find((folder) => folder.id === filterFolderId)?.name ||
                  t(K.documents.library.folderFallback)}
              </span>
            </nav>
          )}

          <div className="toolbar-surface p-3">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <Input
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder={t(K.documents.library.searchPlaceholder)}
                  className="w-full pl-9"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-52">
                  <FolderTreeSelect
                    folders={folders}
                    value={filterFolderId}
                    onChange={setFilterFolderId}
                    allOptionLabel={t(K.documents.library.allFolders)}
                    placeholder={t(K.documents.library.allFolders)}
                    size="sm"
                  />
                </div>
                <Select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="w-full sm:w-28"
                >
                  <option value="all">{t(K.documents.library.allTypes)}</option>
                  <option value="pdf">{t(K.documents.library.typePdf)}</option>
                  <option value="image">{t(K.documents.library.typeImages)}</option>
                </Select>
                <Select
                  value={aiFilter}
                  onChange={(e) => setAiFilter(e.target.value)}
                  className="w-full sm:w-36"
                >
                  <option value="all">{t(K.documents.library.anyAiStatus)}</option>
                  <option value="COMPLETED">{t(K.documents.library.aiCompleted)}</option>
                  <option value="FAILED">{t(K.documents.library.aiFailed)}</option>
                  <option value="QUEUED">{t(K.documents.library.aiQueued)}</option>
                  <option value="PROCESSING">{t(K.documents.library.aiProcessing)}</option>
                </Select>
                <Select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                  className="w-full sm:w-36"
                >
                  <option value="recent">{t(K.documents.library.sortRecent)}</option>
                  <option value="oldest">{t(K.documents.library.sortOldest)}</option>
                  <option value="opened">{t(K.documents.library.sortOpened)}</option>
                  <option value="name">{t(K.documents.library.sortName)}</option>
                </Select>
                {hasFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearchFilter("");
                      setFilterFolderId("");
                      setTypeFilter("all");
                      setAiFilter("all");
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                    {t(K.documents.library.clear)}
                  </Button>
                )}
              </div>
            </div>
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between px-1 text-xs text-text-muted">
              <p>
                {t(K.documents.library.showingPrefix)}{" "}
                <span className="font-semibold text-text-primary">{filteredDocs.length}</span>{" "}
                {filteredDocs.length === 1
                  ? t(K.documents.library.nounDocument)
                  : t(K.documents.library.nounDocuments)}
                {hasFilters && totalCount !== filteredDocs.length && (
                  <span>{t(K.documents.library.filteredFrom, { total: totalCount })}</span>
                )}
              </p>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/25 bg-brand-subtle/40 px-4 py-3 shadow-xs">
                <span className="font-mono text-xs font-medium text-brand">
                  {t(K.documents.library.selectedCount, { count: selectedIds.length })}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={handleBulkAi} disabled={bulkBusy}>
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {bulkBusy
                      ? t(K.documents.library.queueing)
                      : t(K.documents.library.generateAiSummaries)}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setMoveFolderId("");
                      setMoveOpen(true);
                    }}
                    disabled={bulkBusy}
                  >
                    <FolderInput className="h-3.5 w-3.5" />
                    {t(K.documents.library.move)}
                  </Button>
                  <Button size="sm" variant="danger" onClick={handleBulkDelete} disabled={bulkBusy}>
                    <Trash2 className="h-3.5 w-3.5" />
                    {t(K.documents.library.delete)}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
                    {t(K.documents.library.clear)}
                  </Button>
                </div>
              </div>
            )}
            {bulkMessage && (
              <p role="status" className="text-sm text-text-secondary">
                {bulkMessage}
              </p>
            )}
            {loadingResults ? (
              <div className="py-12 text-center text-sm text-text-muted">
                {t(K.documents.library.updatingResults)}
              </div>
            ) : filteredDocs.length === 0 ? (
              <Card className="p-0">
                <EmptyState
                  icon={<FileText className="h-6 w-6" />}
                  title={t(K.documents.library.noDocsTitle)}
                  description={t(K.documents.library.noDocsDesc)}
                  action={
                    hasFilters ? (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setSearchFilter("");
                          setFilterFolderId("");
                        }}
                      >
                        <X className="h-4 w-4" />
                        {t(K.documents.library.clearFilters)}
                      </Button>
                    ) : (
                      <Button onClick={openUpload} disabled={!isConnected}>
                        <Upload className="h-4 w-4" />
                        {t(K.documents.library.uploadDocument)}
                      </Button>
                    )
                  }
                />
              </Card>
            ) : (
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                    : "overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-xs divide-y divide-border-subtle"
                }
              >
                {filteredDocs.map((doc) => (
                  <Link
                    key={doc.id}
                    href={`/my-vault/documents/${doc.id}`}
                    className={
                      viewMode === "grid"
                        ? "group flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4 shadow-xs transition-[background-color,border-color,box-shadow] duration-150 hover:border-border-strong hover:bg-surface-elevated hover:shadow-sm"
                        : "group/doc-row flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-surface-muted/70 sm:flex-row sm:items-center sm:justify-between"
                    }
                    onClick={(event) => {
                      if (
                        (event.target as HTMLElement).closest("button") ||
                        (event.target as HTMLElement).closest("a")
                      ) {
                        // Let link or button handle its own event
                      }
                    }}
                  >
                    <div
                      className={
                        viewMode === "grid" ? "min-w-0" : "flex min-w-0 flex-1 items-center gap-3.5"
                      }
                    >
                      <div
                        className={
                          viewMode === "grid"
                            ? "mb-3 flex items-start justify-between gap-2"
                            : "flex shrink-0 items-center gap-2.5"
                        }
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            aria-label={t(K.documents.library.selectAria, { name: doc.name })}
                            checked={selectedIds.includes(doc.id)}
                            onChange={() => toggleSelected(doc.id)}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                            }}
                            className="h-4 w-4 rounded accent-[var(--brand)]"
                          />
                          {doc.thumbnailUrl ? (
                            <img
                              src={doc.thumbnailUrl}
                              alt=""
                              className="h-10 w-10 rounded-lg border border-border-subtle object-cover shadow-2xs"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand">
                              {doc.mimeType === "application/pdf" ? (
                                <FileText className="h-5 w-5" />
                              ) : doc.mimeType.startsWith("image/") ? (
                                <FileImage className="h-5 w-5" />
                              ) : (
                                <FileIcon className="h-5 w-5" />
                              )}
                            </div>
                          )}
                        </div>
                        {viewMode === "grid" && (
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            {doc.ownerId !== currentUserId && (
                              <span className="rounded-full bg-info-subtle px-2 py-0.5 text-[10.5px] font-medium text-info">
                                {t(K.documents.library.sharedWithYou)}
                              </span>
                            )}
                            {(doc.shareLinks?.length ?? 0) > 0 && (
                              <span className="rounded-full bg-brand-subtle px-2 py-0.5 text-[10.5px] font-medium text-brand">
                                {t(K.documents.library.linkShared)}
                              </span>
                            )}
                            <AiStatusBadge
                              status={doc.aiProcessing?.status}
                              createdAt={doc.aiProcessing?.createdAt}
                              showQueueTime
                            />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        {doc.aiProcessing?.status === "FAILED" && doc.aiProcessing.errorMessage && (
                          <div className="mb-2 flex items-start justify-between gap-2 rounded-lg border border-danger/25 bg-danger-subtle/60 px-2.5 py-1.5">
                            <p className="line-clamp-2 flex-1 text-[10.5px] text-danger">
                              {doc.aiProcessing.errorMessage}
                            </p>
                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                handleRetryAi(doc.id);
                              }}
                              disabled={retryingId === doc.id}
                              className="whitespace-nowrap text-[10.5px] font-semibold text-brand hover:underline disabled:opacity-50"
                            >
                              {retryingId === doc.id
                                ? t(K.documents.library.retrying)
                                : t(K.documents.library.retry)}
                            </button>
                          </div>
                        )}

                        <p className="truncate font-mono text-[11px] text-text-muted">
                          {doc.folder?.name || t(K.documents.overview.unfiled)}
                        </p>
                        <h3 className="mb-1 truncate text-[13.5px] font-semibold tracking-tight text-text-primary group-hover:text-brand group-hover/doc-row:text-brand">
                          {doc.name}
                        </h3>

                        <div className="flex flex-wrap items-center gap-2">
                          {doc.expiryDate && (
                            <p
                              className={`font-mono text-[11px] tabular-nums ${(() => {
                                const t = new Date(doc.expiryDate).getTime();
                                return !isNaN(t) && t < now ? "text-danger" : "text-warning";
                              })()}`}
                            >
                              {(() => {
                                const expiryTime = new Date(doc.expiryDate).getTime();
                                return !isNaN(expiryTime) && expiryTime < now
                                  ? t(K.documents.library.expired)
                                  : t(K.documents.library.expires);
                              })()}{" "}
                              {(() => {
                                try {
                                  const d = new Date(doc.expiryDate);
                                  return isNaN(d.getTime())
                                    ? String(doc.expiryDate)
                                    : formatDate(d);
                                } catch {
                                  return String(doc.expiryDate);
                                }
                              })()}
                            </p>
                          )}
                          {viewMode === "list" && doc.ownerId !== currentUserId && (
                            <span className="rounded-full bg-info-subtle px-2 py-0.5 text-[10px] font-medium text-info">
                              {t(K.documents.library.sharedWithYou)}
                            </span>
                          )}
                          {viewMode === "list" && (doc.shareLinks?.length ?? 0) > 0 && (
                            <span className="rounded-full bg-brand-subtle px-2 py-0.5 text-[10px] font-medium text-brand">
                              {t(K.documents.library.linkShared)}
                            </span>
                          )}
                        </div>

                        {doc.tags?.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {doc.tags.map((t) => (
                              <span
                                key={t.tag.id}
                                className="rounded-full border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono text-[10px] text-text-secondary"
                              >
                                #{t.tag.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div
                      className={
                        viewMode === "grid"
                          ? "mt-3 flex items-center justify-between border-t border-border-subtle pt-2.5 font-mono text-[11px] tabular-nums text-text-muted"
                          : "flex shrink-0 items-center justify-between gap-4 pl-6 sm:pl-0 font-mono text-[11px] tabular-nums text-text-muted"
                      }
                    >
                      {viewMode === "list" && (
                        <div className="flex items-center gap-2">
                          <AiStatusBadge
                            status={doc.aiProcessing?.status}
                            createdAt={doc.aiProcessing?.createdAt}
                            showQueueTime
                          />
                          <div className="flex items-center gap-0.5 sm:opacity-0 sm:group-hover/doc-row:opacity-100 transition-opacity">
                            <button
                              type="button"
                              title={t(K.documents.library.downloadDoc)}
                              className="rounded-md p-1.5 text-text-muted hover:bg-surface-elevated hover:text-text-primary cursor-pointer"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                window.open(`/api/documents/${doc.id}/file`, "_blank");
                              }}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={t(K.documents.library.viewDocDetails)}
                              className="rounded-md p-1.5 text-text-muted hover:bg-surface-elevated hover:text-text-primary cursor-pointer"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (demo.isDemo) {
                                  demo.navigate(`/my-vault/documents/${doc.id}`);
                                } else {
                                  router.push(`/my-vault/documents/${doc.id}`);
                                }
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                      <div
                        className={
                          viewMode === "grid"
                            ? "flex items-center justify-between w-full"
                            : "flex flex-col items-end gap-0.5 text-right"
                        }
                      >
                        <span>{formatDate(doc.createdAt)}</span>
                        <span>{Math.round(doc.sizeBytes / 1024)} KB</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
          {hasMore && (
            <div className="flex justify-center pt-3">
              <Button
                variant="secondary"
                onClick={loadMore}
                disabled={loadingMore || loadingResults}
              >
                {loadingMore ? t(K.documents.library.loading) : t(K.documents.library.loadMore)}
              </Button>
            </div>
          )}

          <Modal
            open={moveOpen}
            onClose={() => !bulkBusy && setMoveOpen(false)}
            title={t(K.documents.library.moveTitle, { count: selectedIds.length })}
            description={t(K.documents.library.moveDesc)}
            maxWidth="sm"
            footer={
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setMoveOpen(false)} disabled={bulkBusy}>
                  {t(K.common.cancel)}
                </Button>
                <Button onClick={handleBulkMove} disabled={bulkBusy || !moveFolderId}>
                  {bulkBusy ? t(K.documents.library.moving) : t(K.documents.library.move)}
                </Button>
              </div>
            }
          >
            <FolderTreeSelect
              folders={folders}
              value={moveFolderId}
              onChange={setMoveFolderId}
              placeholder={t(K.documents.properties.folderPlaceholder)}
              disabled={bulkBusy}
            />
          </Modal>

          <UploadModal
            isOpen={isUploadOpen}
            onClose={closeUpload}
            onUploadSuccess={() => {
              router.refresh();
            }}
          />
        </div>
      </div>
    </div>
  );
}
