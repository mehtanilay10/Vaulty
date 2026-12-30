"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Select } from "@/components/ui/Select";
import { Tab, Tabs } from "@/components/ui/Tabs";
import { type DateInput, K, type TFunc, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";

const DocumentPropertiesModal = dynamic(
  () =>
    import("@/components/my-vault/documents/DocumentPropertiesModal").then(
      (mod) => mod.DocumentPropertiesModal,
    ),
  { ssr: false },
);
const ShareModal = dynamic(
  () => import("@/components/my-vault/documents/ShareModal").then((mod) => mod.ShareModal),
  { ssr: false },
);
const DocumentQA = dynamic(
  () => import("@/components/my-vault/documents/DocumentQA").then((mod) => mod.DocumentQA),
  { ssr: false },
);
const CameraScanModal = dynamic(
  () =>
    import("@/components/my-vault/documents/CameraScanModal").then((mod) => mod.CameraScanModal),
  { ssr: false },
);
import {
  AlertTriangle,
  ArrowLeftRight,
  BellRing,
  CloudOff,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCode,
  FileText,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { useDemo } from "@/components/demo/DemoContext";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import type { DocumentWithRelations } from "@/types";

// react-pdf/pdf.js reference browser-only APIs (for example DOMMatrix) at module
// evaluation time, so the viewer must never be imported during server rendering.
const DocumentViewer = dynamic(
  () => import("@/components/ui/DocumentViewer").then((mod) => mod.DocumentViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand" />
      </div>
    ),
  },
);

const REQUEST_TIMEOUT_MS = 30_000;

type TranslateFn = TFunc;

function messageForStatus(status: number, fallback: string, t: TranslateFn): string {
  switch (status) {
    case 401:
      return t(K.documents.detail.err401);
    case 403:
      return t(K.documents.detail.err403);
    case 404:
      return t(K.documents.detail.err404);
    case 409:
      return t(K.documents.detail.err409);
    case 413:
      return t(K.documents.detail.err413);
    case 429:
      return t(K.documents.detail.err429);
    default:
      return status >= 500 ? t(K.documents.detail.err500) : fallback;
  }
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function readErrorMessage(
  response: Response,
  fallback: string,
  t: TranslateFn,
): Promise<string> {
  try {
    const data = (await response.json()) as { error?: unknown };
    if (typeof data?.error === "string" && data.error) return data.error;
  } catch {
    // Fall through to status-based message when the body is not JSON.
  }
  return messageForStatus(response.status, fallback, t);
}

function describeFetchError(error: unknown, fallback: string, t: TranslateFn): string {
  if (error instanceof DOMException && error.name === "AbortError") {
    return t(K.documents.detail.errTimeout);
  }
  if (error instanceof TypeError) {
    return t(K.documents.detail.errNetwork);
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

function safeFormatDate(
  dateStr: string | null | undefined,
  formatDate: (value: DateInput) => string,
  fallback = "",
): string {
  if (!dateStr) return fallback;
  try {
    const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T12:00:00`);
    if (isNaN(d.getTime())) {
      const fallbackDate = new Date(dateStr);
      return isNaN(fallbackDate.getTime()) ? fallback || dateStr : formatDate(fallbackDate);
    }
    return formatDate(d);
  } catch {
    return fallback || dateStr;
  }
}

function safeIsoDate(dateVal: string | Date | null | undefined): string {
  if (!dateVal) return "";
  try {
    const d = new Date(dateVal);
    return isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

export function DocumentDetailClient({
  document,
  folders,
  isOwner,
  familyOwner,
}: {
  document: DocumentWithRelations;
  folders: { id: string; name: string; parentId?: string | null }[];
  isOwner: boolean;
  familyOwner?: { id: string; name: string | null; email: string | null } | null;
}) {
  const { t, formatDate, formatNumber } = useTranslation();
  const router = useRouter();
  const demo = useDemo();
  const { toast, confirmAction } = useFeedback();
  const [activeTab, setActiveTab] = useState<
    "status" | "preview" | "summary" | "interpretation" | "text"
  >("preview");
  const [isPropertiesOpen, setIsPropertiesOpen] = useState(false);
  const [isRetryingAi, setIsRetryingAi] = useState(false);
  const [aiErrorMessage, setAiErrorMessage] = useState<string | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isQaOpen, setIsQaOpen] = useState(false);
  const [isAddPageOpen, setIsAddPageOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [linkedAccounts, setLinkedAccounts] = useState(document.wealthAccounts || []);
  const [showAccountLinker, setShowAccountLinker] = useState(false);
  const [wealthAccountOptions, setWealthAccountOptions] = useState<
    Array<{ id: string; name: string; type: string }>
  >([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [linkingAccount, setLinkingAccount] = useState(false);

  const [prevDocId, setPrevDocId] = useState(document.id);
  const [prevDocLinks, setPrevDocLinks] = useState(document.wealthAccounts);
  if (document.id !== prevDocId || document.wealthAccounts !== prevDocLinks) {
    setPrevDocId(document.id);
    setPrevDocLinks(document.wealthAccounts);
    setLinkedAccounts(document.wealthAccounts || []);
  }

  useEffect(() => {
    if (!showAccountLinker || wealthAccountOptions.length > 0) return;
    let active = true;
    fetch("/api/wealth/accounts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.accounts)) {
          setWealthAccountOptions(
            data.accounts.map((a: { id: string; name: string; type: string }) => ({
              id: a.id,
              name: a.name,
              type: a.type,
            })),
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [showAccountLinker, wealthAccountOptions.length]);

  const handleDeleteDocument = async () => {
    const confirmed = await confirmAction({
      title: t(K.documents.detail.deleteTitle),
      description: t(K.documents.detail.deleteDesc, { name: document.name }),
      confirmLabel: t(K.documents.detail.deleteConfirm),
      tone: "danger",
    });
    if (!confirmed) return;

    setIsDeleting(true);
    try {
      const res = await fetch(`/api/documents/${document.id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t(K.documents.detail.deleteFailed));
      }
      toast(t(K.documents.detail.deleted), "info");
      if (demo.isDemo) {
        demo.navigate("/my-vault/documents");
      } else {
        router.push("/my-vault/documents");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : t(K.documents.detail.deleteFailed), "error");
      setIsDeleting(false);
    }
  };

  const aiStatus = document.aiProcessing?.status;
  const isAiPending = aiStatus === "QUEUED" || aiStatus === "PROCESSING" || isRetryingAi;

  // Poll for AI completion when status is queued or processing
  useEffect(() => {
    if (!isAiPending) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/documents/${document.id}`, {
          headers: { "Cache-Control": "no-cache" },
        });
        if (!res.ok) return;
        const data = await res.json();
        const currentStatus = data.document?.aiProcessing?.status;
        if (currentStatus && currentStatus !== "QUEUED" && currentStatus !== "PROCESSING") {
          clearInterval(interval);
          router.refresh();
        }
      } catch {
        // Ignore polling errors
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [isAiPending, document.id, router]);

  const fileProxyUrl = `/api/documents/${document.id}/file`;
  const extractedMetadata = document.aiProcessing?.extractedMetadata as
    | {
        documentType?: string | null;
        expiryDate?: string | null;
        expiryDateConfidence?: number;
        expiryDateEvidence?: string | null;
        importantDates?: Array<{
          type: string;
          date: string;
          confidence: number;
          evidence?: string | null;
        }>;
      }
    | null
    | undefined;
  const [reviewExpiryDate, setReviewExpiryDate] = useState(() => {
    if (extractedMetadata?.expiryDate) return extractedMetadata.expiryDate;
    return safeIsoDate(document.expiryDate);
  });
  const [reviewImportantDates, setReviewImportantDates] = useState(() => {
    const dates = Array.isArray(extractedMetadata?.importantDates)
      ? extractedMetadata.importantDates
      : [];
    return dates.map((item) => ({ ...item, date: item?.date || "" }));
  });
  const [savingDates, setSavingDates] = useState(false);
  const [dateReviewMessage, setDateReviewMessage] = useState<string | null>(null);
  const saveReviewedDates = async () => {
    setSavingDates(true);
    setDateReviewMessage(null);
    try {
      const response = await fetchWithTimeout(`/api/documents/${document.id}/dates`, {
        method: "PUT",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          expiryDate: reviewExpiryDate || null,
          importantDates: reviewImportantDates.map((item) => ({
            type: item.type,
            date: item.date || null,
            confidence: item.confidence,
            evidence: item.evidence || null,
          })),
        }),
      });
      if (!response.ok) {
        throw new Error(await readErrorMessage(response, t(K.documents.detail.datesSaveFailed), t));
      }
      setDateReviewMessage(t(K.documents.detail.datesSaved));
      router.refresh();
    } catch (error) {
      setDateReviewMessage(describeFetchError(error, t(K.documents.detail.datesSaveFailed), t));
    } finally {
      setSavingDates(false);
    }
  };
  const extractedExpiryIsEffective = Boolean(
    extractedMetadata?.expiryDate &&
    document.expiryDate &&
    safeIsoDate(document.expiryDate) === extractedMetadata.expiryDate,
  );

  const refreshData = () => {
    router.refresh();
  };

  const handleRetryAi = async () => {
    setIsRetryingAi(true);
    setAiErrorMessage(null);
    try {
      const response = await fetchWithTimeout(`/api/documents/${document.id}/ai`, {
        method: "POST",
        headers: csrfHeaders(),
      });
      if (!response.ok) {
        throw new Error(await readErrorMessage(response, t(K.documents.detail.aiStartFailed), t));
      }
      router.refresh();
    } catch (err) {
      setAiErrorMessage(describeFetchError(err, t(K.documents.detail.aiStartFailed), t));
    } finally {
      setIsRetryingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="space-y-3">
          <PageHeader
            breadcrumbs={[
              ...(familyOwner
                ? [
                    { label: t(K.nav.family), href: "/planning-sharing/family" },
                    {
                      label: t(K.documents.detail.familyDocuments, {
                        name:
                          familyOwner.name ||
                          familyOwner.email ||
                          t(K.documents.detail.familyMemberFallback),
                      }),
                      href: `/planning-sharing/family/${familyOwner.id}/documents`,
                    },
                  ]
                : [
                    { label: t(K.nav.dashboard), href: "/dashboard" },
                    { label: t(K.documents.overview.title), href: "/my-vault/documents" },
                  ]),
              ...(document.folder
                ? [{ label: document.folder.name, href: `/my-vault/folders/${document.folder.id}` }]
                : []),
              { label: document.name },
            ]}
            title={document.name}
            truncateTitle
            icon={<FileText className="h-5 w-5" />}
            actions={
              !isOwner ? (
                <Badge variant="info">
                  <Lock className="h-3 w-3" />
                  {t(K.documents.detail.sharedReadOnly)}
                </Badge>
              ) : undefined
            }
          />

          <CommandBar
            farItems={
              isOwner ? (
                <CommandBarButton
                  danger
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={handleDeleteDocument}
                  disabled={isDeleting}
                >
                  {isDeleting ? t(K.documents.detail.deleting) : t(K.documents.detail.delete)}
                </CommandBarButton>
              ) : undefined
            }
          >
            {isOwner && (
              <>
                <CommandBarButton
                  icon={<Edit3 className="h-3.5 w-3.5" />}
                  onClick={() => setIsPropertiesOpen(true)}
                >
                  {t(K.documents.detail.edit)}
                </CommandBarButton>
                {(document.mimeType === "application/pdf" ||
                  document.mimeType.startsWith("image/")) && (
                  <CommandBarButton
                    icon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => setIsAddPageOpen(true)}
                  >
                    {t(K.documents.detail.addPage)}
                  </CommandBarButton>
                )}
                <CommandBarButton
                  icon={<Share2 className="h-3.5 w-3.5" />}
                  onClick={() => setIsShareOpen(true)}
                >
                  {t(K.documents.detail.share)}
                </CommandBarButton>
                <CommandBarDivider />
              </>
            )}
            <CommandBarButton
              icon={<Sparkles className="h-3.5 w-3.5 text-brand" strokeWidth={1.5} />}
              onClick={() => setIsQaOpen(true)}
            >
              {t(K.documents.detail.askAi)}
            </CommandBarButton>
            <CommandBarDivider />
            <CommandBarButton
              icon={<Download className="h-3.5 w-3.5" />}
              item={{ key: "download", label: t(K.documents.detail.download), href: fileProxyUrl }}
            />
            {document.storageProvider === "GOOGLE_DRIVE" && document.storageWebViewLink && (
              <CommandBarButton
                icon={<ExternalLink className="h-3.5 w-3.5" />}
                item={{
                  key: "drive",
                  label: t(K.documents.detail.openInDrive),
                  href: document.storageWebViewLink,
                }}
              />
            )}
          </CommandBar>
        </div>

        {document.tags?.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {document.tags.map((tag) => (
              <span
                key={tag.tag.id}
                className="rounded-full border border-border-subtle bg-surface-muted px-2.5 py-0.5 font-mono text-[11px] font-medium text-text-secondary"
              >
                #{tag.tag.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <Card className="overflow-hidden p-0">
        <div className="px-4 pt-2">
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
            <Tab
              value="status"
              active={activeTab === "status"}
              onClick={() => setActiveTab("status")}
              icon={<SlidersHorizontal className="h-4 w-4 text-text-secondary" />}
            >
              {t(K.documents.detail.tabStatus)}
            </Tab>
            <Tab
              value="preview"
              active={activeTab === "preview"}
              onClick={() => setActiveTab("preview")}
              icon={<Eye className="h-4 w-4" />}
            >
              {t(K.documents.detail.tabPreview)}
            </Tab>
            <Tab
              value="summary"
              active={activeTab === "summary"}
              onClick={() => setActiveTab("summary")}
              icon={<Sparkles className="h-4 w-4 text-warning" strokeWidth={1.5} />}
            >
              {t(K.documents.detail.tabSummary)}
            </Tab>
            <Tab
              value="interpretation"
              active={activeTab === "interpretation"}
              onClick={() => setActiveTab("interpretation")}
              icon={<FileText className="h-4 w-4 text-brand" />}
            >
              {t(K.documents.detail.tabInterpretation)}
            </Tab>
            <Tab
              value="text"
              active={activeTab === "text"}
              onClick={() => setActiveTab("text")}
              icon={<FileCode className="h-4 w-4 text-success" />}
            >
              {t(K.documents.detail.tabText)}
            </Tab>
          </Tabs>
        </div>

        <div className="p-4 sm:p-5">
          {activeTab === "status" && (
            <div className="space-y-5">
              {!document.aiProcessing && !isOwner && (
                <div className="rounded-xl border border-border-subtle bg-surface-muted/40 p-5 text-xs text-text-muted">
                  {t(K.documents.detail.noAiShared)}
                </div>
              )}
              {(document.aiProcessing || isOwner) && (
                <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
                  <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-warning/25 bg-warning-subtle/60 text-warning">
                        <Sparkles className="h-4 w-4" strokeWidth={1.5} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[13.5px] font-semibold text-text-primary">
                            {t(K.documents.detail.aiAnalysis)}
                          </p>
                          <Badge
                            variant={
                              document.aiProcessing?.status === "COMPLETED"
                                ? "success"
                                : document.aiProcessing?.status === "FAILED"
                                  ? "danger"
                                  : document.aiProcessing?.status
                                    ? "warning"
                                    : "default"
                            }
                          >
                            {(document.aiProcessing?.status || "NOT_REQUESTED").replace(/_/g, " ")}
                          </Badge>
                          {isAiPending && (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-warning">
                              <RefreshCw className="h-3 w-3 animate-spin" />
                              {t(K.documents.detail.processingBackground)}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-text-muted">
                          {t(K.documents.detail.aiDesc)}
                        </p>
                        {document.aiProcessing?.status === "FAILED" &&
                          document.aiProcessing.errorMessage && (
                            <p className="mt-1 text-xs text-danger">
                              {document.aiProcessing.errorMessage}
                            </p>
                          )}
                      </div>
                    </div>

                    {isOwner && (
                      <Button
                        variant={
                          document.aiProcessing?.status === "FAILED" ? "primary" : "secondary"
                        }
                        size="sm"
                        onClick={handleRetryAi}
                        disabled={isRetryingAi}
                        className="shrink-0"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${isRetryingAi ? "animate-spin" : ""}`}
                        />
                        {document.aiProcessing?.status === "FAILED"
                          ? t(K.documents.detail.retryAi)
                          : document.aiProcessing?.status
                            ? t(K.documents.detail.rerunAi)
                            : t(K.documents.detail.enableAi)}
                      </Button>
                    )}
                  </div>

                  {aiErrorMessage && (
                    <div className="border-t border-border-subtle px-5 py-3">
                      <Alert variant="danger" className="text-xs">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{aiErrorMessage}</span>
                      </Alert>
                    </div>
                  )}

                  {extractedMetadata?.expiryDate && (
                    <div className="border-t border-border-subtle bg-success-subtle/30 px-5 py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-mono text-xs font-medium text-text-primary">
                          {t(K.documents.detail.expiryDetected)}
                        </p>
                        <div className="flex items-center gap-2">
                          <Badge variant="default">
                            {t(K.documents.detail.confidencePct, {
                              pct: Math.round((extractedMetadata.expiryDateConfidence || 0) * 100),
                            })}
                          </Badge>
                          <Badge variant={extractedExpiryIsEffective ? "success" : "warning"}>
                            {extractedExpiryIsEffective
                              ? t(K.documents.detail.appliedToReminders)
                              : t(K.documents.detail.reviewSuggestedDate)}
                          </Badge>
                        </div>
                      </div>
                      <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-text-primary">
                        {safeFormatDate(extractedMetadata.expiryDate, formatDate)}
                      </p>
                      {extractedMetadata.expiryDateEvidence && (
                        <p className="mt-1 text-xs text-text-muted">
                          {t(K.documents.detail.evidence, {
                            text: extractedMetadata.expiryDateEvidence,
                          })}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-text-muted">
                        {extractedExpiryIsEffective
                          ? t(K.documents.detail.appliedHint)
                          : t(K.documents.detail.notAppliedHint)}
                      </p>
                    </div>
                  )}

                  {Boolean(
                    extractedMetadata?.expiryDate ||
                    document.expiryDate ||
                    reviewImportantDates.length > 0,
                  ) && (
                    <div className="border-t border-border-subtle bg-surface-muted/40 px-5 py-4">
                      <p className="text-xs font-semibold text-text-primary">
                        {t(K.documents.detail.datesReviewTitle)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-text-muted">
                        {t(K.documents.detail.datesReviewDesc)}
                      </p>

                      {isOwner && Boolean(extractedMetadata?.expiryDate || document.expiryDate) && (
                        <div className="mt-4 max-w-xs">
                          <Label
                            htmlFor="review-expiry-date"
                            className="mb-1.5 text-xs font-medium text-text-secondary"
                          >
                            {t(K.documents.detail.docExpiryDate)}
                          </Label>
                          <Input
                            id="review-expiry-date"
                            type="date"
                            value={reviewExpiryDate}
                            onChange={(event) => setReviewExpiryDate(event.target.value)}
                            className="font-mono text-xs tabular-nums"
                          />
                        </div>
                      )}

                      {reviewImportantDates.length > 0 && (
                        <div className="mt-4 divide-y divide-border-subtle">
                          {reviewImportantDates.map((item, index) => (
                            <div
                              key={`${item.type}-${index}`}
                              className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_190px] sm:items-center"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-xs font-semibold text-text-primary">
                                    {item.type}
                                  </p>
                                  <Badge variant={item.confidence >= 0.85 ? "success" : "warning"}>
                                    {t(K.documents.detail.confidencePct, {
                                      pct: Math.round(item.confidence * 100),
                                    })}
                                  </Badge>
                                </div>
                                {item.evidence && (
                                  <p className="text-[11px] text-text-muted">
                                    {t(K.documents.detail.evidence, { text: item.evidence })}
                                  </p>
                                )}
                              </div>
                              {isOwner ? (
                                <Input
                                  aria-label={t(K.documents.detail.dateAria, { type: item.type })}
                                  type="date"
                                  value={item.date}
                                  onChange={(event) =>
                                    setReviewImportantDates((items) =>
                                      items.map((entry, entryIndex) =>
                                        entryIndex === index
                                          ? { ...entry, date: event.target.value }
                                          : entry,
                                      ),
                                    )
                                  }
                                  className="font-mono text-xs tabular-nums"
                                />
                              ) : (
                                <p className="font-mono text-xs tabular-nums text-text-muted">
                                  {item.date
                                    ? safeFormatDate(
                                        item.date,
                                        formatDate,
                                        t(K.documents.detail.notSet),
                                      )
                                    : t(K.documents.detail.notSet)}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {isOwner && (
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          <Button size="sm" onClick={saveReviewedDates} disabled={savingDates}>
                            {savingDates
                              ? t(K.documents.detail.saving)
                              : t(K.documents.detail.saveReviewedDates)}
                          </Button>
                          {dateReviewMessage && (
                            <span className="text-xs text-text-muted">{dateReviewMessage}</span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {isOwner && (
                <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Link2 className="h-4 w-4 text-brand" />
                      <p className="text-[13.5px] font-semibold text-text-primary">
                        {t(K.documents.detail.linkedTitle)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setShowAccountLinker((prev) => !prev)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {t(K.documents.detail.linkAccount)}
                      </Button>
                      <Link
                        href={`/planning-sharing/reminders?action=new&documentId=${encodeURIComponent(document.id)}&category=DOCUMENT`}
                        className="btn btn-secondary inline-flex h-8 items-center gap-1 px-2.5 text-xs"
                      >
                        <BellRing className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                        {t(K.documents.detail.addReminder)}
                      </Link>
                    </div>
                  </div>

                  {showAccountLinker && (
                    <div className="flex flex-wrap items-center gap-2 border-b border-border-subtle bg-surface-muted/40 px-5 py-3">
                      <Select
                        value={selectedAccountId}
                        onChange={(e) => setSelectedAccountId(e.target.value)}
                        aria-label={t(K.documents.detail.selectAccountAria)}
                        className="max-w-xs text-xs"
                      >
                        <option value="">{t(K.documents.detail.chooseAccount)}</option>
                        {wealthAccountOptions
                          .filter((opt) => !linkedAccounts.some((l) => l.accountId === opt.id))
                          .map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.name}
                            </option>
                          ))}
                      </Select>
                      <Button
                        size="sm"
                        disabled={!selectedAccountId || linkingAccount}
                        onClick={async () => {
                          if (!selectedAccountId || linkingAccount) return;
                          setLinkingAccount(true);
                          try {
                            const res = await fetch(
                              `/api/wealth/accounts/${encodeURIComponent(selectedAccountId)}/documents`,
                              {
                                method: "POST",
                                headers: csrfHeaders({ "Content-Type": "application/json" }),
                                body: JSON.stringify({ documentId: document.id }),
                              },
                            );
                            const data = await res.json();
                            if (!res.ok)
                              throw new Error(data.error || t(K.documents.detail.linkFailed));
                            const matched = wealthAccountOptions.find(
                              (a) => a.id === selectedAccountId,
                            );
                            if (matched) {
                              setLinkedAccounts((prev) => [
                                {
                                  id: data.link?.id || `${selectedAccountId}-${document.id}`,
                                  accountId: matched.id,
                                  documentId: document.id,
                                  account: {
                                    id: matched.id,
                                    name: matched.name,
                                    type: matched.type,
                                    currency: "INR",
                                    currentBalance: 0,
                                  },
                                },
                                ...prev,
                              ]);
                            }
                            setSelectedAccountId("");
                            setShowAccountLinker(false);
                            toast(t(K.documents.detail.accountLinked), "success");
                          } catch (err) {
                            toast(
                              err instanceof Error ? err.message : t(K.documents.detail.linkFailed),
                              "error",
                            );
                          } finally {
                            setLinkingAccount(false);
                          }
                        }}
                      >
                        {linkingAccount
                          ? t(K.documents.detail.linking)
                          : t(K.documents.detail.saveLink)}
                      </Button>
                    </div>
                  )}

                  <div className="grid gap-4 p-5 sm:grid-cols-3">
                    <div>
                      <p className="mb-2 text-[11px] font-medium text-text-muted">
                        {t(K.documents.detail.wealthAccounts)}
                      </p>
                      {linkedAccounts.length === 0 ? (
                        <p className="text-xs text-text-muted">
                          {t(K.documents.detail.noAccountsLinked)}
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {linkedAccounts.map((link) => (
                            <div
                              key={link.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/30 px-2.5 py-1.5"
                            >
                              <Link
                                href={`/my-vault/wealth/accounts/${link.account.id}`}
                                className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-text-primary hover:text-brand hover:underline"
                              >
                                <Wallet className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span className="truncate">{link.account.name}</span>
                              </Link>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const res = await fetch(
                                      `/api/wealth/accounts/${encodeURIComponent(link.accountId)}/documents?documentId=${encodeURIComponent(document.id)}`,
                                      { method: "DELETE", headers: csrfHeaders() },
                                    );
                                    if (!res.ok)
                                      throw new Error(t(K.documents.detail.unlinkFailed));
                                    setLinkedAccounts((prev) =>
                                      prev.filter((item) => item.accountId !== link.accountId),
                                    );
                                    toast(t(K.documents.detail.unlinked), "success");
                                  } catch (err) {
                                    toast(
                                      err instanceof Error
                                        ? err.message
                                        : t(K.documents.detail.unlinkFailed),
                                      "error",
                                    );
                                  }
                                }}
                                aria-label={t(K.documents.detail.unlinkAria, {
                                  name: link.account.name,
                                })}
                                className="rounded p-1 text-text-muted transition-colors hover:bg-danger-subtle hover:text-danger"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="mb-2 text-[11px] font-medium text-text-muted">
                        {t(K.documents.detail.transactions)}
                      </p>
                      {!document.wealthTransactions || document.wealthTransactions.length === 0 ? (
                        <p className="text-xs text-text-muted">
                          {t(K.documents.detail.noTransactionsLinked)}
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {document.wealthTransactions.map((tx) => (
                            <Link
                              key={tx.id}
                              href={`/my-vault/wealth/accounts/${tx.accountId}`}
                              className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/30 px-2.5 py-1.5 text-xs transition-colors hover:bg-surface-muted"
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span className="truncate font-medium text-text-primary">
                                  {tx.description}
                                </span>
                              </span>
                              <span className="shrink-0 font-mono text-[10.5px] text-text-muted">
                                {tx.currency} {formatNumber(Math.abs(Number(tx.amount)))}
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="mb-2 text-[11px] font-medium text-text-muted">
                        {t(K.documents.detail.reminders)}
                      </p>
                      {!document.reminders || document.reminders.length === 0 ? (
                        <p className="text-xs text-text-muted">
                          {t(K.documents.detail.noRemindersLinked)}
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {document.reminders.map((rem) => (
                            <Link
                              key={rem.id}
                              href="/planning-sharing/reminders"
                              className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-muted/30 px-2.5 py-1.5 text-xs transition-colors hover:bg-surface-muted"
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                <BellRing className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                <span className="truncate font-medium text-text-primary">
                                  {rem.title}
                                </span>
                              </span>
                              <span className="shrink-0 font-mono text-[10.5px] text-text-muted">
                                {formatDate(rem.dueAt)}
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div
            className={`flex h-[82vh] min-h-[680px] w-full items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-surface-muted md:h-[86vh] ${
              activeTab === "preview" ? "" : "hidden"
            }`}
          >
            <ErrorBoundary
              fallback={
                <div className="flex min-h-[360px] flex-col items-center justify-center space-y-3 p-8 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-danger/20 bg-danger/10 text-danger">
                    <CloudOff className="h-8 w-8" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-text-primary">
                      {t(K.documents.detail.fileNotFoundTitle)}
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-text-muted">
                      {t(K.documents.detail.fileNotFoundDesc, { name: document.name })}
                    </p>
                  </div>
                  {document.thumbnailUrl && (
                    <div className="mt-2 max-w-xs rounded-xl border border-border-subtle bg-surface p-2 shadow-2xs">
                      <p className="mb-1 text-[10px] font-medium text-text-muted">
                        {t(K.documents.detail.cachedThumbnail)}
                      </p>
                      <Image
                        src={document.thumbnailUrl}
                        alt={document.name}
                        width={320}
                        height={192}
                        unoptimized
                        className="mx-auto max-h-48 w-auto rounded-lg border border-border-subtle object-contain"
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
                      <RefreshCw className="mr-1 h-3.5 w-3.5" />
                      {t(K.documents.detail.retryPreview)}
                    </Button>
                    {isOwner && (
                      <Button size="sm" onClick={() => setIsPropertiesOpen(true)}>
                        <Edit3 className="mr-1 h-3.5 w-3.5" />
                        {t(K.documents.detail.editProperties)}
                      </Button>
                    )}
                    {isOwner && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={handleDeleteDocument}
                        className="text-danger hover:bg-danger/10"
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        {t(K.documents.detail.deleteDocument)}
                      </Button>
                    )}
                  </div>
                </div>
              }
            >
              <DocumentViewer
                fileUrl={fileProxyUrl}
                mimeType={document.mimeType}
                fileName={document.name}
                thumbnailUrl={document.thumbnailUrl}
                onEdit={isOwner ? () => setIsPropertiesOpen(true) : undefined}
              />
            </ErrorBoundary>
          </div>

          {activeTab === "summary" && (
            <div className="space-y-4">
              {document.aiProcessing?.summaryMarkdown ? (
                <div className="prose prose-sm max-w-none rounded-xl border border-border-subtle bg-surface-muted/40 p-6 text-sm leading-relaxed text-text-primary">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {document.aiProcessing.summaryMarkdown}
                  </ReactMarkdown>
                </div>
              ) : (
                <div className="p-10 text-center text-xs italic text-text-muted">
                  {t(K.documents.detail.noSummary)}
                </div>
              )}
            </div>
          )}

          {activeTab === "interpretation" && (
            <div className="space-y-4">
              <Alert variant="warning" className="text-xs">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{t(K.documents.detail.interpretationDisclaimer)}</span>
              </Alert>

              {document.aiProcessing?.interpretationMarkdown ? (
                <div className="prose prose-sm max-w-none rounded-xl border border-border-subtle bg-surface-muted/40 p-6 text-sm leading-relaxed text-text-primary">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {document.aiProcessing.interpretationMarkdown}
                  </ReactMarkdown>
                </div>
              ) : (
                <div className="p-10 text-center text-xs italic text-text-muted">
                  {t(K.documents.detail.noInterpretation)}
                </div>
              )}
            </div>
          )}

          {activeTab === "text" && (
            <div className="space-y-4">
              <Alert variant="info" className="text-xs">
                <FileCode className="h-4 w-4 shrink-0" />
                <span>{t(K.documents.detail.ocrNotice)}</span>
              </Alert>
              {document.aiProcessing?.extractedText ? (
                <pre className="max-h-[540px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-border-subtle bg-surface-muted/50 p-5 font-mono text-xs leading-relaxed text-text-secondary">
                  {document.aiProcessing.extractedText}
                </pre>
              ) : (
                <div className="p-10 text-center text-xs italic text-text-muted">
                  {t(K.documents.detail.noExtractedText)}
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      <DocumentPropertiesModal
        isOpen={isPropertiesOpen}
        onClose={() => setIsPropertiesOpen(false)}
        document={document}
        folders={folders}
        isOwner={isOwner}
        onDocumentUpdated={refreshData}
      />

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        documentId={document.id}
        documentName={document.name}
        isOwner={isOwner}
      />

      <DocumentQA
        documentId={document.id}
        documentName={document.name}
        isOpen={isQaOpen}
        onClose={() => setIsQaOpen(false)}
      />

      <CameraScanModal
        isOpen={isAddPageOpen}
        onClose={() => setIsAddPageOpen(false)}
        targetDocumentId={document.id}
        targetDocumentName={document.name}
        onAppendComplete={() => {
          refreshData();
        }}
      />
    </div>
  );
}
