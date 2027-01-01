"use client";

import {
  ArrowLeftRight,
  ArrowRight,
  BellRing,
  Bot,
  FileText,
  Folder,
  LayoutDashboard,
  Loader2,
  Lock,
  Mail,
  Plug,
  Search,
  Settings,
  Sparkles,
  StickyNote,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

interface SearchItem {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  type:
    "document" | "folder" | "wealth" | "transaction" | "credential" | "reminder" | "note" | "nav";
  meta?: string;
}

interface SearchResults {
  documents: SearchItem[];
  folders: SearchItem[];
  wealth: SearchItem[];
  transactions: SearchItem[];
  credentials: SearchItem[];
  reminders: SearchItem[];
  notes: SearchItem[];
  suggestions?: SearchItem[];
}

interface QuickNavEntry {
  id: string;
  titleKey: TranslationKey;
  subtitleKey: TranslationKey;
  url: string;
  type: SearchItem["type"];
  meta?: string;
  metaKey?: TranslationKey;
}

const QUICK_NAV: QuickNavEntry[] = [
  {
    id: "nav-dash",
    titleKey: K.shell.commandPalette.items.dashboard.title,
    subtitleKey: K.shell.commandPalette.items.dashboard.subtitle,
    url: "/dashboard",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-docs",
    titleKey: K.shell.commandPalette.items.documentsLibrary.title,
    subtitleKey: K.shell.commandPalette.items.documentsLibrary.subtitle,
    url: "/my-vault/documents/library",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-wealth",
    titleKey: K.shell.commandPalette.items.wealthOverview.title,
    subtitleKey: K.shell.commandPalette.items.wealthOverview.subtitle,
    url: "/my-vault/wealth",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-wealth-accounts",
    titleKey: K.shell.commandPalette.items.wealthAccounts.title,
    subtitleKey: K.shell.commandPalette.items.wealthAccounts.subtitle,
    url: "/my-vault/wealth/accounts",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-wealth-assets",
    titleKey: K.shell.commandPalette.items.wealthAssets.title,
    subtitleKey: K.shell.commandPalette.items.wealthAssets.subtitle,
    url: "/my-vault/wealth/assets",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-cred",
    titleKey: K.shell.commandPalette.items.credentials.title,
    subtitleKey: K.shell.commandPalette.items.credentials.subtitle,
    url: "/my-vault/credentials",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-remind",
    titleKey: K.shell.commandPalette.items.reminders.title,
    subtitleKey: K.shell.commandPalette.items.reminders.subtitle,
    url: "/planning-sharing/reminders",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-notes",
    titleKey: K.shell.commandPalette.items.notes.title,
    subtitleKey: K.shell.commandPalette.items.notes.subtitle,
    url: "/my-vault/notes",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-emails",
    titleKey: K.shell.commandPalette.items.emails.title,
    subtitleKey: K.shell.commandPalette.items.emails.subtitle,
    url: "/my-vault/emails",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-agent",
    titleKey: K.shell.commandPalette.items.agent.title,
    subtitleKey: K.shell.commandPalette.items.agent.subtitle,
    url: "/ai-assistant/agent",
    type: "nav",
    meta: "AI",
  },
  {
    id: "nav-chat",
    titleKey: K.shell.commandPalette.items.chat.title,
    subtitleKey: K.shell.commandPalette.items.chat.subtitle,
    url: "/ai-assistant/chat",
    type: "nav",
    meta: "AI",
  },
  {
    id: "nav-mcp",
    titleKey: K.shell.commandPalette.items.mcp.title,
    subtitleKey: K.shell.commandPalette.items.mcp.subtitle,
    url: "/connections/mcp",
    type: "nav",
    meta: "MCP",
  },
  {
    id: "nav-email-sync",
    titleKey: K.shell.commandPalette.items.emailSync.title,
    subtitleKey: K.shell.commandPalette.items.emailSync.subtitle,
    url: "/connections/email-sync",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-family",
    titleKey: K.shell.commandPalette.items.family.title,
    subtitleKey: K.shell.commandPalette.items.family.subtitle,
    url: "/planning-sharing/family",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
  {
    id: "nav-settings",
    titleKey: K.shell.commandPalette.items.settings.title,
    subtitleKey: K.shell.commandPalette.items.settings.subtitle,
    url: "/settings",
    type: "nav",
    metaKey: K.shell.commandPalette.page,
  },
];

export function CommandPalette() {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchResults>({
    documents: [],
    folders: [],
    wealth: [],
    transactions: [],
    credentials: [],
    reminders: [],
    notes: [],
  });
  const [suggestions, setSuggestions] = useState<SearchItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const router = useRouter();
  const demo = useDemo();
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const gChordRef = useRef<number>(0);

  useEffect(() => {
    const openPalette = () => {
      setQuery("");
      setSelectedIndex(0);
      setIsOpen(true);
    };

    const GO_ROUTES: Record<string, string> = {
      d: "/dashboard",
      f: "/my-vault/documents",
      w: "/my-vault/wealth",
      p: "/my-vault/credentials",
      n: "/my-vault/notes",
      e: "/my-vault/emails",
      r: "/planning-sharing/reminders",
      y: "/planning-sharing/family",
      c: "/ai-assistant/chat",
      a: "/ai-assistant/agent",
      m: "/connections/email-sync",
      s: "/settings",
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        openPalette();
        return;
      }

      if (isInput || isOpen) return;

      if (e.key === "/") {
        e.preventDefault();
        openPalette();
        return;
      }

      if (e.key === "?") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("vaulty:open-shortcuts"));
        return;
      }

      if (e.key === "[" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("vaulty:toggle-sidebar"));
        return;
      }

      if ((e.key === "m" || e.key === "M") && e.altKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("vaulty:toggle-privacy-mask"));
        return;
      }

      if ((e.key === "t" || e.key === "T") && e.altKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("vaulty:toggle-theme"));
        return;
      }

      if (e.key === "u" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("vaulty:open-upload"));
        return;
      }

      const now = Date.now();
      const lower = e.key.toLowerCase();
      if (lower === "g" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        gChordRef.current = now;
        return;
      }

      if (gChordRef.current && now - gChordRef.current < 1000) {
        const dest = GO_ROUTES[lower];
        gChordRef.current = 0;
        if (dest) {
          e.preventDefault();
          if (demo.isDemo) {
            demo.navigate(dest);
          } else {
            router.push(dest);
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("vaulty:open-command-palette", openPalette);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("vaulty:open-command-palette", openPalette);
    };
  }, [isOpen, demo, router]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) dialog.showModal();
      setTimeout(() => inputRef.current?.focus(), 20);
    } else if (dialog.open) {
      dialog.close();
      dialog.returnValue = "";
    }
  }, [isOpen]);

  useEffect(() => {
    if (query.trim().length < 2) return;

    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search/omni?q=${encodeURIComponent(query.trim())}&limit=5`);
        if (res.ok && active) {
          const data = await res.json();
          setResults(
            data.results || {
              documents: [],
              folders: [],
              wealth: [],
              transactions: [],
              credentials: [],
              reminders: [],
              notes: [],
            },
          );
          setSuggestions(data.suggestions || []);
          setSelectedIndex(0);
        }
      } catch (err) {
        console.error("Omnibox search error:", err);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const quickNavItems: SearchItem[] = QUICK_NAV.map((entry) => ({
    id: entry.id,
    title: t(entry.titleKey),
    subtitle: t(entry.subtitleKey),
    url: entry.url,
    type: entry.type,
    meta: entry.metaKey ? t(entry.metaKey) : entry.meta,
  }));

  const isSearchActive = query.trim().length >= 2;
  const resultItems: SearchItem[] = [
    ...(results.documents || []),
    ...(results.folders || []),
    ...(results.notes || []),
    ...(results.wealth || []),
    ...(results.transactions || []),
    ...(results.credentials || []),
    ...(results.reminders || []),
  ];
  const showingSuggestions = isSearchActive && resultItems.length === 0 && suggestions.length > 0;
  const flatItems: SearchItem[] = isSearchActive
    ? resultItems.length > 0
      ? resultItems
      : suggestions
    : quickNavItems.filter(
        (nav) => !query.trim() || nav.title.toLowerCase().includes(query.toLowerCase()),
      );

  const navigateTo = useCallback(
    (url: string) => {
      setIsOpen(false);
      if (demo.isDemo) {
        demo.navigate(url);
      } else {
        router.push(url);
      }
    },
    [demo, router],
  );

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (flatItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const selected = flatItems[selectedIndex];
      if (selected) {
        navigateTo(selected.url);
      }
    }
  };

  const getItemIcon = (type: SearchItem["type"], url?: string) => {
    switch (type) {
      case "document":
        return <FileText strokeWidth={1.5} className="h-4 w-4 text-brand" />;
      case "folder":
        return <Folder strokeWidth={1.5} className="h-4 w-4 text-warning" />;
      case "wealth":
        return (
          <Wallet strokeWidth={1.5} className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
        );
      case "transaction":
        return (
          <ArrowLeftRight
            strokeWidth={1.5}
            className="h-4 w-4 text-emerald-600 dark:text-emerald-400"
          />
        );
      case "note":
        return (
          <StickyNote strokeWidth={1.5} className="h-4 w-4 text-teal-600 dark:text-teal-400" />
        );
      case "credential":
        return <Lock strokeWidth={1.5} className="h-4 w-4 text-purple-600 dark:text-purple-400" />;
      case "reminder":
        return (
          <BellRing strokeWidth={1.5} className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        );
      case "nav":
        if (url?.startsWith("/my-vault/documents")) {
          return <FileText strokeWidth={1.5} className="h-4 w-4 text-brand" />;
        }
        if (url?.startsWith("/my-vault/wealth")) {
          return (
            <Wallet strokeWidth={1.5} className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          );
        }
        if (url?.startsWith("/my-vault/credentials")) {
          return (
            <Lock strokeWidth={1.5} className="h-4 w-4 text-purple-600 dark:text-purple-400" />
          );
        }
        if (url?.startsWith("/planning-sharing/reminders")) {
          return (
            <BellRing strokeWidth={1.5} className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          );
        }
        if (url?.startsWith("/my-vault/notes")) {
          return (
            <StickyNote strokeWidth={1.5} className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          );
        }
        if (url?.startsWith("/connections/mcp")) {
          return <Plug strokeWidth={1.5} className="h-4 w-4 text-sky-600 dark:text-sky-400" />;
        }
        if (url?.startsWith("/ai-assistant/agent")) {
          return <Bot strokeWidth={1.5} className="h-4 w-4 text-brand" />;
        }
        if (url?.startsWith("/ai-assistant/chat")) {
          return (
            <Sparkles strokeWidth={1.5} className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          );
        }
        if (url?.startsWith("/connections/email-sync")) {
          return (
            <Mail strokeWidth={1.5} className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          );
        }
        if (url?.startsWith("/planning-sharing/family")) {
          return <Users strokeWidth={1.5} className="h-4 w-4 text-rose-600 dark:text-rose-400" />;
        }
        if (url?.startsWith("/settings")) {
          return <Settings strokeWidth={1.5} className="h-4 w-4 text-text-secondary" />;
        }
        return <LayoutDashboard strokeWidth={1.5} className="h-4 w-4 text-brand" />;
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-label={t(K.shell.commandPalette.ariaLabel)}
      onCancel={(e) => {
        e.preventDefault();
        setIsOpen(false);
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) setIsOpen(false);
      }}
      className={cn(
        "vaulty-dialog fixed inset-0 z-50 m-0 h-full w-full max-h-none max-w-none border-0 bg-transparent p-4 sm:p-6 md:pt-20 outline-none",
        isOpen ? "flex items-start justify-center" : "hidden",
      )}
    >
      <div
        className="relative w-full max-w-2xl overflow-hidden rounded-xl border border-border bg-surface-elevated shadow-fluent-64"
        onKeyDown={handleListKeyDown}
      >
        <div className="relative flex items-center gap-3 border-b border-border-subtle px-4 py-3.5">
          <Search className="h-4 w-4 text-text-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(K.shell.commandPalette.placeholder)}
            className="flex-1 !border-0 !border-none bg-transparent !px-0 !py-1 text-base sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-0 !shadow-none"
          />
          {loading && <Loader2 className="h-4 w-4 text-brand animate-spin shrink-0" />}
          {query && !loading && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              aria-label={t(K.shell.commandPalette.clearSearch)}
              className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-muted transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center rounded border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono text-[10px] font-semibold text-text-muted">
            ESC
          </kbd>
        </div>

        <div ref={listRef} className="max-h-[58vh] overflow-y-auto px-2 py-2">
          {flatItems.length === 0 ? (
            <div className="py-12 text-center text-text-muted text-sm">
              {loading
                ? t(K.shell.commandPalette.searching)
                : t(K.shell.commandPalette.noResults, { query })}
            </div>
          ) : (
            <div className="space-y-0.5">
              {!isSearchActive && (
                <div className="px-3 py-1.5 section-eyebrow">
                  {t(K.shell.commandPalette.quickNavigation)}
                </div>
              )}
              {showingSuggestions && (
                <div className="px-3 py-1.5 section-eyebrow">
                  {t(K.shell.commandPalette.noExactMatches)}
                </div>
              )}

              {flatItems.map((item, index) => {
                const isSelected = index === selectedIndex;
                return (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    onClick={() => navigateTo(item.url)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    className={cn(
                      "group flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors",
                      isSelected
                        ? "bg-brand-subtle text-brand"
                        : "hover:bg-surface-muted text-text-primary",
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-surface">
                        {getItemIcon(item.type, item.url)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium truncate text-[13px]">{item.title}</div>
                        <div className="text-[11px] text-text-muted truncate">{item.subtitle}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.meta && (
                        <span className="rounded border border-border-subtle bg-surface-muted px-2 py-0.5 font-mono text-[10px] text-text-muted">
                          {item.meta}
                        </span>
                      )}
                      <ArrowRight
                        className={cn(
                          "h-3.5 w-3.5 transition-transform",
                          isSelected ? "text-brand translate-x-0.5" : "text-transparent",
                        )}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border-subtle bg-surface-muted/50 px-4 py-2.5 text-[11px] text-text-muted">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono">
                ↑
              </kbd>
              <kbd className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono">
                ↓
              </kbd>
              <span className="text-text-secondary">{t(K.shell.commandPalette.navigate)}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 font-mono">
                ↵
              </kbd>
              <span className="text-text-secondary">{t(K.shell.commandPalette.open)}</span>
            </span>
          </div>
          <span className="font-mono text-[11px] text-text-muted">Vaulty omnibox</span>
        </div>
      </div>
    </dialog>
  );
}
