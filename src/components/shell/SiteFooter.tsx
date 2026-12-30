"use client";

import { Heart } from "lucide-react";
import { usePathname } from "next/navigation";

import { K, useTranslation } from "@/i18n";

export function SiteFooter() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  // AppShell (all authenticated (app) routes), AuthShell (all /auth routes),
  // and the landing page (/) already render their own footers.
  // SiteFooter is only for standalone external pages (such as public /share/[token]) that have no shell.
  if (!pathname || !pathname.startsWith("/share")) {
    return null;
  }

  return (
    <footer
      className="site-footer border-t border-border-subtle bg-surface/60 py-3.5 text-xs text-text-muted select-none"
      aria-label="Site footer"
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
        <p className="text-xs text-text-muted text-left">{t(K.shell.footer.rights, { year })}</p>
        <p className="text-xs text-text-muted text-right">
          {t(K.shell.footer.madeWith)}{" "}
          <Heart className="mx-0.5 inline-block h-3.5 w-3.5 fill-rose-500 text-rose-500 align-text-bottom" />{" "}
          {t(K.shell.footer.by)}{" "}
          <a
            href="https://mnilay.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-text-primary underline decoration-brand/50 underline-offset-4 transition-colors hover:text-brand"
          >
            Nilay Mehta
          </a>
        </p>
      </div>
    </footer>
  );
}
