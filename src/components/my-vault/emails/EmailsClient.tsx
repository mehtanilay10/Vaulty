"use client";

import {
  ArrowLeft,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Inbox,
  Mail,
  Maximize2,
  Paperclip,
  RefreshCw,
  Search,
  Settings2,
  Star,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { PageHeader } from "@/components/shell/PageHeader";
import { Button } from "@/components/ui/Button";
import { CommandBar, CommandBarButton, CommandBarFilterGroup } from "@/components/ui/CommandBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { ResizableSplitPane } from "@/components/ui/ResizableSplitPane";
import { Skeleton } from "@/components/ui/Skeleton";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { cn } from "@/lib/utils";

export interface EmailSummary {
  id: string;
  emailMessageId: string;
  threadId: string | null;
  sourceProvider: string;
  fromAddress: string;
  fromName: string | null;
  toAddresses: string[];
  ccAddresses: string[];
  subject: string | null;
  snippet: string | null;
  receivedAt: string;
  isRead: boolean;
  isStarred: boolean;
  isArchived: boolean;
  hasAttachments: boolean;
  attachmentCount: number;
}

export interface EmailAttachmentMeta {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  contentId: string | null;
  isInline: boolean;
  storedInR2: boolean;
}

export interface EmailDetail extends Omit<EmailSummary, "attachmentCount"> {
  bccAddresses: string[];
  replyTo: string | null;
  textBody: string | null;
  htmlBody: string | null;
  labels: string[];
  attachments: EmailAttachmentMeta[];
}

export interface LinkedItems {
  transactions: Array<{
    id: string;
    description: string;
    amount: number;
    currency: string;
    type: string;
    status: string;
    date: string;
    accountId: string | null;
  }>;
  documents: Array<{
    id: string;
    documentTitle: string;
    documentType: string;
    status: string;
    importedDocumentId: string | null;
  }>;
  reminders: Array<{
    id: string;
    title: string;
    category: string;
    dueAt: string;
    status: string;
    importedReminderId: string | null;
  }>;
}

interface EmailsClientProps {
  initialEmails: EmailSummary[];
  initialTotal: number;
  initialUnreadCount: number;
  initialInboxCount: number;
  hasConnectedAccount: boolean;
}

type FolderFilter = "inbox" | "starred" | "archived" | "all";
type ProviderFilter = "ALL" | "GMAIL" | "OUTLOOK" | "FORWARDING";

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

function providerBadgeStyle(provider: string): string {
  switch (provider) {
    case "GMAIL":
      return "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";
    case "OUTLOOK":
      return "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20";
    case "FORWARDING":
      return "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
    default:
      return "bg-surface-muted text-text-secondary border-border";
  }
}

function providerLabel(provider: string): string {
  if (provider === "FORWARDING") return "Inbound";
  if (provider === "GMAIL") return "Gmail";
  if (provider === "OUTLOOK") return "Outlook";
  return provider;
}

function wrapEmailHtmlForIframe(html: string): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<base target="_blank" />
<style>
  body {
    margin: 0;
    padding: 16px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 14px;
    line-height: 1.55;
    color: #18181b;
    background: #ffffff;
    word-break: break-word;
    overflow-wrap: anywhere;
  }
  img { max-width: 100%; height: auto; }
  table { max-width: 100%; }
  pre, code { white-space: pre-wrap; max-width: 100%; overflow-x: auto; }
</style>
</head>
<body>${html}</body>
</html>`;
}

export function EmailsClient({
  initialEmails,
  initialTotal,
  hasConnectedAccount,
}: EmailsClientProps) {
  const { t } = useTranslation();
  const [emails, setEmails] = useState<EmailSummary[]>(initialEmails);
  const [total, setTotal] = useState(initialTotal);

  const [folder, setFolder] = useState<FolderFilter>("all");
  const [provider, setProvider] = useState<ProviderFilter>("ALL");
  const [hasAttachmentsOnly, setHasAttachmentsOnly] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(Math.max(1, Math.ceil(initialTotal / 25)));
  const [loadingList, setLoadingList] = useState(false);
  const didMountRef = useRef(false);

  const [selectedId, setSelectedId] = useState<string | null>(initialEmails[0]?.id ?? null);
  const [selectedEmail, setSelectedEmail] = useState<EmailDetail | null>(null);
  const [linkedItems, setLinkedItems] = useState<LinkedItems | null>(null);
  const [bodyMode, setBodyMode] = useState<"html" | "text">("html");
  const isDetailLoading = Boolean(selectedId && selectedEmail?.id !== selectedId);
  const [isFullScreenPreview, setIsFullScreenPreview] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchList = useCallback(
    async (opts?: { targetPage?: number; silent?: boolean }) => {
      const targetPage = opts?.targetPage ?? page;
      if (!opts?.silent) setLoadingList(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          folder,
          provider,
          page: String(targetPage),
          limit: "25",
        });
        if (query) params.set("q", query);
        if (hasAttachmentsOnly) params.set("hasAttachments", "true");

        const res = await fetch(`/api/emails?${params.toString()}`, { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load emails.");
        setEmails(data.emails);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load emails.");
      } finally {
        setLoadingList(false);
      }
    },
    [folder, provider, page, query, hasAttachmentsOnly],
  );

  const clearSelection = useCallback(() => {
    setSelectedId(null);
    setSelectedEmail(null);
    setLinkedItems(null);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setQuery(searchInput.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (didMountRef.current) setLoadingList(true);
    didMountRef.current = true;
    let cancelled = false;
    const params = new URLSearchParams({
      folder,
      provider,
      page: String(page),
      limit: "25",
    });
    if (query) params.set("q", query);
    if (hasAttachmentsOnly) params.set("hasAttachments", "true");

    fetch(`/api/emails?${params.toString()}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load emails.");
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setEmails(data.emails);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load emails.");
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [folder, provider, page, query, hasAttachmentsOnly]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;

    fetch(`/api/emails/${selectedId}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load email.");
        return data;
      })
      .then(async (data) => {
        if (cancelled) return;
        setSelectedEmail(data.email);
        setLinkedItems(data.linkedItems);
        setBodyMode(data.email.htmlBody ? "html" : "text");

        if (!data.email.isRead) {
          await fetch(`/api/emails/${selectedId}`, {
            method: "PATCH",
            headers: csrfHeaders({ "Content-Type": "application/json" }),
            body: JSON.stringify({ isRead: true }),
          });
          if (cancelled) return;
          setSelectedEmail((prev) =>
            prev && prev.id === selectedId ? { ...prev, isRead: true } : prev,
          );
          setEmails((prev) => prev.map((e) => (e.id === selectedId ? { ...e, isRead: true } : e)));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load email.");
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const updateFlags = async (id: string, patch: { isStarred?: boolean }) => {
    setActionBusy(true);
    try {
      const res = await fetch(`/api/emails/${id}`, {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update email.");
      setEmails((prev) => prev.map((e) => (e.id === id ? { ...e, ...data.email } : e)));
      setSelectedEmail((prev) => (prev && prev.id === id ? { ...prev, ...data.email } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update email.");
    } finally {
      setActionBusy(false);
    }
  };

  const iframeDoc = useMemo(() => {
    if (!selectedEmail?.htmlBody) return "";
    return wrapEmailHtmlForIframe(selectedEmail.htmlBody);
  }, [selectedEmail]);

  const hasLinkedItems =
    Boolean(linkedItems) &&
    (linkedItems!.transactions.length > 0 ||
      linkedItems!.documents.length > 0 ||
      linkedItems!.reminders.length > 0);

  return (
    <div className="flex h-[calc(100dvh-11rem)] md:h-[calc(100dvh-7rem)] flex-col">
      {/* Header & CommandBar */}
      <div className="shrink-0 mb-3 space-y-2">
        <PageHeader title="Emails" icon={<Inbox className="h-5 w-5" />} />

        <CommandBar
          mobileVisibleCount={2}
          farItems={
            <div className="flex items-center gap-2">
              <div className="relative w-32 sm:w-48">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => {
                    clearSelection();
                    setSearchInput(e.target.value);
                  }}
                  placeholder="Search emails..."
                  className="h-7 w-full rounded-md border border-border-subtle bg-surface-muted/70 pl-8 pr-2.5 text-xs text-text-primary placeholder:text-text-muted focus:border-brand focus:outline-none"
                />
              </div>
              <CommandBarFilterGroup>
                <CommandBarButton
                  variant="filter"
                  icon={
                    <Star
                      className={cn(
                        "h-3.5 w-3.5",
                        folder === "starred" && "fill-amber-400 text-amber-400",
                      )}
                    />
                  }
                  active={folder === "starred"}
                  onClick={() => {
                    clearSelection();
                    setFolder((f) => (f === "starred" ? "all" : "starred"));
                    setPage(1);
                  }}
                >
                  Starred
                </CommandBarButton>
                <CommandBarButton
                  variant="filter"
                  icon={<Paperclip className="h-3.5 w-3.5" />}
                  active={hasAttachmentsOnly}
                  onClick={() => {
                    clearSelection();
                    setHasAttachmentsOnly((v) => !v);
                    setPage(1);
                  }}
                >
                  Attachments
                </CommandBarButton>
              </CommandBarFilterGroup>
              <div className="hidden lg:flex items-center gap-1 rounded-full border border-border-subtle/80 bg-surface-muted/35 p-0.5">
                {(["ALL", "GMAIL", "OUTLOOK", "FORWARDING"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={provider === p}
                    onClick={() => {
                      clearSelection();
                      setProvider(p);
                      setPage(1);
                    }}
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                      provider === p
                        ? "border border-brand/35 bg-brand-subtle font-semibold text-brand"
                        : "border border-transparent text-text-muted hover:text-text-primary",
                    )}
                  >
                    {p === "ALL" ? "All" : providerLabel(p)}
                  </button>
                ))}
              </div>
            </div>
          }
        >
          <CommandBarButton
            icon={<RefreshCw className={cn("h-3.5 w-3.5", loadingList && "animate-spin")} />}
            onClick={() => fetchList()}
            disabled={loadingList}
          >
            Refresh
          </CommandBarButton>
          <CommandBarButton
            item={{
              key: "email-sync",
              label: "Email Sync",
              href: "/connections/email-sync",
              icon: <Settings2 className="h-3.5 w-3.5" />,
            }}
          />
        </CommandBar>
      </div>

      {error && (
        <div className="mb-3 shrink-0 rounded-lg border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}

      {/* Main Split Pane */}
      <ResizableSplitPane
        storageKey="vaulty-emails-split"
        defaultWidthLg={25}
        defaultWidthMd={35}
        minPanePercent={20}
        leftVisible
        mobileActivePane={selectedId ? "right" : "left"}
        ariaLabel="Resize email list and reading pane"
        className="min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-surface shadow-xs"
        leftClassName="h-full border-b border-border md:border-b-0 md:border-r"
        rightClassName="h-full"
        left={
          <>
            <div className="flex items-center justify-between border-b border-border/70 px-3.5 py-2 text-xs text-text-muted">
              <span>
                {total} {total === 1 ? "message" : "messages"}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1 || loadingList}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded p-1 hover:bg-surface-muted disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="px-1">
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || loadingList}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded p-1 hover:bg-surface-muted disabled:opacity-40"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 divide-y divide-border/60 overflow-y-auto">
              {loadingList ? (
                <div className="divide-y divide-border-subtle" aria-label={t(K.emails.loading)}>
                  {Array.from({ length: 8 }).map((_, index) => (
                    <div key={index} className="space-y-2 px-3.5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <Skeleton className="h-3.5 w-32 rounded" />
                        <Skeleton className="h-3 w-12 rounded" />
                      </div>
                      <Skeleton className="h-3.5 w-3/4 rounded" />
                      <Skeleton className="h-3 w-full rounded" />
                    </div>
                  ))}
                </div>
              ) : emails.length === 0 ? (
                <EmptyState
                  icon={<Mail className="h-5 w-5" strokeWidth={1.5} />}
                  title={t(K.emails.emptyTitle)}
                  description={
                    hasConnectedAccount ? t(K.emails.emptyConnected) : t(K.emails.emptyDisconnected)
                  }
                  action={
                    <Link href="/connections/email-sync">
                      <Button variant="primary" size="sm">
                        {t(K.emails.openEmailSync)}
                      </Button>
                    </Link>
                  }
                />
              ) : (
                emails.map((email) => {
                  const isSelected = selectedId === email.id;
                  const senderDisplay = email.fromName || email.fromAddress;
                  return (
                    <div
                      key={email.id}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(email.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedId(email.id);
                        }
                      }}
                      className={cn(
                        "cursor-pointer px-3.5 py-3 transition hover:bg-surface-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-ring",
                        isSelected && "bg-brand-subtle/60",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-xs font-medium text-text-primary">
                            {senderDisplay}
                          </span>
                          <span
                            className={cn(
                              "shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium",
                              providerBadgeStyle(email.sourceProvider),
                            )}
                          >
                            {providerLabel(email.sourceProvider)}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {email.hasAttachments && (
                            <Paperclip className="h-3 w-3 text-text-muted" />
                          )}
                          <span className="text-[11px] text-text-muted">
                            {formatShortDate(email.receivedAt)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateFlags(email.id, { isStarred: !email.isStarred });
                            }}
                            className="rounded p-0.5 text-text-muted hover:text-amber-500"
                            aria-label={email.isStarred ? "Unstar" : "Star"}
                          >
                            <Star
                              className={cn(
                                "h-3.5 w-3.5",
                                email.isStarred && "fill-amber-400 text-amber-400",
                              )}
                            />
                          </button>
                        </div>
                      </div>
                      <p className="mt-1 truncate text-xs font-medium text-text-primary">
                        {email.subject || "(No subject)"}
                      </p>
                      {email.snippet && (
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-text-muted">
                          {email.snippet}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        }
        right={
          isDetailLoading ? (
            <div
              className="flex flex-1 flex-col overflow-hidden"
              aria-label="Loading email preview"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                <Skeleton className="h-5 w-16 rounded" />
                <div className="flex items-center gap-1.5">
                  <Skeleton className="h-7 w-7 rounded-lg" />
                  <Skeleton className="h-7 w-7 rounded-lg" />
                </div>
              </div>
              <div className="space-y-3 border-b border-border px-5 py-4">
                <Skeleton className="h-6 w-2/3 rounded" />
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-64 rounded" />
                  <Skeleton className="h-3.5 w-48 rounded" />
                </div>
              </div>
              <div className="flex-1 space-y-3 p-5">
                <Skeleton className="h-4 w-full rounded" />
                <Skeleton className="h-4 w-11/12 rounded" />
                <Skeleton className="h-4 w-4/5 rounded" />
                <Skeleton className="mt-4 h-48 w-full rounded-lg" />
              </div>
            </div>
          ) : !selectedEmail ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <Inbox className="mb-3 h-10 w-10 text-text-muted" />
              <p className="text-sm font-medium text-text-primary">Select an email to read</p>
              <p className="mt-1 text-xs text-text-secondary">
                View full headers (From, To, Cc, Bcc), rich body, attachments, and extracted items.
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col overflow-y-auto">
              {/* Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs text-text-primary md:hidden"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </button>
                  <span
                    className={cn(
                      "rounded border px-2 py-0.5 text-[11px] font-medium",
                      providerBadgeStyle(selectedEmail.sourceProvider),
                    )}
                  >
                    {providerLabel(selectedEmail.sourceProvider)}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsFullScreenPreview(true)}
                    className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-muted hover:text-text-primary"
                    title="Full screen preview"
                    aria-label="Full screen preview"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      updateFlags(selectedEmail.id, { isStarred: !selectedEmail.isStarred })
                    }
                    className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-muted hover:text-amber-500"
                    title={selectedEmail.isStarred ? "Unstar" : "Star"}
                  >
                    <Star
                      className={cn(
                        "h-4 w-4",
                        selectedEmail.isStarred && "fill-amber-400 text-amber-400",
                      )}
                    />
                  </button>
                </div>
              </div>

              {/* Subject & Headers */}
              <div className="space-y-3 border-b border-border px-5 py-4">
                <h2 className="text-lg font-semibold text-text-primary">
                  {selectedEmail.subject || "(No subject)"}
                </h2>
                <dl className="grid grid-cols-[72px_1fr] gap-x-3 gap-y-1 text-xs">
                  <dt className="font-medium text-text-muted">From</dt>
                  <dd className="text-text-primary">
                    {selectedEmail.fromName ? (
                      <>
                        <span className="font-medium">{selectedEmail.fromName}</span>{" "}
                        <span className="text-text-secondary">
                          &lt;{selectedEmail.fromAddress}&gt;
                        </span>
                      </>
                    ) : (
                      selectedEmail.fromAddress
                    )}
                  </dd>

                  {selectedEmail.toAddresses.length > 0 && (
                    <>
                      <dt className="font-medium text-text-muted">To</dt>
                      <dd className="break-words text-text-secondary">
                        {selectedEmail.toAddresses.join(", ")}
                      </dd>
                    </>
                  )}

                  {selectedEmail.ccAddresses.length > 0 && (
                    <>
                      <dt className="font-medium text-text-muted">Cc</dt>
                      <dd className="break-words text-text-secondary">
                        {selectedEmail.ccAddresses.join(", ")}
                      </dd>
                    </>
                  )}

                  {selectedEmail.bccAddresses.length > 0 && (
                    <>
                      <dt className="font-medium text-text-muted">Bcc</dt>
                      <dd className="break-words text-text-secondary">
                        {selectedEmail.bccAddresses.join(", ")}
                      </dd>
                    </>
                  )}

                  {selectedEmail.replyTo && (
                    <>
                      <dt className="font-medium text-text-muted">Reply-To</dt>
                      <dd className="text-text-secondary">{selectedEmail.replyTo}</dd>
                    </>
                  )}

                  <dt className="font-medium text-text-muted">Date</dt>
                  <dd className="text-text-secondary">
                    {new Date(selectedEmail.receivedAt).toLocaleString()}
                  </dd>
                </dl>
              </div>

              {/* Linked Extracted Items */}
              {hasLinkedItems && linkedItems && (
                <div className="space-y-2 border-b border-border bg-surface-muted/40 px-5 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                    Extracted to Vaulty
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {linkedItems.transactions.map((tx) => (
                      <Link
                        key={tx.id}
                        href="/my-vault/wealth"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        <span>
                          {tx.type} {tx.amount} {tx.currency} — {tx.description} ({tx.status})
                        </span>
                      </Link>
                    ))}
                    {linkedItems.documents.map((doc) => (
                      <Link
                        key={doc.id}
                        href={
                          doc.importedDocumentId
                            ? `/my-vault/documents/${doc.importedDocumentId}`
                            : "/connections/email-sync"
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-brand/25 bg-brand-subtle px-2.5 py-1 text-xs text-brand"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>
                          {doc.documentTitle} ({doc.status})
                        </span>
                      </Link>
                    ))}
                    {linkedItems.reminders.map((rem) => (
                      <Link
                        key={rem.id}
                        href="/planning-sharing/reminders"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-700 dark:text-amber-300"
                      >
                        <BellRing className="h-3.5 w-3.5" />
                        <span>
                          {rem.title} ({rem.status})
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Attachments */}
              {selectedEmail.attachments.length > 0 && (
                <div className="space-y-2 border-b border-border px-5 py-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-text-secondary">
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>
                      {selectedEmail.attachments.length}{" "}
                      {selectedEmail.attachments.length === 1 ? "Attachment" : "Attachments"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedEmail.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center gap-2 rounded-lg border border-border bg-surface-muted/50 px-3 py-1.5 text-xs"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 text-brand" />
                        <div className="min-w-0">
                          <div className="max-w-[180px] truncate font-medium text-text-primary">
                            {att.filename}
                          </div>
                          <div className="text-[10px] text-text-muted">
                            {formatBytes(att.sizeBytes)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 pl-1">
                          <a
                            href={`/api/emails/${selectedEmail.id}/attachments/${att.id}?inline=true`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded p-1 text-text-secondary hover:bg-surface hover:text-text-primary"
                            title="Preview"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <a
                            href={`/api/emails/${selectedEmail.id}/attachments/${att.id}`}
                            className="rounded p-1 text-text-secondary hover:bg-surface hover:text-text-primary"
                            title="Download"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Body Mode Toggle & Viewer */}
              <div className="flex min-h-0 flex-1 flex-col">
                {selectedEmail.htmlBody && selectedEmail.textBody && (
                  <div className="flex shrink-0 items-center justify-end gap-1 border-b border-border/60 px-5 py-1.5">
                    <button
                      type="button"
                      onClick={() => setBodyMode("html")}
                      className={cn(
                        "rounded px-2 py-0.5 text-[11px] font-medium",
                        bodyMode === "html"
                          ? "bg-brand-subtle text-brand"
                          : "text-text-muted hover:text-text-primary",
                      )}
                    >
                      Rich HTML
                    </button>
                    <button
                      type="button"
                      onClick={() => setBodyMode("text")}
                      className={cn(
                        "rounded px-2 py-0.5 text-[11px] font-medium",
                        bodyMode === "text"
                          ? "bg-brand-subtle text-brand"
                          : "text-text-muted hover:text-text-primary",
                      )}
                    >
                      Plain Text
                    </button>
                  </div>
                )}

                {bodyMode === "html" && selectedEmail.htmlBody ? (
                  <div className="flex min-h-[380px] flex-1 flex-col">
                    <iframe
                      title={selectedEmail.subject || "Email body"}
                      sandbox="allow-popups allow-popups-to-escape-sandbox"
                      srcDoc={iframeDoc}
                      className="h-full w-full flex-1 border-0 bg-white"
                    />
                  </div>
                ) : (
                  <div className="flex-1 p-5">
                    <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-text-primary">
                      {selectedEmail.textBody || selectedEmail.snippet || "(Empty message body)"}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )
        }
      />

      {selectedEmail && (
        <Modal
          open={isFullScreenPreview}
          onClose={() => setIsFullScreenPreview(false)}
          title={selectedEmail.subject || "(No subject)"}
          description={
            selectedEmail.fromName
              ? `${selectedEmail.fromName} <${selectedEmail.fromAddress}>`
              : selectedEmail.fromAddress
          }
          maxWidth="full"
        >
          {bodyMode === "html" && selectedEmail.htmlBody ? (
            <iframe
              title={selectedEmail.subject || "Email body full screen"}
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              srcDoc={iframeDoc}
              className="h-full w-full flex-1 border-0 bg-white"
            />
          ) : (
            <div className="flex-1 overflow-y-auto p-6">
              <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-text-primary">
                {selectedEmail.textBody || selectedEmail.snippet || "(Empty message body)"}
              </pre>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
