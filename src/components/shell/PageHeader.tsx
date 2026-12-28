"use client";

import { usePathname } from "next/navigation";

import { useDemo } from "@/components/demo/DemoContext";
import { Breadcrumbs, type Crumb } from "@/components/ui/Breadcrumbs";
import { cn } from "@/lib/utils";

const STATIC_CRUMBS: Record<string, Crumb[]> = {
  "/ai-assistant/agent": [{ label: "Dashboard", href: "/dashboard" }, { label: "AI Agent" }],
  "/connections/mcp": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "AI Agent", href: "/ai-assistant/agent" },
    { label: "MCP Access" },
  ],
  "/ai-assistant/chat": [{ label: "Dashboard", href: "/dashboard" }, { label: "AI Chat" }],
  "/my-vault/credentials": [{ label: "Dashboard", href: "/dashboard" }, { label: "Credentials" }],
  "/my-vault/credentials/account": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Credentials", href: "/my-vault/credentials" },
    { label: "App Credentials" },
  ],
  "/my-vault/credentials/bank": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Credentials", href: "/my-vault/credentials" },
    { label: "Bank Credentials" },
  ],
  "/my-vault/documents": [{ label: "Dashboard", href: "/dashboard" }, { label: "Documents" }],
  "/my-vault/documents/library": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Documents", href: "/my-vault/documents" },
    { label: "Library" },
  ],
  "/connections/email-sync": [{ label: "Dashboard", href: "/dashboard" }, { label: "Email Sync" }],
  "/my-vault/folders": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Documents", href: "/my-vault/documents" },
    { label: "Folders" },
  ],
  "/my-vault/notes": [{ label: "Dashboard", href: "/dashboard" }, { label: "Notes" }],
  "/notifications": [{ label: "Dashboard", href: "/dashboard" }, { label: "Notifications" }],
  "/planning-sharing/reminders": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Reminders" },
  ],
  "/planning-sharing/reminders/calendar-view": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Reminders", href: "/planning-sharing/reminders" },
    { label: "Calendar View" },
  ],
  "/search": [{ label: "Dashboard", href: "/dashboard" }, { label: "Search" }],
  "/settings": [{ label: "Dashboard", href: "/dashboard" }, { label: "Settings" }],
  "/planning-sharing/shared": [{ label: "Dashboard", href: "/dashboard" }, { label: "Shared" }],
  "/my-vault/wealth": [{ label: "Dashboard", href: "/dashboard" }, { label: "Wealth" }],
  "/my-vault/wealth/accounts": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Wealth", href: "/my-vault/wealth" },
    { label: "Accounts" },
  ],
  "/my-vault/wealth/assets": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Wealth", href: "/my-vault/wealth" },
    { label: "Assets" },
  ],
  "/my-vault/wealth/brokers": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Wealth", href: "/my-vault/wealth" },
    { label: "Brokers" },
  ],
  "/my-vault/wealth/statements/import": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Wealth", href: "/my-vault/wealth" },
    { label: "Import statement" },
  ],
  "/my-vault/wealth/transactions": [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Wealth", href: "/my-vault/wealth" },
    { label: "Transactions" },
  ],
  "/planning-sharing/family": [{ label: "Dashboard", href: "/dashboard" }, { label: "Family" }],
};

const FAMILY_MODULE_LABELS: Record<string, string> = {
  credentials: "Credentials",
  documents: "Documents",
  notes: "Notes",
  reminders: "Reminders",
  wealth: "Wealth",
};

function crumbsForPath(pathname: string): Crumb[] | undefined {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const exact = STATIC_CRUMBS[normalized];
  if (exact) return exact;

  const segments = normalized.split("/").filter(Boolean);
  if (segments[0] === "planning-sharing" && segments[1] === "family") {
    const moduleLabel = segments.length === 3 ? FAMILY_MODULE_LABELS[segments[2]] : undefined;
    const ownerModuleLabel = segments.length === 4 ? FAMILY_MODULE_LABELS[segments[3]] : undefined;
    const label = moduleLabel ?? ownerModuleLabel;
    if (label) {
      return [{ label: "Family", href: "/planning-sharing/family" }, { label }];
    }
  }
  return undefined;
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: Crumb[];
  className?: string;
  compact?: boolean;
  truncateTitle?: boolean;
}

export function PageHeader({
  title,
  subtitle,
  icon,
  actions,
  breadcrumbs,
  className,
  compact = false,
  truncateTitle = false,
}: PageHeaderProps) {
  const pathname = usePathname();
  const demo = useDemo();
  const crumbs = breadcrumbs ?? crumbsForPath((demo.isDemo ? demo.activePath : pathname) ?? "");

  return (
    <div className={cn("min-w-0", className)}>
      {crumbs && crumbs.length > 0 && <Breadcrumbs items={crumbs} className="mb-1.5" />}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-3">
          {icon && (
            <div
              className={cn(
                "flex shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary shadow-fluent-2",
                compact ? "h-8 w-8" : "h-9 w-9",
              )}
            >
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h1
              className={cn(
                "font-semibold tracking-tight text-text-primary",
                truncateTitle ? "truncate" : "break-words",
                compact ? "text-base leading-6" : "text-lg sm:text-[1.3rem] leading-7",
              )}
            >
              {title}
            </h1>
            {subtitle && (
              <p className="mt-0.5 line-clamp-2 text-xs text-text-muted sm:truncate">{subtitle}</p>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
      </div>
    </div>
  );
}
