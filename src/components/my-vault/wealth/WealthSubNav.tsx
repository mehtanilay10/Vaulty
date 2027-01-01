"use client";

import { Gem, LayoutGrid, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext } from "react";

import { useDemo } from "@/components/demo/DemoContext";
import { K, useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";
import { startViewTransition } from "@/lib/view-transition";

const WEALTH_PAGES = [
  { href: "/my-vault/wealth", labelKey: K.wealth.subnav.overview, icon: LayoutGrid },
  { href: "/my-vault/wealth/accounts", labelKey: K.nav.accounts, icon: Wallet },
  { href: "/my-vault/wealth/assets", labelKey: K.nav.assets, icon: Gem },
] as const;

export interface WealthTabsContextValue {
  activeHref: string;
  onSelect: (href: string) => void;
}

export const WealthTabsContext = createContext<WealthTabsContextValue | null>(null);

export function WealthSubNav() {
  const pathname = usePathname();
  const demo = useDemo();
  const { t } = useTranslation();
  const tabs = useContext(WealthTabsContext);
  const currentPath = demo.isDemo ? demo.activePath?.split("?")[0] : pathname;

  const itemClassName = (active: boolean) =>
    cn(
      "relative inline-flex items-center gap-2 whitespace-nowrap px-3.5 py-2 text-[13px] font-semibold transition-colors",
      active
        ? "text-text-primary after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:rounded-full after:bg-brand"
        : "text-text-muted hover:bg-surface-muted/70 hover:text-text-primary",
    );

  const iconClassName = (active: boolean) =>
    cn("h-3.5 w-3.5", active ? "text-brand" : "text-text-muted");

  const isActive = (href: string) =>
    tabs
      ? href === tabs.activeHref
      : href === "/my-vault/wealth"
        ? currentPath === "/my-vault/wealth"
        : currentPath === href || Boolean(currentPath?.startsWith(`${href}/`));

  return (
    <nav aria-label={t(K.wealth.subnav.ariaLabel)} className="border-b border-border-subtle">
      <div className="flex items-center gap-1 overflow-x-auto px-0.5">
        {WEALTH_PAGES.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);

          if (tabs) {
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => {
                  if (!active) {
                    startViewTransition(() => tabs.onSelect(item.href));
                  }
                }}
                aria-current={active ? "page" : undefined}
                className={itemClassName(active)}
              >
                <Icon className={iconClassName(active)} />
                <span>{t(item.labelKey)}</span>
              </button>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={itemClassName(active)}
            >
              <Icon className={iconClassName(active)} />
              <span>{t(item.labelKey)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
