"use client";

import { usePathname } from "next/navigation";

import { useDemo } from "@/components/demo/DemoContext";
import { Breadcrumbs, type Crumb } from "@/components/ui/Breadcrumbs";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

interface CrumbDef {
  labelKey: TranslationKey;
  href?: string;
}

const STATIC_CRUMBS: Record<string, CrumbDef[]> = {
  "/ai-assistant/agent": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.aiAgent },
  ],
  "/connections/mcp": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.aiAgent, href: "/ai-assistant/agent" },
    { labelKey: K.nav.mcpAccess },
  ],
  "/ai-assistant/chat": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.aiChat },
  ],
  "/my-vault/credentials": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.credentials },
  ],
  "/my-vault/credentials/account": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.credentials, href: "/my-vault/credentials" },
    { labelKey: K.nav.appCredentials },
  ],
  "/my-vault/credentials/bank": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.credentials, href: "/my-vault/credentials" },
    { labelKey: K.nav.bankCredentials },
  ],
  "/my-vault/documents": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.documents },
  ],
  "/my-vault/documents/library": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.documents, href: "/my-vault/documents" },
    { labelKey: K.nav.library },
  ],
  "/connections/email-sync": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.emailSync },
  ],
  "/my-vault/folders": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.documents, href: "/my-vault/documents" },
    { labelKey: K.nav.folders },
  ],
  "/my-vault/notes": [{ labelKey: K.nav.dashboard, href: "/dashboard" }, { labelKey: K.nav.notes }],
  "/my-vault/emails": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.emails },
  ],
  "/notifications": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.notifications },
  ],
  "/planning-sharing/reminders": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.reminders },
  ],
  "/planning-sharing/reminders/calendar-view": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.reminders, href: "/planning-sharing/reminders" },
    { labelKey: K.nav.calendarView },
  ],
  "/search": [{ labelKey: K.nav.dashboard, href: "/dashboard" }, { labelKey: K.nav.search }],
  "/settings": [{ labelKey: K.nav.dashboard, href: "/dashboard" }, { labelKey: K.nav.settings }],
  "/planning-sharing/shared": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.shared },
  ],
  "/my-vault/wealth": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.wealth },
  ],
  "/my-vault/wealth/accounts": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.wealth, href: "/my-vault/wealth" },
    { labelKey: K.nav.accounts },
  ],
  "/my-vault/wealth/assets": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.wealth, href: "/my-vault/wealth" },
    { labelKey: K.nav.assets },
  ],
  "/my-vault/wealth/brokers": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.wealth, href: "/my-vault/wealth" },
    { labelKey: K.nav.brokers },
  ],
  "/my-vault/wealth/statements/import": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.wealth, href: "/my-vault/wealth" },
    { labelKey: K.nav.importStatement },
  ],
  "/my-vault/wealth/transactions": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.wealth, href: "/my-vault/wealth" },
    { labelKey: K.nav.transactions },
  ],
  "/my-vault/wealth/email-sync": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.wealth, href: "/my-vault/wealth" },
    { labelKey: K.nav.emailSync },
  ],
  "/planning-sharing/family": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.family },
  ],
  "/planning-sharing/family/accept": [
    { labelKey: K.nav.dashboard, href: "/dashboard" },
    { labelKey: K.nav.family, href: "/planning-sharing/family" },
    { labelKey: K.nav.family },
  ],
};

const FAMILY_MODULE_LABEL_KEYS: Partial<Record<string, TranslationKey>> = {
  credentials: K.nav.credentials,
  documents: K.nav.documents,
  emails: K.nav.emails,
  notes: K.nav.notes,
  reminders: K.nav.reminders,
  wealth: K.nav.wealth,
};

function crumbsForPath(pathname: string): CrumbDef[] | undefined {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const exact = STATIC_CRUMBS[normalized];
  if (exact) return exact;

  const segments = normalized.split("/").filter(Boolean);
  if (segments[0] === "my-vault" && segments[1] === "documents" && segments.length === 3) {
    return [
      { labelKey: K.nav.dashboard, href: "/dashboard" },
      { labelKey: K.nav.documents, href: "/my-vault/documents" },
      { labelKey: K.nav.library, href: "/my-vault/documents/library" },
    ];
  }
  if (segments[0] === "my-vault" && segments[1] === "folders" && segments.length === 3) {
    return [
      { labelKey: K.nav.dashboard, href: "/dashboard" },
      { labelKey: K.nav.documents, href: "/my-vault/documents" },
      { labelKey: K.nav.folders, href: "/my-vault/folders" },
    ];
  }
  if (
    segments[0] === "my-vault" &&
    segments[1] === "wealth" &&
    segments[2] === "accounts" &&
    segments.length === 4
  ) {
    return [
      { labelKey: K.nav.dashboard, href: "/dashboard" },
      { labelKey: K.nav.wealth, href: "/my-vault/wealth" },
      { labelKey: K.nav.accounts, href: "/my-vault/wealth/accounts" },
    ];
  }
  if (segments[0] === "planning-sharing" && segments[1] === "family") {
    if (segments[2] === "wealth" && segments[3] === "accounts" && segments.length === 5) {
      return [
        { labelKey: K.nav.family, href: "/planning-sharing/family" },
        { labelKey: K.nav.wealth, href: "/planning-sharing/family/wealth" },
        { labelKey: K.nav.accounts },
      ];
    }
    const moduleLabelKey =
      segments.length === 3 ? FAMILY_MODULE_LABEL_KEYS[segments[2]] : undefined;
    const ownerModuleLabelKey =
      segments.length >= 4 ? FAMILY_MODULE_LABEL_KEYS[segments[3]] : undefined;
    const labelKey = moduleLabelKey ?? ownerModuleLabelKey;
    if (labelKey) {
      return [{ labelKey: K.nav.family, href: "/planning-sharing/family" }, { labelKey }];
    }
  }
  return undefined;
}

interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: Crumb[];
  className?: string;
  compact?: boolean;
  truncateTitle?: boolean;
  editorial?: boolean;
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
  editorial = false,
}: PageHeaderProps) {
  const pathname = usePathname();
  const demo = useDemo();
  const { t } = useTranslation();
  const crumbDefs =
    breadcrumbs === undefined
      ? crumbsForPath((demo.isDemo ? demo.activePath : pathname) ?? "")
      : undefined;
  const crumbs: Crumb[] | undefined =
    breadcrumbs ??
    (crumbDefs?.map((crumb) => ({
      label: t(crumb.labelKey),
      href: crumb.href,
    })) as Crumb[] | undefined);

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
                "tracking-tight text-text-primary",
                truncateTitle ? "truncate" : "break-words",
                editorial
                  ? "font-editorial font-medium text-2xl sm:text-[1.75rem] leading-tight"
                  : cn(
                      "font-semibold",
                      compact ? "text-base leading-6" : "text-lg sm:text-[1.3rem] leading-7",
                    ),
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
