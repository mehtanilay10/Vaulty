"use client";

import {
  BellRing,
  Bot,
  FileText,
  Inbox,
  LayoutDashboard,
  Lock,
  Mail,
  Plug,
  Sparkles,
  StickyNote,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useDemo } from "@/components/demo/DemoContext";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

interface SidebarItem {
  nameKey: TranslationKey;
  href: string;
  icon: React.ElementType;
  dotColor: string;
  activeText: string;
  activeBg: string;
  activeBorder: string;
}

interface SidebarGroup {
  labelKey: TranslationKey;
  items: SidebarItem[];
}

const dashboardItem: SidebarItem = {
  nameKey: K.nav.dashboard,
  href: "/dashboard",
  icon: LayoutDashboard,
  dotColor: "bg-brand",
  activeText: "text-brand",
  activeBg: "bg-brand-subtle",
  activeBorder: "border-brand/35",
};

const primaryGroups: SidebarGroup[] = [
  {
    labelKey: K.nav.groupMyVault,
    items: [
      {
        nameKey: K.nav.documents,
        href: "/my-vault/documents",
        icon: FileText,
        dotColor: "bg-brand",
        activeText: "text-brand",
        activeBg: "bg-brand-subtle",
        activeBorder: "border-brand/35",
      },
      {
        nameKey: K.nav.credentials,
        href: "/my-vault/credentials",
        icon: Lock,
        dotColor: "bg-purple-600 dark:bg-purple-400",
        activeText: "text-purple-600 dark:text-purple-400",
        activeBg: "bg-purple-500/10",
        activeBorder: "border-purple-500/35",
      },
      {
        nameKey: K.nav.wealth,
        href: "/my-vault/wealth",
        icon: Wallet,
        dotColor: "bg-emerald-600 dark:bg-emerald-400",
        activeText: "text-emerald-600 dark:text-emerald-400",
        activeBg: "bg-emerald-500/10",
        activeBorder: "border-emerald-500/35",
      },
      {
        nameKey: K.nav.notes,
        href: "/my-vault/notes",
        icon: StickyNote,
        dotColor: "bg-teal-600 dark:bg-teal-400",
        activeText: "text-teal-600 dark:text-teal-400",
        activeBg: "bg-teal-500/10",
        activeBorder: "border-teal-500/35",
      },
      {
        nameKey: K.nav.emails,
        href: "/my-vault/emails",
        icon: Inbox,
        dotColor: "bg-sky-600 dark:bg-sky-400",
        activeText: "text-sky-600 dark:text-sky-400",
        activeBg: "bg-sky-500/10",
        activeBorder: "border-sky-500/35",
      },
    ],
  },
  {
    labelKey: K.nav.groupPlanning,
    items: [
      {
        nameKey: K.nav.reminders,
        href: "/planning-sharing/reminders",
        icon: BellRing,
        dotColor: "bg-orange-600 dark:bg-orange-400",
        activeText: "text-orange-600 dark:text-orange-400",
        activeBg: "bg-orange-500/10",
        activeBorder: "border-orange-500/35",
      },
      {
        nameKey: K.nav.family,
        href: "/planning-sharing/family",
        icon: Users,
        dotColor: "bg-rose-600 dark:bg-rose-400",
        activeText: "text-rose-600 dark:text-rose-400",
        activeBg: "bg-rose-500/10",
        activeBorder: "border-rose-500/35",
      },
    ],
  },
  {
    labelKey: K.nav.groupAi,
    items: [
      {
        nameKey: K.nav.aiAgent,
        href: "/ai-assistant/agent",
        icon: Bot,
        dotColor: "bg-brand",
        activeText: "text-brand",
        activeBg: "bg-brand-subtle",
        activeBorder: "border-brand/35",
      },
      {
        nameKey: K.nav.aiChat,
        href: "/ai-assistant/chat",
        icon: Sparkles,
        dotColor: "bg-cyan-600 dark:bg-cyan-400",
        activeText: "text-cyan-600 dark:text-cyan-400",
        activeBg: "bg-cyan-500/10",
        activeBorder: "border-cyan-500/35",
      },
    ],
  },
  {
    labelKey: K.nav.groupConnections,
    items: [
      {
        nameKey: K.nav.emailSync,
        href: "/connections/email-sync",
        icon: Mail,
        dotColor: "bg-indigo-600 dark:bg-indigo-400",
        activeText: "text-indigo-600 dark:text-indigo-400",
        activeBg: "bg-indigo-500/10",
        activeBorder: "border-indigo-500/35",
      },
      {
        nameKey: K.nav.mcpAccess,
        href: "/connections/mcp",
        icon: Plug,
        dotColor: "bg-violet-600 dark:bg-violet-400",
        activeText: "text-violet-600 dark:text-violet-400",
        activeBg: "bg-violet-500/10",
        activeBorder: "border-violet-500/35",
      },
    ],
  },
];

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  const pathname = usePathname();
  const demo = useDemo();
  const { t } = useTranslation();
  const currentPath = demo.isDemo ? demo.activePath : pathname;

  const isItemActive = (href: string) => {
    if (href === "/dashboard") return currentPath === "/dashboard";
    if (href === "/ai-assistant/agent") return currentPath === "/ai-assistant/agent";
    if (href === "/my-vault/documents") {
      return (
        currentPath === href ||
        Boolean(currentPath?.startsWith(`${href}/`)) ||
        Boolean(currentPath?.startsWith("/my-vault/folders"))
      );
    }
    return currentPath === href || Boolean(currentPath?.startsWith(`${href}/`));
  };

  const renderItem = (item: SidebarItem) => {
    const Icon = item.icon;
    const active = isItemActive(item.href);
    const name = t(item.nameKey);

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
        title={collapsed ? name : undefined}
        className={cn(
          "group relative flex h-9 items-center rounded-lg text-[13.5px] transition-colors duration-150",
          collapsed ? "justify-center px-2" : "gap-2.5 px-2.5",
          active
            ? cn("bg-surface/80 font-medium", item.activeText)
            : "font-normal text-text-secondary hover:bg-surface-muted/75 hover:text-text-primary",
        )}
      >
        {active && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute right-0 top-1.5 bottom-1.5 w-[3px] rounded-l-full",
              item.dotColor,
            )}
          />
        )}
        <Icon
          strokeWidth={1.5}
          className={cn(
            "h-4 w-4 shrink-0 transition-[color,opacity] duration-150",
            active
              ? cn("opacity-100", item.activeText)
              : "text-text-muted opacity-85 group-hover:text-text-primary group-hover:opacity-100",
          )}
        />
        {!collapsed && <span className="truncate">{name}</span>}
      </Link>
    );
  };

  return (
    <aside
      className={cn(
        "mica-panel fixed left-0 top-14 z-30 hidden h-[calc(100vh-3.5rem)] shrink-0 flex-col border-r border-border-subtle transition-[width] duration-200 md:flex",
        collapsed ? "w-[72px]" : "w-60",
      )}
      aria-label={t(K.shell.navAria)}
    >
      <nav className={cn("flex-1 overflow-y-auto py-4", collapsed ? "px-2" : "px-3")}>
        <div className="space-y-1">{renderItem(dashboardItem)}</div>
        {primaryGroups.map((group) => (
          <div key={group.labelKey} className="mt-6">
            {!collapsed ? (
              <p className="section-eyebrow px-2.5 pb-2">{t(group.labelKey)}</p>
            ) : (
              <div className="mx-auto mb-3 mt-1 h-px w-6 bg-border-subtle" />
            )}
            <div className="space-y-1">{group.items.map(renderItem)}</div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
