"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDemo } from "@/components/demo/DemoContext";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  FileText,
  Sparkles,
  Users,
  Wallet,
  Mail,
  BellRing,
  Lock,
  StickyNote,
  Bot,
  Plug,
} from "lucide-react";

interface SidebarItem {
  name: string;
  href: string;
  icon: React.ElementType;
  dotColor?: string;
  activeText?: string;
}

const primaryGroups: { label: string; items: SidebarItem[] }[] = [
  {
    label: "Your space",
    items: [
      {
        name: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        dotColor: "bg-brand",
        activeText: "text-brand",
      },
      {
        name: "Documents",
        href: "/documents",
        icon: FileText,
        dotColor: "bg-brand",
        activeText: "text-brand",
      },
      {
        name: "Wealth",
        href: "/wealth",
        icon: Wallet,
        dotColor: "bg-emerald-600 dark:bg-emerald-400",
        activeText: "text-emerald-600 dark:text-emerald-400",
      },
      {
        name: "Credentials",
        href: "/credentials",
        icon: Lock,
        dotColor: "bg-purple-600 dark:bg-purple-400",
        activeText: "text-purple-600 dark:text-purple-400",
      },
      {
        name: "Reminders",
        href: "/reminders",
        icon: BellRing,
        dotColor: "bg-amber-600 dark:bg-amber-400",
        activeText: "text-amber-600 dark:text-amber-400",
      },
      {
        name: "Notes",
        href: "/notes",
        icon: StickyNote,
        dotColor: "bg-teal-600 dark:bg-teal-400",
        activeText: "text-teal-600 dark:text-teal-400",
      },
    ],
  },
  {
    label: "AI & sharing",
    items: [
      {
        name: "Vaulty Agent",
        href: "/agent",
        icon: Bot,
        dotColor: "bg-brand",
        activeText: "text-brand",
      },
      {
        name: "AI Chat",
        href: "/chat",
        icon: Sparkles,
        dotColor: "bg-cyan-600 dark:bg-cyan-400",
        activeText: "text-cyan-600 dark:text-cyan-400",
      },
      {
        name: "MCP Access",
        href: "/agent/mcp",
        icon: Plug,
        dotColor: "bg-sky-600 dark:bg-sky-400",
        activeText: "text-sky-600 dark:text-sky-400",
      },
      {
        name: "Email Sync",
        href: "/email-sync",
        icon: Mail,
        dotColor: "bg-indigo-600 dark:bg-indigo-400",
        activeText: "text-indigo-600 dark:text-indigo-400",
      },
      {
        name: "Family",
        href: "/family",
        icon: Users,
        dotColor: "bg-rose-600 dark:bg-rose-400",
        activeText: "text-rose-600 dark:text-rose-400",
      },
    ],
  },
];

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  const pathname = usePathname();
  const demo = useDemo();
  const currentPath = demo.isDemo ? demo.activePath : pathname;

  const isItemActive = (href: string) => {
    if (href === "/dashboard") return currentPath === "/dashboard";
    if (href === "/agent") return currentPath === "/agent";
    return currentPath === href || Boolean(currentPath?.startsWith(`${href}/`));
  };

  return (
    <aside
      className={cn(
        "mica-panel fixed left-0 top-14 z-30 hidden h-[calc(100vh-3.5rem)] shrink-0 flex-col border-r border-border-subtle transition-[width] duration-200 md:flex",
        collapsed ? "w-[72px]" : "w-60",
      )}
      aria-label="Main navigation"
    >
      <nav className={cn("flex-1 overflow-y-auto py-4", collapsed ? "px-2" : "px-3")}>
        {primaryGroups.map((group, groupIndex) => (
          <div key={group.label} className={groupIndex > 0 ? "mt-6" : undefined}>
            {!collapsed ? (
              <p className="section-eyebrow px-2.5 pb-2">{group.label}</p>
            ) : (
              groupIndex > 0 && <div className="mx-auto mb-3 h-px w-6 bg-border-subtle" />
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isItemActive(item.href);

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
                    title={collapsed ? item.name : undefined}
                    className={cn(
                      "group relative flex h-9 items-center rounded-lg text-[13.5px] transition-colors duration-150",
                      collapsed ? "justify-center px-2" : "gap-2.5 px-2.5",
                      active
                        ? "bg-surface font-medium text-text-primary border border-border-subtle"
                        : "font-normal text-text-secondary hover:bg-surface-muted/75 hover:text-text-primary border border-transparent",
                    )}
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full",
                          item.dotColor || "bg-brand",
                        )}
                      />
                    )}
                    <Icon
                      strokeWidth={1.5}
                      className={cn(
                        "h-4 w-4 shrink-0 transition-[color,opacity] duration-150",
                        item.activeText || "text-brand",
                        active ? "opacity-100" : "opacity-85 group-hover:opacity-100",
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.name}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
