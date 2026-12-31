"use client";

import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  Paperclip,
  RefreshCw,
  Search,
  Settings2,
  Star,
  Trash2,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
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
  initialUnreadCount,
  initialInboxCount,
  hasConnectedAccount,
}: EmailsClientProps) {
  const { confirmAction } = useFeedback();

  const [emails, setEmails] = useState<EmailSummary[]>(initialEmails);
  const [total, setTotal] = useState(initialTotal);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [inboxCount, setInboxCount] = useState(initialInboxCount);

  const [folder, setFolder] = useState<FolderFilter>("inbox");
  const [provider, setProvider] = useState<ProviderFilter>("ALL");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [hasAttachmentsOnly, setHasAttachmentsOnly] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(Math.max(1, Math.ceil(initialTotal / 25)));
  const [loadingList, setLoadingList] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(initialEmails[0]?.id ?? null);
  const [selectedEmail, setSelectedEmail] = useState<EmailDetail | null>(null);
  const [linkedItems, setLinkedItems] = useState<LinkedItems | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [bodyMode, setBodyMode] = useState<"html" | "text">("html");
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
        if (unreadOnly) params.set("unread", "true");
        if (hasAttachmentsOnly) params.set("hasAttachments", "true");

        const res = await fetch(`/api/emails?${params.toString()}`, { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load emails.");
        setEmails(data.emails);
        setTotal(data.pagination.total);
        setTotalPages(data.pagination.totalPages);
        setUnreadCount(data.counts.unread);
        setInboxCount(data.counts.inbox);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load emails.");
      } finally {
        setLoadingList(false);
      }
    },
    [folder, provider, page, query, unreadOnly, hasAttachmentsOnly],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setQuery(searchInput.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      folder,
      provider,
      page: String(page),
      limit: "25",
    });
    if (query) params.set("q", query);
    if (unreadOnly) params.set("unread", "true");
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
        setUnreadCount(data.counts.unread);
        setInboxCount(data.counts.inbox);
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
  }, [folder, provider, page, query, unreadOnly, hasAttachmentsOnly]);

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
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load email.");
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const updateFlags = async (
    id: string,
    patch: { isRead?: boolean; isStarred?: boolean; isArchived?: boolean },
  ) => {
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
      if (patch.isArchived !== undefined || patch.isRead !== undefined) {
        fetchList({ silent: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update email.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await confirmAction({
      title: "Delete email?",
      description:
        "This removes the email and its stored attachments from Vaulty. Your original Gmail or Outlook mailbox is not modified.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!ok) return;

    setActionBusy(true);
    try {
      const res = await fetch(`/api/emails/${id}`, {
        method: "DELETE",
        headers: csrfHeaders(),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to delete email.");
      }
      setEmails((prev) => prev.filter((e) => e.id !== id));
      if (selectedId === id) {
        setSelectedId(null);
      }
      fetchList({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete email.");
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
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-text-primary">Emails</h1>
          <p className="text-sm text-text-secondary">
            Unified inbox for synced Gmail, Outlook, and inbound forwarded messages.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchList()}
            disabled={loadingList}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium text-text-primary transition hover:bg-surface-muted disabled:opacity-50"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loadingList && "animate-spin")} />
            Refresh
          </button>
          <Link
            href="/connections/email-sync"
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-xs font-medium text-white transition hover:opacity-90"
          >
            <Settings2 className="h-3.5 w-3.5" />
            Email Sync
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Folder Tabs */}
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: "inbox", label: "Inbox", count: inboxCount, icon: Inbox },
                { id: "starred", label: "Starred", icon: Star },
                { id: "archived", label: "Archived", icon: Archive },
                { id: "all", label: "All Mail", icon: Mail },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = folder === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFolder(tab.id);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                    active
                      ? "bg-brand text-white"
                      : "text-text-secondary hover:bg-surface-muted hover:text-text-primary",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                  {tab.id === "inbox" && unreadCount > 0 && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                        active ? "bg-white/20 text-white" : "bg-brand-subtle text-brand",
                      )}
                    >
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search sender, subject, body..."
              className="w-full rounded-lg border border-border bg-surface-muted py-1.5 pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        {/* Provider & Quick Filters */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2.5">
          <span className="text-[11px] font-medium text-text-muted">Source:</span>
          {(["ALL", "GMAIL", "OUTLOOK", "FORWARDING"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setProvider(p);
                setPage(1);
              }}
              className={cn(
                "rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
                provider === p
                  ? "border-brand bg-brand-subtle text-brand"
                  : "border-border bg-surface text-text-secondary hover:text-text-primary",
              )}
            >
              {p === "ALL" ? "All" : providerLabel(p)}
            </button>
          ))}
          <div className="mx-1 h-4 w-px bg-border" />
          <button
            type="button"
            onClick={() => {
              setUnreadOnly((v) => !v);
              setPage(1);
            }}
            className={cn(
              "rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
              unreadOnly
                ? "border-brand bg-brand-subtle text-brand"
                : "border-border bg-surface text-text-secondary hover:text-text-primary",
            )}
          >
            Unread only
          </button>
          <button
            type="button"
            onClick={() => {
              setHasAttachmentsOnly((v) => !v);
              setPage(1);
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
              hasAttachmentsOnly
                ? "border-brand bg-brand-subtle text-brand"
                : "border-border bg-surface text-text-secondary hover:text-text-primary",
            )}
          >
            <Paperclip className="h-3 w-3" />
            With attachments
          </button>
        </div>
      </div>

      {/* Main Split Pane */}
      <div className="grid min-h-[580px] grid-cols-1 overflow-hidden rounded-xl border border-border bg-surface shadow-xs lg:grid-cols-12">
        {/* Email List */}
        <div
          className={cn(
            "flex flex-col border-b border-border lg:col-span-5 lg:border-b-0 lg:border-r",
            selectedId ? "hidden lg:flex" : "flex",
          )}
        >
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
            {loadingList && emails.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-text-muted">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading emails...
              </div>
            ) : emails.length === 0 ? (
              <div className="flex h-72 flex-col items-center justify-center px-6 text-center">
                <Mail className="mb-3 h-8 w-8 text-text-muted" />
                <p className="text-sm font-medium text-text-primary">No emails found</p>
                <p className="mt-1 text-xs text-text-secondary">
                  {hasConnectedAccount
                    ? "Run a sync in Email Sync or forward an email to your Vaulty inbound address."
                    : "Connect Gmail, Outlook, or set up inbound forwarding in Email Sync."}
                </p>
                <Link
                  href="/connections/email-sync"
                  className="mt-3 rounded-lg bg-brand px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
                >
                  Open Email Sync
                </Link>
              </div>
            ) : (
              emails.map((email) => {
                const isSelected = selectedId === email.id;
                const senderDisplay = email.fromName || email.fromAddress;
                return (
                  <div
                    key={email.id}
                    onClick={() => setSelectedId(email.id)}
                    className={cn(
                      "cursor-pointer px-3.5 py-3 transition hover:bg-surface-muted/70",
                      isSelected && "bg-brand-subtle/60",
                      !email.isRead && "bg-surface-muted/30",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {!email.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-brand" title="Unread" />
                        )}
                        <span
                          className={cn(
                            "truncate text-xs",
                            !email.isRead
                              ? "font-semibold text-text-primary"
                              : "font-medium text-text-secondary",
                          )}
                        >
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
                        {email.hasAttachments && <Paperclip className="h-3 w-3 text-text-muted" />}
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
                    <p
                      className={cn(
                        "mt-1 truncate text-xs",
                        !email.isRead ? "font-semibold text-text-primary" : "text-text-primary",
                      )}
                    >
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
        </div>

        {/* Reading Pane */}
        <div className={cn("flex flex-col lg:col-span-7", selectedId ? "flex" : "hidden lg:flex")}>
          {loadingDetail ? (
            <div className="flex flex-1 items-center justify-center text-sm text-text-muted">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading message...
            </div>
          ) : !selectedEmail ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <Inbox className="mb-3 h-10 w-10 text-text-muted" />
              <p className="text-sm font-medium text-text-primary">Select an email to read</p>
              <p className="mt-1 text-xs text-text-secondary">
                View full headers (From, To, Cc, Bcc), rich body, R2 attachments, and extracted
                items.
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
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs text-text-primary lg:hidden"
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
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => updateFlags(selectedEmail.id, { isRead: !selectedEmail.isRead })}
                    className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-muted hover:text-text-primary"
                    title={selectedEmail.isRead ? "Mark as unread" : "Mark as read"}
                  >
                    {selectedEmail.isRead ? (
                      <Mail className="h-4 w-4" />
                    ) : (
                      <MailOpen className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      updateFlags(selectedEmail.id, { isArchived: !selectedEmail.isArchived })
                    }
                    className="rounded-lg p-1.5 text-text-secondary hover:bg-surface-muted hover:text-text-primary"
                    title={selectedEmail.isArchived ? "Move to Inbox" : "Archive"}
                  >
                    {selectedEmail.isArchived ? (
                      <ArchiveRestore className="h-4 w-4" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleDelete(selectedEmail.id)}
                    className="rounded-lg p-1.5 text-text-secondary hover:bg-danger/10 hover:text-danger"
                    title="Delete from Vaulty"
                  >
                    <Trash2 className="h-4 w-4" />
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
              <div className="flex flex-1 flex-col">
                {selectedEmail.htmlBody && selectedEmail.textBody && (
                  <div className="flex items-center justify-end gap-1 border-b border-border/60 px-5 py-1.5">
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

                <div className="flex-1 p-5">
                  {bodyMode === "html" && selectedEmail.htmlBody ? (
                    <iframe
                      title={selectedEmail.subject || "Email body"}
                      sandbox="allow-popups allow-popups-to-escape-sandbox"
                      srcDoc={iframeDoc}
                      className="min-h-[380px] w-full rounded-lg border border-border bg-white"
                    />
                  ) : (
                    <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-text-primary">
                      {selectedEmail.textBody || selectedEmail.snippet || "(Empty message body)"}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
