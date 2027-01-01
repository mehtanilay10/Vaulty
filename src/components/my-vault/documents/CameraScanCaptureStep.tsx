"use client";

import { Camera } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { K, useTranslation } from "@/i18n";

export function CameraScanCaptureStep({
  targetDocumentId,
  targetDocumentName,
  pageCount,
  onOpenCamera,
  onBackToReview,
}: {
  targetDocumentId?: string;
  targetDocumentName?: string;
  pageCount: number;
  onOpenCamera: () => void;
  onBackToReview: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-brand-subtle text-brand shadow-sm mb-4">
        <Camera className="h-10 w-10" />
      </div>
      <h3 className="text-lg font-semibold text-text-primary mb-1">
        {targetDocumentId
          ? t(K.documents.scan.scanAdditionalPage)
          : pageCount > 0
            ? t(K.documents.scan.titleScanPage, { n: pageCount + 1 })
            : t(K.documents.scan.titleScanner)}
      </h3>
      <p className="text-sm text-text-muted max-w-sm mb-6">
        {targetDocumentId
          ? t(K.documents.scan.descAppendCapture, {
              name: targetDocumentName || t(K.documents.scan.descAppendFallback),
            })
          : pageCount > 0
            ? t(K.documents.scan.descCapturePage, { n: pageCount + 1 })
            : t(K.documents.scan.descCaptureFirst)}
      </p>
      <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs">
        <Button type="button" onClick={onOpenCamera} className="w-full justify-center">
          <Camera className="w-4 h-4" />
          {pageCount > 0
            ? t(K.documents.scan.capturePage, { n: pageCount + 1 })
            : t(K.documents.scan.openCamera)}
        </Button>
      </div>
      {pageCount > 0 && (
        <button
          type="button"
          onClick={onBackToReview}
          className="mt-4 text-xs font-medium text-brand hover:underline"
        >
          {t(K.documents.scan.backToReview, {
            n: pageCount,
            plural: pageCount === 1 ? t(K.documents.scan.pageWord) : t(K.documents.scan.pagesWord),
          })}
        </button>
      )}
    </div>
  );
}
