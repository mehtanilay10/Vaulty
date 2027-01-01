"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { K, useTranslation } from "@/i18n";

export function DocumentAiTabs({ summaryMarkdown }: { summaryMarkdown?: string | null }) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      {summaryMarkdown ? (
        <div className="prose prose-sm max-w-none rounded-xl border border-border-subtle bg-surface-muted/40 p-6 text-sm leading-relaxed text-text-primary">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{summaryMarkdown}</ReactMarkdown>
        </div>
      ) : (
        <div className="p-10 text-center text-xs italic text-text-muted">
          {t(K.documents.detail.noSummary)}
        </div>
      )}
    </div>
  );
}
