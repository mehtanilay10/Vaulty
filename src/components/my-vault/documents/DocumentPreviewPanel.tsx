"use client";

import { CloudOff, Edit3, RefreshCw, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";

import { Button } from "@/components/ui/Button";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { K, useTranslation } from "@/i18n";

// react-pdf/pdf.js reference browser-only APIs (for example DOMMatrix) at module
// evaluation time, so the viewer must never be imported during server rendering.
const DocumentViewer = dynamic(
  () => import("@/components/ui/DocumentViewer").then((mod) => mod.DocumentViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center p-8">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-brand" />
      </div>
    ),
  },
);

export function DocumentPreviewPanel({
  active,
  fileProxyUrl,
  mimeType,
  fileName,
  thumbnailUrl,
  isOwner,
  onEditProperties,
  onDeleteDocument,
}: {
  active: boolean;
  fileProxyUrl: string;
  mimeType: string;
  fileName: string;
  thumbnailUrl?: string | null;
  isOwner: boolean;
  onEditProperties: () => void;
  onDeleteDocument: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      className={`flex h-[calc(100dvh-21rem)] min-h-[420px] w-full items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-surface-muted ${
        active ? "" : "hidden"
      }`}
    >
      <ErrorBoundary
        fallback={
          <div className="flex min-h-[360px] flex-col items-center justify-center space-y-3 p-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-danger/20 bg-danger/10 text-danger">
              <CloudOff className="h-8 w-8" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-text-primary">
                {t(K.documents.detail.fileNotFoundTitle)}
              </h3>
              <p className="mt-1 max-w-md text-xs text-text-muted">
                {t(K.documents.detail.fileNotFoundDesc, { name: fileName })}
              </p>
            </div>
            {thumbnailUrl && (
              <div className="mt-2 max-w-xs rounded-xl border border-border-subtle bg-surface p-2 shadow-2xs">
                <p className="mb-1 text-[10px] font-medium text-text-muted">
                  {t(K.documents.detail.cachedThumbnail)}
                </p>
                <Image
                  src={thumbnailUrl}
                  alt={fileName}
                  width={320}
                  height={192}
                  unoptimized
                  className="mx-auto max-h-48 w-auto rounded-lg border border-border-subtle object-contain"
                />
              </div>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <Button size="sm" variant="secondary" onClick={() => window.location.reload()}>
                <RefreshCw className="mr-1 h-3.5 w-3.5" />
                {t(K.documents.detail.retryPreview)}
              </Button>
              {isOwner && (
                <Button size="sm" onClick={onEditProperties}>
                  <Edit3 className="mr-1 h-3.5 w-3.5" />
                  {t(K.documents.detail.editProperties)}
                </Button>
              )}
              {isOwner && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={onDeleteDocument}
                  className="text-danger hover:bg-danger/10"
                >
                  <Trash2 className="mr-1 h-3.5 w-3.5" />
                  {t(K.documents.detail.deleteDocument)}
                </Button>
              )}
            </div>
          </div>
        }
      >
        <DocumentViewer
          fileUrl={fileProxyUrl}
          mimeType={mimeType}
          fileName={fileName}
          thumbnailUrl={thumbnailUrl}
          onEdit={isOwner ? onEditProperties : undefined}
        />
      </ErrorBoundary>
    </div>
  );
}
