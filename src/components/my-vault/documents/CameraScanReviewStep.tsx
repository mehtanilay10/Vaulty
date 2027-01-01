"use client";
/* eslint-disable @next/next/no-img-element */

import { ChevronLeft, ChevronRight, FileCheck, Layers, Plus, Sparkles, Trash2 } from "lucide-react";
import type React from "react";

import type { ScannedPage } from "@/components/my-vault/documents/CameraScanModal";
import { Checkbox } from "@/components/ui/Checkbox";
import { FolderTreeSelect } from "@/components/ui/FolderTreeSelect";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { type MultiSelectOption, MultiSelectPills } from "@/components/ui/MultiSelectPills";
import { K, useTranslation } from "@/i18n";

export function CameraScanReviewStep({
  targetDocumentId,
  pages,
  totalSize,
  savingsPct,
  draggedPageIndex,
  activeReviewPageIndex,
  onSelectPage,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onMovePage,
  onDeletePage,
  onAddPage,
  docName,
  onDocNameChange,
  folders,
  selectedFolderId,
  onSelectFolderId,
  tagSuggestions,
  tags,
  onTagsChange,
  expiryDate,
  onExpiryDateChange,
  generateAi,
  onGenerateAiChange,
  isUploading,
  uploadProgress,
}: {
  targetDocumentId?: string;
  pages: ScannedPage[];
  totalSize: number;
  savingsPct: number | null;
  draggedPageIndex: number | null;
  activeReviewPageIndex: number;
  onSelectPage: (idx: number) => void;
  onDragStart: (e: React.DragEvent, idx: number) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent, idx: number) => void;
  onDragEnd: () => void;
  onMovePage: (idx: number, direction: "left" | "right") => void;
  onDeletePage: (idx: number) => void;
  onAddPage: () => void;
  docName: string;
  onDocNameChange: (value: string) => void;
  folders: Array<{ id: string; name: string; parentId?: string | null }>;
  selectedFolderId: string;
  onSelectFolderId: (value: string) => void;
  tagSuggestions: MultiSelectOption[];
  tags: string[];
  onTagsChange: (values: string[]) => void;
  expiryDate: string;
  onExpiryDateChange: (value: string) => void;
  generateAi: boolean;
  onGenerateAiChange: (value: boolean) => void;
  isUploading: boolean;
  uploadProgress: number;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      {/* Multi-page banner */}
      <div className="flex items-center justify-between rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
        <div className="flex items-center gap-2">
          <FileCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>
            <strong>
              {targetDocumentId
                ? t(K.documents.scan.readyToAppend, {
                    n: pages.length,
                    plural:
                      pages.length === 1
                        ? t(K.documents.scan.pageWord)
                        : t(K.documents.scan.pagesWord),
                  })
                : pages.length > 1
                  ? t(K.documents.scan.multiPdf, { n: pages.length })
                  : t(K.documents.scan.enhanced)}
            </strong>
            {" · "}
            {t(K.documents.scan.totalKb, {
              kb: (totalSize / 1024).toFixed(0),
            })}
            {savingsPct !== null &&
              savingsPct > 0 &&
              t(K.documents.scan.smallerPct, { pct: savingsPct })}
          </span>
        </div>
        {pages.length > 1 && (
          <span className="flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
            <Layers className="h-3.5 w-3.5" />
            PDF
          </span>
        )}
      </div>

      {/* Scanned Pages Strip / Carousel */}
      {pages.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-secondary">
              {t(K.documents.scan.pagesLabel, { n: pages.length })}
            </span>
            <span className="text-[11px] text-text-muted">{t(K.documents.scan.dragReorder)}</span>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-2 pt-1 scrollbar-thin">
            {pages.map((page, idx) => (
              <div
                key={page.id}
                draggable
                onDragStart={(e) => onDragStart(e, idx)}
                onDragOver={onDragOver}
                onDrop={(e) => onDrop(e, idx)}
                onDragEnd={onDragEnd}
                onClick={() => onSelectPage(idx)}
                className={`relative group shrink-0 rounded-xl border p-1.5 cursor-grab active:cursor-grabbing transition-[border-color,background-color,opacity] duration-150 ${
                  draggedPageIndex === idx
                    ? "opacity-40 border-dashed border-brand scale-95"
                    : activeReviewPageIndex === idx
                      ? "border-brand ring-2 ring-brand/20 bg-surface shadow-sm"
                      : "border-border-subtle bg-surface-muted/30 hover:border-border"
                }`}
              >
                <div className="relative h-24 w-18 overflow-hidden rounded-lg bg-surface">
                  <img
                    src={page.previewUrl || page.thumbnail}
                    alt={t(K.documents.scan.pageAlt, { n: idx + 1 })}
                    className="h-full w-full object-cover pointer-events-none"
                  />
                  <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1 py-0.5 text-[10px] font-bold text-white leading-none">
                    p.{idx + 1}
                  </span>
                </div>

                {/* Page action controls */}
                <div className="mt-1 flex items-center justify-between gap-1 px-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      onMovePage(idx, "left");
                    }}
                    className="p-0.5 text-text-muted hover:text-text-primary disabled:opacity-30"
                    title={t(K.documents.scan.moveLeft)}
                  >
                    <ChevronLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeletePage(idx);
                    }}
                    className="p-0.5 text-text-muted hover:text-danger"
                    title={t(K.documents.scan.deletePage)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === pages.length - 1}
                    onClick={(e) => {
                      e.stopPropagation();
                      onMovePage(idx, "right");
                    }}
                    className="p-0.5 text-text-muted hover:text-text-primary disabled:opacity-30"
                    title={t(K.documents.scan.moveRight)}
                  >
                    <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}

            {/* Add Page Card */}
            <button
              type="button"
              onClick={onAddPage}
              className="flex h-[126px] w-18 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-dashed border-border-subtle bg-surface-muted/20 text-text-muted transition-colors hover:border-brand hover:text-brand"
            >
              <Plus className="h-5 w-5 mb-1" />
              <span className="text-[10px] font-medium">{t(K.documents.scan.addPageBtn)}</span>
            </button>
          </div>
        </div>
      )}

      {/* Active page large preview */}
      {pages[activeReviewPageIndex] && (
        <div className="flex flex-col items-center justify-center overflow-hidden rounded-xl border border-border-subtle bg-surface-muted/30 p-3 sm:p-4">
          <div className="text-[11px] font-medium text-text-muted mb-2">
            {t(K.documents.scan.pagePreview, {
              n: activeReviewPageIndex + 1,
              kb: (pages[activeReviewPageIndex].size / 1024).toFixed(0),
            })}
          </div>
          <img
            src={pages[activeReviewPageIndex].previewUrl || pages[activeReviewPageIndex].thumbnail}
            alt={t(K.documents.scan.previewAlt, { n: activeReviewPageIndex + 1 })}
            className="max-h-72 sm:max-h-80 w-auto max-w-full object-contain rounded-lg shadow-sm border border-border-subtle bg-white"
          />
        </div>
      )}

      {/* Metadata Form (only when creating a new document, hidden in append mode) */}
      {!targetDocumentId && (
        <div className="space-y-3">
          <div>
            <Label>{t(K.documents.scan.docTitleLabel)}</Label>
            <Input
              value={docName}
              onChange={(e) => onDocNameChange(e.target.value)}
              placeholder={t(K.documents.scan.docTitlePlaceholder)}
              className="w-full"
            />
          </div>

          <div>
            <Label>{t(K.documents.scan.folderLabel)}</Label>
            <FolderTreeSelect
              folders={folders}
              value={selectedFolderId}
              onChange={onSelectFolderId}
              placeholder={t(K.documents.scan.folderPlaceholder)}
            />
          </div>

          <div>
            <Label>{t(K.documents.scan.tagsLabel)}</Label>
            <MultiSelectPills
              options={tagSuggestions}
              value={tags}
              onChange={(values) => onTagsChange(values.map(String))}
              allowCustom
              placeholder={t(K.documents.scan.tagsPlaceholder)}
            />
          </div>

          <div>
            <Label>{t(K.documents.scan.expiryLabel)}</Label>
            <Input
              type="date"
              value={expiryDate}
              onChange={(e) => onExpiryDateChange(e.target.value)}
              className="w-full"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Checkbox
              id="camera-scan-generate-ai"
              checked={generateAi}
              onChange={(e) => onGenerateAiChange(e.target.checked)}
            />
            <label
              htmlFor="camera-scan-generate-ai"
              className="flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-brand" strokeWidth={1.5} />
              <span>{t(K.documents.scan.aiCheckbox)}</span>
            </label>
          </div>
        </div>
      )}

      {targetDocumentId && (
        <div className="rounded-xl border border-sky-500/20 bg-sky-500/10 p-3 text-xs text-sky-800 dark:text-sky-300">
          <p className="flex items-center gap-1.5 font-medium">
            <Sparkles className="h-4 w-4 text-brand shrink-0" strokeWidth={1.5} />
            <span>{t(K.documents.scan.appendNotice)}</span>
          </p>
        </div>
      )}

      {isUploading && (
        <div className="space-y-1.5 pt-2" role="status" aria-live="polite">
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
          <p className="text-xs text-text-muted text-right">
            {t(K.documents.scan.savingPct, { pct: uploadProgress })}
          </p>
        </div>
      )}
    </div>
  );
}
