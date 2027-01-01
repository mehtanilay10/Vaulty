"use client";

import { AlertTriangle, FileCode } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Alert } from "@/components/ui/Alert";
import { K, useTranslation } from "@/i18n";

export function DocumentAiTabs({
  activeTab,
  summaryMarkdown,
  interpretationMarkdown,
  extractedText,
}: {
  activeTab: "summary" | "interpretation" | "text";
  summaryMarkdown?: string | null;
  interpretationMarkdown?: string | null;
  extractedText?: string | null;
}) {
  const { t } = useTranslation();

  if (activeTab === "summary") {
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

  if (activeTab === "interpretation") {
    return (
      <div className="space-y-4">
        <Alert variant="warning" className="text-xs">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{t(K.documents.detail.interpretationDisclaimer)}</span>
        </Alert>

        {interpretationMarkdown ? (
          <div className="prose prose-sm max-w-none rounded-xl border border-border-subtle bg-surface-muted/40 p-6 text-sm leading-relaxed text-text-primary">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{interpretationMarkdown}</ReactMarkdown>
          </div>
        ) : (
          <div className="p-10 text-center text-xs italic text-text-muted">
            {t(K.documents.detail.noInterpretation)}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Alert variant="info" className="text-xs">
        <FileCode className="h-4 w-4 shrink-0" />
        <span>{t(K.documents.detail.ocrNotice)}</span>
      </Alert>
      {extractedText ? (
        <pre className="max-h-[540px] overflow-y-auto whitespace-pre-wrap rounded-xl border border-border-subtle bg-surface-muted/50 p-5 font-mono text-xs leading-relaxed text-text-secondary">
          {extractedText}
        </pre>
      ) : (
        <div className="p-10 text-center text-xs italic text-text-muted">
          {t(K.documents.detail.noExtractedText)}
        </div>
      )}
    </div>
  );
}
