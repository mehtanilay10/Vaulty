"use client";

import { AlertTriangle, Bell, CheckCircle } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Record<string, React.ElementType> = {
  DOCUMENT_EXPIRY: AlertTriangle,
  REMINDER_DUE: AlertTriangle,
  WEALTH_PAYMENT_DUE: AlertTriangle,
  WEALTH_EXPIRY: AlertTriangle,
  AI_PROCESSING_FAILED: AlertTriangle,
  GOOGLE_DRIVE_DISCONNECTED: AlertTriangle,
  SYNC_CONFLICT: AlertTriangle,
  FOLDER_SHARED: CheckCircle,
  PUBLIC_SHARE_ACCESSED: CheckCircle,
  PUBLIC_SHARE_EXPIRED: AlertTriangle,
  VAULT_SHARED: CheckCircle,
  CREDENTIAL_ACCESS: AlertTriangle,
  WEALTH_TRANSACTION_AUTO_IMPORTED: CheckCircle,
  WEALTH_TRANSACTION_PENDING_REVIEW: Bell,
  WEALTH_ACCOUNT_MERGED: CheckCircle,
};

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  actionUrl?: string | null;
  read: boolean;
  createdAt: string;
}

function getSafeNotificationUrl(value?: string | null): string | null {
  if (!value) return null;
  try {
    if (value.startsWith("/")) {
      const parsed = new URL(value, "https://vaulty.invalid");
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const lastFetchedAtRef = useRef<number>(0);
  const { t, formatDate } = useTranslation();

  const unreadCount = notifications.filter((n) => !n.read).length;

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (res.ok) {
        lastFetchedAtRef.current = Date.now();
        const data = await res.json();
        setNotifications(data.notifications || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
      setHasLoaded(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const res = await fetch("/api/notifications");
        if (res.ok && active) {
          lastFetchedAtRef.current = Date.now();
          const data = await res.json();
          setNotifications(data.notifications || []);
        }
      } catch {
        // ignore
      } finally {
        if (active) {
          setLoading(false);
          setHasLoaded(true);
        }
      }
    };
    void loadInitial();
    const refreshId = window.setInterval(fetchNotifications, 60_000);
    const refreshOnFocus = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastFetchedAtRef.current >= 30_000
      ) {
        void fetchNotifications();
      }
    };
    window.addEventListener("focus", refreshOnFocus);
    return () => {
      active = false;
      window.clearInterval(refreshId);
      window.removeEventListener("focus", refreshOnFocus);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [open]);

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: csrfHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ markAllRead: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) fetchNotifications();
        }}
        className="relative flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-muted hover:text-text-primary"
        aria-label={t(K.shell.notifications.ariaLabel)}
        aria-expanded={open}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 font-mono text-[9px] font-bold text-white ring-2 ring-surface">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="animate-fade-up absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-surface-elevated shadow-fluent-16">
          <div className="flex items-center justify-between border-b border-border-subtle bg-surface-muted/60 px-3.5 py-2.5">
            <span className="text-[12px] font-semibold text-text-primary">
              {t(K.shell.notifications.title)}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-[11px] font-semibold text-brand hover:underline"
              >
                {t(K.shell.notifications.markAllRead)}
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {(loading || !hasLoaded) && notifications.length === 0 && (
              <div className="divide-y divide-border-subtle p-2 space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-start gap-3 p-2 animate-pulse">
                    <div className="h-8 w-8 rounded-lg bg-border-subtle shrink-0" />
                    <div className="flex-1 space-y-2 py-0.5">
                      <div className="h-3 w-3/4 rounded bg-border-subtle" />
                      <div className="h-2.5 w-1/2 rounded bg-border-subtle/70" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {hasLoaded && !loading && notifications.length === 0 && (
              <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
                <Bell className="h-8 w-8 text-text-muted/40 mb-2" />
                <p className="text-xs font-medium text-text-muted">
                  {t(K.shell.notifications.empty)}
                </p>
                <p className="text-[11px] text-text-muted/70 mt-0.5">
                  {t(K.shell.notifications.emptyHint)}
                </p>
              </div>
            )}
            {!loading &&
              notifications.map((n) => {
                const Icon = (TYPE_ICONS[n.type] ?? Bell) as React.ElementType;
                const actionUrl = getSafeNotificationUrl(n.actionUrl);
                const className = cn(
                  "flex items-start gap-2.5 border-b border-border-subtle px-3.5 py-2.5 last:border-0 transition-colors",
                  !n.read ? "bg-brand-subtle/35" : "bg-transparent",
                  actionUrl ? "cursor-pointer hover:bg-surface-muted" : "",
                );

                const itemContent = (
                  <>
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface text-text-secondary">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-semibold text-text-primary">{n.title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-text-muted">
                        {n.message}
                      </p>
                      {actionUrl && (
                        <span className="mt-1 block truncate text-[11px] font-semibold text-brand">
                          {t(K.shell.notifications.viewDetails)}
                        </span>
                      )}
                    </div>
                    <span
                      suppressHydrationWarning
                      className="shrink-0 font-mono text-[10px] text-text-muted"
                    >
                      {formatDate(n.createdAt)}
                    </span>
                  </>
                );

                return actionUrl ? (
                  <Link
                    key={n.id}
                    href={actionUrl}
                    onClick={() => setOpen(false)}
                    className={className}
                  >
                    {itemContent}
                  </Link>
                ) : (
                  <div key={n.id} className={className}>
                    {itemContent}
                  </div>
                );
              })}
          </div>
          <div className="border-t border-border-subtle bg-surface-muted/30 px-3 py-2 text-center">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="text-[11px] font-semibold text-brand hover:underline"
            >
              {t(K.shell.notifications.viewAll)}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
