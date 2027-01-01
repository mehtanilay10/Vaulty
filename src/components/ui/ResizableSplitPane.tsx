"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

interface ResizableSplitPaneProps {
  left: React.ReactNode;
  right: React.ReactNode;
  /** Optional localStorage key to persist the user's split percentage. */
  storageKey?: string;
  /** Default left-pane percentage on large screens (>= 1024px). */
  defaultWidthLg?: number;
  /** Default left-pane percentage on medium screens (768px - 1023px). */
  defaultWidthMd?: number;
  /** Minimum percentage width for both left and right panes. */
  minPanePercent?: number;
  /** Whether the left pane is visible on desktop/tablet (>= 768px). */
  leftVisible?: boolean;
  /** Which pane is active on mobile (< 768px) when stacked. */
  mobileActivePane?: "left" | "right" | "both";
  className?: string;
  leftClassName?: string;
  rightClassName?: string;
  /** Accessible label for the resize separator. */
  ariaLabel?: string;
}

function getResponsiveDefault(defaultWidthLg: number, defaultWidthMd: number): number {
  if (typeof window === "undefined") return defaultWidthLg;
  return window.matchMedia("(min-width: 1024px)").matches ? defaultWidthLg : defaultWidthMd;
}

export function ResizableSplitPane({
  left,
  right,
  storageKey,
  defaultWidthLg = 25,
  defaultWidthMd = 35,
  minPanePercent = 20,
  leftVisible = true,
  mobileActivePane = "both",
  className,
  leftClassName,
  rightClassName,
  ariaLabel = "Resize panels",
}: ResizableSplitPaneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const maxPanePercent = 100 - minPanePercent;

  const clampPercent = useCallback(
    (value: number) => Math.min(maxPanePercent, Math.max(minPanePercent, value)),
    [minPanePercent, maxPanePercent],
  );

  const [leftPercent, setLeftPercent] = useState<number>(() => defaultWidthLg);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let initial = getResponsiveDefault(defaultWidthLg, defaultWidthMd);
    if (storageKey) {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved !== null) {
          const parsed = Number(saved);
          if (Number.isFinite(parsed)) {
            initial = parsed;
          }
        }
      } catch {
        // Ignore storage errors
      }
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync responsive/persisted split width after hydration
    setLeftPercent(clampPercent(initial));
  }, [storageKey, defaultWidthLg, defaultWidthMd, clampPercent]);

  const persistPercent = useCallback(
    (value: number) => {
      if (!storageKey) return;
      try {
        localStorage.setItem(storageKey, String(Math.round(value * 10) / 10));
      } catch {
        // Ignore storage errors
      }
    },
    [storageKey],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setDragging(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPercent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      setLeftPercent(clampPercent(rawPercent));
    };

    const onPointerUp = (upEvent: PointerEvent) => {
      setDragging(false);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      const container = containerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        if (rect.width > 0) {
          const rawPercent = ((upEvent.clientX - rect.left) / rect.width) * 100;
          persistPercent(clampPercent(rawPercent));
        }
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === "ArrowLeft") {
      next = clampPercent(leftPercent - 2);
    } else if (e.key === "ArrowRight") {
      next = clampPercent(leftPercent + 2);
    } else if (e.key === "Home") {
      next = minPanePercent;
    } else if (e.key === "End") {
      next = maxPanePercent;
    } else if (e.key === "Enter") {
      next = clampPercent(getResponsiveDefault(defaultWidthLg, defaultWidthMd));
    }

    if (next !== null) {
      e.preventDefault();
      setLeftPercent(next);
      persistPercent(next);
    }
  };

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex min-h-0 flex-1 flex-col md:flex-row",
        dragging && "select-none",
        className,
      )}
    >
      {leftVisible && (
        <div
          style={{ "--split-left": `${leftPercent}%` } as React.CSSProperties}
          className={cn(
            "min-h-0 min-w-0 shrink-0 flex-col w-full md:w-[var(--split-left)]",
            mobileActivePane === "right" ? "hidden md:flex" : "flex",
            leftClassName,
          )}
        >
          {left}
        </div>
      )}

      {leftVisible && (
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={ariaLabel}
          aria-valuenow={Math.round(leftPercent)}
          aria-valuemin={minPanePercent}
          aria-valuemax={maxPanePercent}
          onPointerDown={handlePointerDown}
          onKeyDown={handleKeyDown}
          title="Drag to resize (Enter to reset)"
          className={cn(
            "group relative hidden md:flex w-2 shrink-0 cursor-col-resize items-center justify-center focus-visible:outline-none",
            dragging && "bg-brand/10",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "h-8 w-[3px] rounded-full bg-border transition-colors group-hover:bg-brand group-focus-visible:bg-brand",
              dragging && "h-12 bg-brand",
            )}
          />
        </div>
      )}

      <div
        className={cn(
          "min-h-0 min-w-0 flex-1 flex-col",
          mobileActivePane === "left" ? "hidden md:flex" : "flex",
          rightClassName,
        )}
      >
        {right}
      </div>
    </div>
  );
}
