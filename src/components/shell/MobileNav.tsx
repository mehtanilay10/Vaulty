"use client";

import {
  Bell,
  BellRing,
  Bot,
  Camera,
  ChevronRight,
  FileText,
  FolderOpen,
  Inbox,
  LayoutDashboard,
  Lock,
  Mail,
  Menu,
  Plug,
  Search,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Upload,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

interface NavTab {
  nameKey: TranslationKey;
  href: string;
  icon: React.ElementType;
}

interface SheetItem {
  nameKey: TranslationKey;
  descKey: TranslationKey;
  href: string;
  icon: React.ElementType;
  accent: string;
}

interface SheetGroup {
  labelKey: TranslationKey;
  items: SheetItem[];
}

export function MobileNav({
  onOpenUpload,
  onOpenScan,
  isDriveConnected,
}: {
  onOpenUpload?: () => void;
  onOpenScan?: () => void;
  isDriveConnected?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const demo = useDemo();
  const { t } = useTranslation();
  const currentPath = demo.isDemo ? demo.activePath : pathname;
  const [moreOpen, setMoreOpen] = useState(false);

  const navigateOrPush = (href: string) => {
    if (demo.isDemo) {
      demo.navigate(href);
    } else {
      router.push(href);
    }
  };

  useEffect(() => {
    if (!moreOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [moreOpen]);

  const navTabs: NavTab[] = [
    { nameKey: K.nav.home, href: "/dashboard", icon: LayoutDashboard },
    { nameKey: K.nav.documents, href: "/my-vault/documents", icon: FileText },
  ];

  const sheetGroups: SheetGroup[] = [
    {
      labelKey: K.nav.groupMyVault,
      items: [
        {
          nameKey: K.nav.folders,
          descKey: K.shell.mobileNav.itemDescriptions.folders,
          href: "/my-vault/folders",
          icon: FolderOpen,
          accent: "text-brand bg-brand-subtle border-brand/20",
        },
        {
          nameKey: K.nav.documents,
          descKey: K.shell.mobileNav.itemDescriptions.documents,
          href: "/my-vault/documents",
          icon: FileText,
          accent: "text-brand bg-brand-subtle border-brand/20",
        },
        {
          nameKey: K.nav.wealth,
          descKey: K.shell.mobileNav.itemDescriptions.wealth,
          href: "/my-vault/wealth",
          icon: Wallet,
          accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
        },
        {
          nameKey: K.nav.credentials,
          descKey: K.shell.mobileNav.itemDescriptions.credentials,
          href: "/my-vault/credentials",
          icon: Lock,
          accent: "text-purple-600 dark:text-purple-400 bg-purple-500/10 border-purple-500/20",
        },
        {
          nameKey: K.nav.notes,
          descKey: K.shell.mobileNav.itemDescriptions.notes,
          href: "/my-vault/notes",
          icon: StickyNote,
          accent: "text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/20",
        },
        {
          nameKey: K.nav.emails,
          descKey: K.shell.mobileNav.itemDescriptions.emails,
          href: "/my-vault/emails",
          icon: Inbox,
          accent: "text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20",
        },
      ],
    },
    {
      labelKey: K.nav.groupPlanning,
      items: [
        {
          nameKey: K.nav.reminders,
          descKey: K.shell.mobileNav.itemDescriptions.reminders,
          href: "/planning-sharing/reminders",
          icon: BellRing,
          accent: "text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/20",
        },
        {
          nameKey: K.nav.family,
          descKey: K.shell.mobileNav.itemDescriptions.family,
          href: "/planning-sharing/family",
          icon: Users,
          accent: "text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20",
        },
        {
          nameKey: K.nav.sharedWithMe,
          descKey: K.shell.mobileNav.itemDescriptions.sharedWithMe,
          href: "/planning-sharing/shared",
          icon: Share2,
          accent: "text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
        },
      ],
    },
    {
      labelKey: K.nav.groupAi,
      items: [
        {
          nameKey: K.nav.aiChat,
          descKey: K.shell.mobileNav.itemDescriptions.aiChat,
          href: "/ai-assistant/chat",
          icon: Sparkles,
          accent: "text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 border-cyan-500/20",
        },
        {
          nameKey: K.nav.aiAgent,
          descKey: K.shell.mobileNav.itemDescriptions.aiAgent,
          href: "/ai-assistant/agent",
          icon: Bot,
          accent: "text-brand bg-brand-subtle border-brand/20",
        },
        {
          nameKey: K.nav.mcpAccess,
          descKey: K.shell.mobileNav.itemDescriptions.mcpAccess,
          href: "/connections/mcp",
          icon: Plug,
          accent: "text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/20",
        },
      ],
    },
    {
      labelKey: K.nav.groupConnections,
      items: [
        {
          nameKey: K.nav.emailSync,
          descKey: K.shell.mobileNav.itemDescriptions.emailSync,
          href: "/connections/email-sync",
          icon: Mail,
          accent: "text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20",
        },
        {
          nameKey: K.nav.notifications,
          descKey: K.shell.mobileNav.itemDescriptions.notifications,
          href: "/notifications",
          icon: Bell,
          accent: "text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/20",
        },
        {
          nameKey: K.nav.settings,
          descKey: K.shell.mobileNav.itemDescriptions.settings,
          href: "/settings",
          icon: Settings,
          accent: "text-text-secondary bg-surface-muted border-border",
        },
      ],
    },
  ];

  const sheetItems = sheetGroups.flatMap((group) => group.items);

  const isItemActive = (href: string) => {
    if (href === "/ai-assistant/agent") return currentPath === "/ai-assistant/agent";
    return currentPath === href || Boolean(currentPath?.startsWith(`${href}/`));
  };

  const tabHrefs = new Set(navTabs.map((tab) => tab.href));
  const moreActive = sheetItems.some((item) => !tabHrefs.has(item.href) && isItemActive(item.href));

  return (
    <>
      {moreOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 backdrop-blur-sm md:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <section
            id="mobile-more-menu"
            role="dialog"
            aria-modal="true"
            aria-label={t(K.shell.mobileNav.menuAria)}
            className="animate-fade-up w-full max-h-[85vh] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-border bg-surface-elevated p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-fluent-64"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" />

            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-text-primary">Vaulty</h2>
                <p className="text-xs text-text-muted">{t(K.shell.mobileNav.subtitle)}</p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label={t(K.shell.mobileNav.closeMenu)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-muted hover:text-text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {onOpenUpload && (
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  navigateOrPush("/my-vault/documents");
                  onOpenUpload();
                }}
                disabled={!isDriveConnected}
                className="mb-2.5 flex w-full items-center justify-between rounded-xl border border-brand/25 bg-brand-subtle p-3.5 text-left text-brand transition-colors hover:bg-brand-subtle/80 disabled:opacity-50"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-white shadow-sm">
                    <Upload className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-text-primary">
                      {t(K.shell.mobileNav.uploadDocument)}
                    </p>
                    <p className="text-xs text-text-muted">
                      {isDriveConnected
                        ? t(K.shell.mobileNav.uploadHintConnected)
                        : t(K.shell.mobileNav.uploadHintDisconnected)}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-brand" />
              </button>
            )}

            <div className="mb-4 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  if (onOpenScan) onOpenScan();
                  else if (onOpenUpload) onOpenUpload();
                }}
                disabled={!isDriveConnected}
                className="flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface-muted/60 p-2.5 text-center transition-colors hover:bg-surface-muted disabled:opacity-50"
              >
                <Camera className="mb-1 h-4 w-4 text-brand" />
                <span className="text-[11px] font-medium text-text-primary">
                  {t(K.shell.mobileNav.scanDoc)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  navigateOrPush("/my-vault/credentials?tab=APP&action=new");
                }}
                className="flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface-muted/60 p-2.5 text-center transition-colors hover:bg-surface-muted"
              >
                <Lock className="mb-1 h-4 w-4 text-purple-600 dark:text-purple-400" />
                <span className="text-[11px] font-medium text-text-primary">
                  {t(K.shell.mobileNav.addAppPass)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  navigateOrPush("/my-vault/credentials?tab=AUTH&action=new");
                }}
                className="flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface-muted/60 p-2.5 text-center transition-colors hover:bg-surface-muted"
              >
                <ShieldCheck className="mb-1 h-4 w-4 text-purple-600 dark:text-purple-400" />
                <span className="text-[11px] font-medium text-text-primary">
                  {t(K.shell.mobileNav.add2fa)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  navigateOrPush("/my-vault/wealth/accounts?action=new");
                }}
                className="flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface-muted/60 p-2.5 text-center transition-colors hover:bg-surface-muted"
              >
                <Wallet className="mb-1 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span className="text-[11px] font-medium text-text-primary">
                  {t(K.shell.mobileNav.addAccount)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  navigateOrPush("/my-vault/notes?action=new");
                }}
                className="flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface-muted/60 p-2.5 text-center transition-colors hover:bg-surface-muted"
              >
                <StickyNote className="mb-1 h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span className="text-[11px] font-medium text-text-primary">
                  {t(K.shell.mobileNav.addNote)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  navigateOrPush("/planning-sharing/reminders?action=new");
                }}
                className="flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface-muted/60 p-2.5 text-center transition-colors hover:bg-surface-muted"
              >
                <Bell className="mb-1 h-4 w-4 text-orange-600 dark:text-orange-400" />
                <span className="text-[11px] font-medium text-text-primary">
                  {t(K.shell.mobileNav.addReminder)}
                </span>
              </button>
            </div>

            <div className="space-y-4">
              {sheetGroups.map((group) => (
                <div key={group.labelKey}>
                  <p className="section-eyebrow px-1 pb-2">{t(group.labelKey)}</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isItemActive(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={(e) => {
                            setMoreOpen(false);
                            if (demo.isDemo) {
                              e.preventDefault();
                              demo.navigate(item.href);
                            }
                          }}
                          className={cn(
                            "flex items-center justify-between rounded-xl border p-3 transition-colors",
                            active
                              ? "border-brand/30 bg-brand-subtle/70"
                              : "border-border-subtle bg-surface hover:bg-surface-muted",
                          )}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={cn(
                                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                                item.accent,
                              )}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-text-primary">
                                {t(item.nameKey)}
                              </p>
                              <p className="truncate text-[10px] text-text-muted">
                                {t(item.descKey)}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-text-muted" />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-border-subtle bg-surface-muted/50 p-3 text-xs text-text-muted">
              <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
              <span>{t(K.shell.mobileNav.encryptionNote)}</span>
            </div>
          </section>
        </div>
      )}

      <nav
        aria-label={t(K.shell.mobileNav.bottomNavAria)}
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-border-subtle bg-surface/94 backdrop-blur-xl px-2 pb-[calc(0.45rem+env(safe-area-inset-bottom))] pt-1 md:hidden shadow-[0_-4px_16px_rgba(0,0,0,0.04)]"
      >
        <div className="grid grid-cols-4 items-center">
          {navTabs.map((item) => {
            const Icon = item.icon;
            const active = currentPath === item.href || currentPath?.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={
                  demo.isDemo
                    ? (e) => {
                        e.preventDefault();
                        demo.navigate(item.href);
                      }
                    : undefined
                }
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-colors",
                  active ? "text-brand" : "text-text-muted hover:text-text-secondary",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-11 items-center justify-center rounded-lg transition-colors",
                    active && "bg-brand-subtle text-brand",
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="leading-tight">{t(item.nameKey)}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("vaulty:open-command-palette"))}
            aria-label={t(K.nav.search)}
            className="flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium text-text-muted transition-colors hover:text-text-secondary"
          >
            <span className="flex h-8 w-11 items-center justify-center rounded-lg transition-colors">
              <Search className="h-[18px] w-[18px]" />
            </span>
            <span className="leading-tight">{t(K.nav.search)}</span>
          </button>

          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            aria-expanded={moreOpen}
            aria-controls="mobile-more-menu"
            className={cn(
              "flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-colors",
              moreActive || moreOpen ? "text-brand" : "text-text-muted hover:text-text-secondary",
            )}
          >
            <span
              className={cn(
                "flex h-8 w-11 items-center justify-center rounded-lg transition-colors",
                (moreActive || moreOpen) && "bg-brand-subtle text-brand",
              )}
            >
              <Menu className="h-[18px] w-[18px]" />
            </span>
            <span className="leading-tight">{t(K.shell.mobileNav.more)}</span>
          </button>
        </div>
      </nav>
    </>
  );
}
