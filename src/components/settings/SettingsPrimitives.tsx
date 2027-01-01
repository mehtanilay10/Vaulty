"use client";

import React from "react";

export interface SyncConflictItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  updatedAt: string;
  storageFileId: string | null;
  storageModifiedAt: string | null;
  storageWebViewLink: string | null;
  folder: { id: string; name: string } | null;
  conflictDetectedAt: string | null;
  conflictMeta: { vaultyModified?: string; driveModified?: string };
}

export interface SettingsUserStats {
  totalFolders: number;
  totalDocuments: number;
  aiProcessed: number;
  aiQueued: number;
  aiProcessing: number;
  aiFailed: number;
  aiUnprocessed: number;
  worker?: {
    queued: number;
    processing: number;
    failed: number;
    retrying: number;
    oldestQueuedAt: string | null;
    avgProcessingTimeSeconds: number;
    successRate: number;
  };
}

export interface SettingsSecurityEvent {
  id: string;
  action: string;
  createdAt: string;
  source: string;
}

export interface SettingsEmailSyncState {
  gmail?: {
    emailAddress: string;
    status: string;
    lastSyncedAt: string | null;
    connectedAt: string;
  } | null;
  outlook?: {
    emailAddress: string;
    status: string;
    lastSyncedAt: string | null;
    connectedAt: string;
  } | null;
}

const metricTones = {
  brand: "border-brand/15 bg-brand-subtle text-brand",
  success: "border-success/20 bg-success-subtle text-success",
  warning: "border-warning/25 bg-warning-subtle text-warning",
  danger: "border-danger/20 bg-danger-subtle text-danger",
  info: "border-info/20 bg-info-subtle text-info",
  neutral: "border-border-subtle bg-surface-muted text-text-muted",
} as const;

export function MetricTile({
  label,
  value,
  icon,
  tone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  tone?: keyof typeof metricTones;
}) {
  return (
    <div className="rounded-lg border border-border-subtle bg-surface-muted/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-text-muted">{label}</p>
        {icon && (
          <span
            className={`flex h-6 w-6 items-center justify-center rounded border ${metricTones[tone]}`}
          >
            {icon}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-xl font-semibold leading-6 text-text-primary">{value}</p>
    </div>
  );
}

export function SettingsSection({
  id,
  icon,
  title,
  description,
  badge,
  children,
  className = "",
  tone = "brand",
}: {
  id: string;
  icon: React.ReactNode;
  title: string;
  description?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  tone?: "brand" | "danger";
}) {
  return (
    <section id={id} className={`card scroll-mt-20 p-5 ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
              tone === "danger"
                ? "border-danger/20 bg-danger-subtle text-danger"
                : "border-brand/15 bg-brand-subtle text-brand"
            }`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-text-primary">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-text-muted">{description}</p>}
          </div>
        </div>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>
      {children}
    </section>
  );
}
