"use client";
/* eslint-disable @next/next/no-img-element */

import { RotateCw, ScanText } from "lucide-react";
import type React from "react";

import { Button } from "@/components/ui/Button";
import { K, useTranslation } from "@/i18n";
import type { QuadPoints, ScanFilter } from "@/lib/scanner/perspective";

function getLiveFilterStyle(filterMode: ScanFilter) {
  switch (filterMode) {
    case "grayscale":
      return "grayscale(100%) contrast(125%)";
    case "document":
      return "grayscale(25%) contrast(175%) brightness(115%)";
    case "color":
    default:
      return "none";
  }
}

export function CameraScanCropStep({
  rawImageSrc,
  filter,
  onFilterChange,
  rotationDegrees,
  onRotate,
  onResetCorners,
  onAutoDetectCorners,
  aspectPresets,
  aspectPreset,
  onApplyAspectPreset,
  cropContainerRef,
  imageElementRef,
  corners,
  activeCorner,
  onPointerMove,
  onPointerUp,
  onPointerDown,
  onKeyDown,
  pageCount,
}: {
  rawImageSrc: string;
  filter: ScanFilter;
  onFilterChange: (filter: ScanFilter) => void;
  rotationDegrees: 0 | 90 | 180 | 270;
  onRotate: () => void;
  onResetCorners: () => void;
  onAutoDetectCorners: () => void;
  aspectPresets: ReadonlyArray<{ id: string; label: string; ratio: number | null }>;
  aspectPreset: string;
  onApplyAspectPreset: (presetId: string) => void;
  cropContainerRef: React.RefObject<HTMLDivElement | null>;
  imageElementRef: React.RefObject<HTMLImageElement | null>;
  corners: QuadPoints;
  activeCorner: keyof QuadPoints | null;
  onPointerMove: (e: React.PointerEvent) => void;
  onPointerUp: (e: React.PointerEvent) => void;
  onPointerDown: (corner: keyof QuadPoints, e: React.PointerEvent) => void;
  onKeyDown: (corner: keyof QuadPoints, e: React.KeyboardEvent) => void;
  pageCount: number;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-4">
      {/* Controls toolbar: multi-line with Filter and Crop on separate lines */}
      <div className="space-y-2.5 rounded-xl border border-border-subtle bg-surface-muted/50 p-3">
        {/* Line 1: Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/60 pb-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-text-secondary mr-1">
              {t(K.documents.scan.filterLabel)}
            </span>
            <Button
              type="button"
              size="sm"
              variant={filter === "document" ? "primary" : "ghost"}
              onClick={() => onFilterChange("document")}
            >
              {t(K.documents.scan.filterDocument)}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filter === "color" ? "primary" : "ghost"}
              onClick={() => onFilterChange("color")}
            >
              {t(K.documents.scan.filterColor)}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filter === "grayscale" ? "primary" : "ghost"}
              onClick={() => onFilterChange("grayscale")}
            >
              {t(K.documents.scan.filterBw)}
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={onRotate}
              title={t(K.documents.scan.rotateTitle)}
              aria-label={t(K.documents.scan.rotateAria)}
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{t(K.documents.scan.rotate90)}</span>
            </Button>

            <button
              type="button"
              onClick={onResetCorners}
              title={t(K.documents.scan.resetTitle)}
              aria-label={t(K.documents.scan.resetAria)}
              className="flex items-center gap-1 rounded-lg border border-border-subtle bg-surface px-2.5 py-1 text-xs text-text-secondary hover:bg-surface-muted transition-colors shadow-2xs"
            >
              {t(K.documents.scan.reset)}
            </button>
          </div>
        </div>

        {/* Line 2: Crop & Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-text-secondary mr-1">
              {t(K.documents.scan.cropLabel)}
            </span>
            <button
              type="button"
              onClick={onAutoDetectCorners}
              title={t(K.documents.scan.autoCropTitle)}
              aria-label={t(K.documents.scan.autoCropAria)}
              className="flex items-center gap-1 rounded-lg border border-brand/40 bg-brand-subtle px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand/20 transition-colors shadow-2xs"
            >
              <ScanText className="h-3.5 w-3.5 text-brand" strokeWidth={1.5} />
              <span>{t(K.documents.scan.autoCrop)}</span>
            </button>

            {aspectPresets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyAspectPreset(preset.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                  aspectPreset === preset.id
                    ? "bg-surface border border-border-subtle text-brand font-semibold shadow-2xs"
                    : "text-text-muted hover:text-text-primary hover:bg-surface/50"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive crop canvas container */}
      <div className="relative overflow-hidden rounded-xl border border-border-subtle bg-black/90 p-4 flex items-center justify-center min-h-[360px] max-h-[64vh]">
        <div
          ref={cropContainerRef}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          className="relative inline-block touch-none select-none max-h-[58vh]"
        >
          <img
            ref={imageElementRef}
            src={rawImageSrc}
            alt={t(K.documents.scan.imgAlt)}
            className="max-h-[58vh] max-w-full w-auto object-contain pointer-events-none rounded shadow-md block"
            style={{
              transform: `rotate(${rotationDegrees}deg)`,
              filter: getLiveFilterStyle(filter),
              transition: "transform 0.15s ease, filter 0.2s ease",
            }}
          />

          {/* SVG Overlay displaying quad polygon and connection lines */}
          <svg
            className="absolute inset-0 h-full w-full pointer-events-none"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <polygon
              points={`
                ${corners.topLeft.x * 100},${corners.topLeft.y * 100}
                ${corners.topRight.x * 100},${corners.topRight.y * 100}
                ${corners.bottomRight.x * 100},${corners.bottomRight.y * 100}
                ${corners.bottomLeft.x * 100},${corners.bottomLeft.y * 100}
              `}
              fill="rgba(37, 99, 235, 0.22)"
              stroke="rgb(37, 99, 235)"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* 4 Interactive Corner Pins */}
          {(
            [
              { key: "topLeft", pt: corners.topLeft, label: t(K.documents.scan.cornerTl) },
              { key: "topRight", pt: corners.topRight, label: t(K.documents.scan.cornerTr) },
              { key: "bottomRight", pt: corners.bottomRight, label: t(K.documents.scan.cornerBr) },
              { key: "bottomLeft", pt: corners.bottomLeft, label: t(K.documents.scan.cornerBl) },
            ] as const
          ).map(({ key, pt, label }) => (
            <div
              key={key}
              role="slider"
              tabIndex={0}
              aria-label={label}
              aria-valuenow={Math.round(pt.x * 100)}
              onKeyDown={(e) => onKeyDown(key, e)}
              onPointerDown={(e) => onPointerDown(key, e)}
              style={{
                left: `${pt.x * 100}%`,
                top: `${pt.y * 100}%`,
                transform: "translate(-50%, -50%)",
              }}
              className={`absolute z-10 flex h-11 w-11 items-center justify-center cursor-grab active:cursor-grabbing touch-none ${
                activeCorner === key ? "scale-110" : ""
              } transition-transform`}
            >
              <div className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-brand shadow-lg ring-2 ring-brand/40">
                <div className="h-1.5 w-1.5 rounded-full bg-white" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-text-muted">
        <span>
          {pageCount > 0
            ? t(K.documents.scan.editingPageN, { n: pageCount + 1 })
            : t(K.documents.scan.editingPage1)}
        </span>
        <span>{t(K.documents.scan.dragCorners)}</span>
      </div>
    </div>
  );
}
