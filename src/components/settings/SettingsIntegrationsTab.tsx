"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cloud,
  ExternalLink,
  HardDrive,
  Mail,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from "lucide-react";
import Link from "next/link";

import {
  MetricTile,
  type SettingsEmailSyncState,
  SettingsSection,
  type SyncConflictItem,
} from "@/components/settings/SettingsPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { K, useTranslation } from "@/i18n";
import type { StorageConnection } from "@/types";

export function SettingsIntegrationsTab({
  isConnected,
  connection,
  connecting,
  disconnecting,
  syncing,
  syncStats,
  recentEventsCount,
  syncConflicts,
  resolvingConflictId,
  emailSync,
  syncingGmail,
  disconnectingGmail,
  syncingOutlook,
  disconnectingOutlook,
  onConnect,
  onDisconnect,
  onSync,
  onShowSyncActivity,
  onResolveConflict,
  onSyncGmail,
  onDisconnectGmail,
  onSyncOutlook,
  onDisconnectOutlook,
}: {
  isConnected: boolean;
  connection: StorageConnection | null;
  connecting: boolean;
  disconnecting: boolean;
  syncing: boolean;
  syncStats: { synced: number; failed: number; pending: number };
  recentEventsCount: number;
  syncConflicts: SyncConflictItem[];
  resolvingConflictId: string | null;
  emailSync?: SettingsEmailSyncState;
  syncingGmail: boolean;
  disconnectingGmail: boolean;
  syncingOutlook: boolean;
  disconnectingOutlook: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onSync: () => void;
  onShowSyncActivity: () => void;
  onResolveConflict: (docId: string, resolution: "drive" | "vaulty") => void;
  onSyncGmail: () => void;
  onDisconnectGmail: () => void;
  onSyncOutlook: () => void;
  onDisconnectOutlook: () => void;
}) {
  const { t, formatDate, formatDateTime } = useTranslation();

  return (
    <>
      <SettingsSection
        id="storage"
        icon={<Cloud className="h-4 w-4" />}
        title={t(K.settings.drive.storageTitle)}
        description={t(K.settings.drive.storageDesc)}
        badge={
          <Badge variant={isConnected ? "success" : "default"}>
            <div
              className={`h-1.5 w-1.5 rounded-full ${isConnected ? "bg-success" : "bg-text-muted"}`}
            />
            {isConnected ? t(K.settings.drive.connected) : t(K.settings.drive.disconnected)}
          </Badge>
        }
      >
        {isConnected && connection ? (
          <div className="space-y-4">
            <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted">
              <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <span className="text-text-muted">{t(K.settings.drive.rootFolder)}</span>
                <span className="truncate font-mono text-text-secondary">
                  {connection.rootFolderId || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <span className="text-text-muted">{t(K.settings.drive.docsFolder)}</span>
                <span className="truncate font-mono text-text-secondary">
                  {connection.docsFolderId || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <span className="text-text-muted">{t(K.settings.drive.lastSync)}</span>
                <span className="text-text-secondary">
                  {connection.lastSyncedAt
                    ? formatDateTime(connection.lastSyncedAt)
                    : t(K.settings.drive.never)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`https://drive.google.com/drive/folders/${connection.docsFolderId || connection.rootFolderId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary h-9 px-3.5 text-[13px]"
              >
                <ExternalLink className="h-4 w-4" />
                <span>{t(K.settings.drive.openDrive)}</span>
              </a>

              <Button variant="danger" onClick={onDisconnect} disabled={disconnecting}>
                {disconnecting ? (
                  <LoadingSpinner className="w-4 h-4" />
                ) : (
                  <Unplug className="w-4 h-4" />
                )}
                {disconnecting ? t(K.settings.drive.disconnecting) : t(K.settings.drive.disconnect)}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-text-secondary">
              {t(K.settings.drive.connectDescPre)}
            </p>
            <Button onClick={onConnect} disabled={connecting}>
              {connecting ? <LoadingSpinner className="w-4 h-4" /> : <Cloud className="w-4 h-4" />}
              {connecting ? t(K.settings.drive.connecting) : t(K.settings.drive.connectDrive)}
            </Button>
          </div>
        )}
      </SettingsSection>

      <SettingsSection
        id="sync-status"
        icon={<HardDrive className="h-4 w-4" />}
        title={t(K.settings.drive.syncTitle)}
        description={t(K.settings.drive.syncDesc)}
        badge={
          <Badge variant={isConnected ? "success" : "default"}>
            <div
              className={`h-1.5 w-1.5 rounded-full ${isConnected ? "bg-success" : "bg-text-muted"}`}
            />
            {isConnected ? t(K.settings.drive.connected) : t(K.settings.drive.disconnected)}
          </Badge>
        }
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <MetricTile
            label={t(K.settings.drive.synced)}
            value={syncStats.synced}
            tone="success"
            icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          />
          <MetricTile
            label={t(K.settings.drive.pending)}
            value={syncStats.pending}
            tone="warning"
            icon={<Clock className="h-3.5 w-3.5" />}
          />
          <MetricTile
            label={t(K.settings.drive.failed)}
            value={syncStats.failed}
            tone="danger"
            icon={<AlertTriangle className="h-3.5 w-3.5" />}
          />
          <MetricTile
            label={t(K.settings.drive.conflicts)}
            value={syncConflicts.length}
            tone="brand"
            icon={<ShieldCheck className="h-3.5 w-3.5" />}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={onSync} disabled={syncing || !isConnected}>
            {syncing ? <LoadingSpinner className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
            {syncing ? t(K.settings.drive.syncing) : t(K.settings.drive.syncNow)}
          </Button>
          <Button
            variant="secondary"
            onClick={onShowSyncActivity}
            disabled={recentEventsCount === 0}
          >
            <Clock className="w-4 h-4" />
            {t(K.settings.drive.viewActivity)}
          </Button>
        </div>

        {syncConflicts.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-medium text-text-muted">
              {syncConflicts.length === 1
                ? t(K.settings.drive.conflictsCountOne, {
                    n: syncConflicts.length,
                  })
                : t(K.settings.drive.conflictsCountMany, {
                    n: syncConflicts.length,
                  })}
            </p>
            {syncConflicts.map((doc) => {
              const isResolving = resolvingConflictId === doc.id;
              return (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/25 bg-warning-subtle/40 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-text-primary">{doc.name}</p>
                    <p className="mt-0.5 text-xs text-text-muted">
                      {doc.folder?.name ? `${doc.folder.name} • ` : ""}
                      {doc.conflictMeta.vaultyModified && doc.conflictMeta.driveModified
                        ? t(K.settings.drive.conflictVs, {
                            vaulty: formatDate(doc.conflictMeta.vaultyModified),
                            drive: formatDate(doc.conflictMeta.driveModified),
                          })
                        : doc.conflictDetectedAt
                          ? t(K.settings.drive.conflictDetected, {
                              date: formatDateTime(doc.conflictDetectedAt),
                            })
                          : t(K.settings.drive.conflictGeneric)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      variant="secondary"
                      disabled={isResolving}
                      onClick={() => onResolveConflict(doc.id, "drive")}
                    >
                      {isResolving ? (
                        <LoadingSpinner className="w-4 h-4" />
                      ) : (
                        <Cloud className="w-4 h-4" />
                      )}
                      {t(K.settings.drive.useDriveVersion)}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={isResolving}
                      onClick={() => onResolveConflict(doc.id, "vaulty")}
                    >
                      {isResolving ? (
                        <LoadingSpinner className="w-4 h-4" />
                      ) : (
                        <HardDrive className="w-4 h-4" />
                      )}
                      {t(K.settings.drive.useVaultyVersion)}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SettingsSection>

      {/* Gmail Sync Details */}
      <SettingsSection
        id="gmail-sync"
        icon={<Mail className="h-4 w-4" />}
        title={t(K.settings.drive.gmailTitle)}
        description={t(K.settings.drive.gmailDesc)}
        badge={
          <Badge variant={emailSync?.gmail?.status === "CONNECTED" ? "success" : "default"}>
            <div
              className={`h-1.5 w-1.5 rounded-full ${
                emailSync?.gmail?.status === "CONNECTED" ? "bg-success" : "bg-text-muted"
              }`}
            />
            {emailSync?.gmail?.status === "CONNECTED"
              ? t(K.settings.drive.connected)
              : t(K.settings.drive.disconnected)}
          </Badge>
        }
      >
        {emailSync?.gmail?.status === "CONNECTED" ? (
          <div className="space-y-4">
            <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted">
              <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <span className="text-text-muted">{t(K.settings.drive.connectedAccount)}</span>
                <span className="font-medium text-text-primary">
                  {emailSync.gmail.emailAddress}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <span className="text-text-muted">{t(K.settings.drive.lastSynced)}</span>
                <span className="text-text-secondary">
                  {emailSync.gmail.lastSyncedAt
                    ? formatDateTime(emailSync.gmail.lastSyncedAt)
                    : t(K.settings.drive.never)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={onSyncGmail} disabled={syncingGmail}>
                {syncingGmail ? (
                  <LoadingSpinner className="w-4 h-4 mr-1.5" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-1.5" />
                )}
                {syncingGmail ? t(K.settings.drive.syncing) : t(K.settings.drive.syncGmail)}
              </Button>

              <Button variant="secondary" onClick={onDisconnectGmail} disabled={disconnectingGmail}>
                <Unplug className="w-4 h-4 mr-1.5" />
                {t(K.settings.drive.disconnect)}
              </Button>

              <Link
                href="/connections/email-sync"
                className="btn btn-ghost text-xs text-brand hover:underline ml-auto"
              >
                {t(K.settings.drive.viewDiscoveries)}
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-text-muted leading-relaxed">
              {t(K.settings.drive.gmailConnectDesc)}
            </p>
            <a
              href="/api/integrations/gmail/connect"
              className="btn btn-primary inline-flex items-center gap-1.5"
            >
              <Mail className="w-4 h-4" />
              {t(K.settings.drive.connectGmail)}
            </a>
          </div>
        )}
      </SettingsSection>

      {/* Outlook Sync Details */}
      <SettingsSection
        id="outlook-sync"
        icon={<Mail className="h-4 w-4" />}
        title={t(K.settings.drive.outlookTitle)}
        description={t(K.settings.drive.outlookDesc)}
        badge={
          <Badge variant={emailSync?.outlook?.status === "CONNECTED" ? "success" : "default"}>
            <div
              className={`h-1.5 w-1.5 rounded-full ${
                emailSync?.outlook?.status === "CONNECTED" ? "bg-success" : "bg-text-muted"
              }`}
            />
            {emailSync?.outlook?.status === "CONNECTED"
              ? t(K.settings.drive.connected)
              : t(K.settings.drive.disconnected)}
          </Badge>
        }
      >
        {emailSync?.outlook?.status === "CONNECTED" ? (
          <div className="space-y-4">
            <div className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface-muted">
              <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <span className="text-text-muted">{t(K.settings.drive.connectedAccount)}</span>
                <span className="font-medium text-text-primary">
                  {emailSync.outlook.emailAddress}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
                <span className="text-text-muted">{t(K.settings.drive.lastSynced)}</span>
                <span className="text-text-secondary">
                  {emailSync.outlook.lastSyncedAt
                    ? formatDateTime(emailSync.outlook.lastSyncedAt)
                    : t(K.settings.drive.never)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={onSyncOutlook} disabled={syncingOutlook}>
                {syncingOutlook ? (
                  <LoadingSpinner className="w-4 h-4 mr-1.5" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-1.5" />
                )}
                {syncingOutlook ? t(K.settings.drive.syncing) : t(K.settings.drive.syncOutlook)}
              </Button>

              <Button
                variant="secondary"
                onClick={onDisconnectOutlook}
                disabled={disconnectingOutlook}
              >
                <Unplug className="w-4 h-4 mr-1.5" />
                {t(K.settings.drive.disconnect)}
              </Button>

              <Link
                href="/connections/email-sync"
                className="btn btn-ghost text-xs text-brand hover:underline ml-auto"
              >
                {t(K.settings.drive.viewDiscoveries)}
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-text-muted leading-relaxed">
              {t(K.settings.drive.outlookConnectDesc)}
            </p>
            <a
              href="/api/integrations/outlook/connect"
              className="btn btn-primary inline-flex items-center gap-1.5"
            >
              <Mail className="w-4 h-4" />
              {t(K.settings.drive.connectOutlook)}
            </a>
          </div>
        )}
      </SettingsSection>
    </>
  );
}
