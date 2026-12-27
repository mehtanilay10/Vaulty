"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useDemo } from "@/components/demo/DemoContext";
import { cn } from "@/lib/utils";
import { Gem, LayoutGrid, Wallet } from "lucide-react";

const WEALTH_PAGES = [
  { href: "/my-vault/wealth", label: "Overview", icon: LayoutGrid },
  { href: "/my-vault/wealth/accounts", label: "Accounts", icon: Wallet },
  { href: "/my-vault/wealth/assets", label: "Assets", icon: Gem },
] as const;

export function WealthSubNav() {
  const pathname = usePathname();
  const demo = useDemo();
  const currentPath = demo.isDemo ? demo.activePath?.split("?")[0] : pathname;

  return (
    <nav aria-label="Wealth sections" className="border-b border-border-subtle">
      <div className="flex items-center gap-1 overflow-x-auto px-0.5">
        {WEALTH_PAGES.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/my-vault/wealth"
              ? currentPath === "/my-vault/wealth"
              : currentPath === item.href || Boolean(currentPath?.startsWith(`${item.href}/`));

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "relative inline-flex items-center gap-2 whitespace-nowrap px-3.5 py-2 text-[13px] font-semibold transition-colors",
                isActive
                  ? "text-text-primary after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:rounded-full after:bg-brand"
                  : "text-text-muted hover:bg-surface-muted/70 hover:text-text-primary",
              )}
            >
              <Icon className={cn("h-3.5 w-3.5", isActive ? "text-brand" : "text-text-muted")} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
