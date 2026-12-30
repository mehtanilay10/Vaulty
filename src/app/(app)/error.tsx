"use client";

import { AlertTriangle, Database, RefreshCw } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/Button";
import { K, useTranslationSafe } from "@/i18n";
import { isDatabaseUnavailableError } from "@/lib/db-error";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const dbDown = isDatabaseUnavailableError(error);
  const { t } = useTranslationSafe();

  useEffect(() => {
    console.error("App route error:", error);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-elevated p-8 text-center shadow-fluent-16">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-danger/10 text-danger">
          {dbDown ? <Database className="h-7 w-7" /> : <AlertTriangle className="h-7 w-7" />}
        </div>
        <h1 className="text-xl font-bold tracking-tight text-text-primary">
          {dbDown ? t(K.system.error.dbTitle) : t(K.system.error.genericTitle)}
        </h1>
        <p className="mt-2 text-sm text-text-muted leading-relaxed">
          {dbDown ? t(K.system.error.dbBody) : t(K.system.error.genericBodySection)}
        </p>
        {error.digest && (
          <p className="mt-3 text-xs text-text-muted font-mono">Ref: {error.digest}</p>
        )}
        <div className="mt-6 flex justify-center">
          <Button onClick={reset} variant="primary">
            <RefreshCw className="mr-1.5 h-4 w-4" />
            {t(K.system.error.tryAgain)}
          </Button>
        </div>
      </div>
    </div>
  );
}
