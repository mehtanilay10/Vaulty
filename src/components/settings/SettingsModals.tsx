"use client";

import {
  Activity,
  AlertOctagon,
  Clock,
  Download,
  Edit3,
  FileText,
  Folder,
  Import,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { K, useTranslation } from "@/i18n";
import type { AiProcessingWithDocument, SyncEventWithDocument } from "@/types";

function getOperationIcon(operation: string) {
  switch (operation) {
    case "UPLOAD":
      return <FileText className="w-4 h-4" />;
    case "DOWNLOAD":
      return <Download className="w-4 h-4" />;
    case "UPDATE":
    case "RENAME":
      return <Edit3 className="w-4 h-4" />;
    case "MOVE":
      return <Folder className="w-4 h-4" />;
    case "DELETE":
      return <Trash2 className="w-4 h-4" />;
    case "IMPORT":
      return <Import className="w-4 h-4" />;
    default:
      return <Activity className="w-4 h-4" />;
  }
}

export function SettingsModals({
  showSyncActivity,
  onCloseSyncActivity,
  recentEvents,
  showAiActivity,
  onCloseAiActivity,
  recentAiProcessing,
  showDeleteAccountModal,
  onCloseDeleteAccountModal,
  deletingAccount,
  onDeleteAccount,
  showDeleteDriveDocsModal,
  onCloseDeleteDriveDocsModal,
  deletingDriveDocs,
  onDeleteDriveDocs,
  showCleaningAiModal,
  onCloseCleaningAiModal,
  cleaningAi,
  onCleanupAi,
  showLockVerify,
  onCloseLockVerify,
  verifyError,
  appLockHasPin,
  appLockHasPasskey,
  verifyPinValue,
  onVerifyPinChange,
  verifyingLock,
  onConfirmDisableWithPin,
  onConfirmDisableWithPasskey,
  showPinModal,
  onClosePinModal,
  pinError,
  newPin,
  onNewPinChange,
  confirmPin,
  onConfirmPinChange,
  savingPin,
  onSavePin,
}: {
  showSyncActivity: boolean;
  onCloseSyncActivity: () => void;
  recentEvents: SyncEventWithDocument[];
  showAiActivity: boolean;
  onCloseAiActivity: () => void;
  recentAiProcessing: AiProcessingWithDocument[];
  showDeleteAccountModal: boolean;
  onCloseDeleteAccountModal: () => void;
  deletingAccount: boolean;
  onDeleteAccount: () => void;
  showDeleteDriveDocsModal: boolean;
  onCloseDeleteDriveDocsModal: () => void;
  deletingDriveDocs: boolean;
  onDeleteDriveDocs: () => void;
  showCleaningAiModal: boolean;
  onCloseCleaningAiModal: () => void;
  cleaningAi: boolean;
  onCleanupAi: () => void;
  showLockVerify: boolean;
  onCloseLockVerify: () => void;
  verifyError: string | null;
  appLockHasPin: boolean;
  appLockHasPasskey: boolean;
  verifyPinValue: string;
  onVerifyPinChange: (value: string) => void;
  verifyingLock: boolean;
  onConfirmDisableWithPin: () => void;
  onConfirmDisableWithPasskey: () => void;
  showPinModal: boolean;
  onClosePinModal: () => void;
  pinError: string | null;
  newPin: string;
  onNewPinChange: (value: string) => void;
  confirmPin: string;
  onConfirmPinChange: (value: string) => void;
  savingPin: boolean;
  onSavePin: (e: React.FormEvent) => void;
}) {
  const { t, formatDateTime } = useTranslation();

  const getOperationLabel = (operation: string) => {
    const labels: Record<string, string> = {
      UPLOAD: t(K.settings.ops.UPLOAD),
      DOWNLOAD: t(K.settings.ops.DOWNLOAD),
      UPDATE: t(K.settings.ops.UPDATE),
      RENAME: t(K.settings.ops.RENAME),
      MOVE: t(K.settings.ops.MOVE),
      DELETE: t(K.settings.ops.DELETE),
      IMPORT: t(K.settings.ops.IMPORT),
      CONFLICT: t(K.settings.ops.CONFLICT),
    };
    return labels[operation] || operation;
  };

  return (
    <>
      {showSyncActivity && (
        <Blade
          open={showSyncActivity}
          onClose={onCloseSyncActivity}
          title={t(K.settings.blades.syncTitle)}
          description={t(K.settings.blades.syncDesc)}
          icon={<Activity className="h-4 w-4" />}
          size="md"
        >
          <div className="space-y-2">
            {recentEvents.length === 0 ? (
              <EmptyState
                icon={<Clock className="w-10 h-10" />}
                title={t(K.settings.blades.noSync)}
              />
            ) : (
              recentEvents.map((event) => (
                <div
                  key={event.id}
                  className="p-4 rounded-lg bg-surface-muted border border-border-subtle flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-lg ${event.status === "SUCCESS" ? "bg-success-subtle text-success" : event.status === "FAILED" ? "bg-danger-subtle text-danger" : "bg-warning-subtle text-warning"}`}
                    >
                      {getOperationIcon(event.operation)}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-text-primary truncate max-w-xs">
                        {event.document?.name || event.folder?.name || t(K.settings.blades.unknown)}
                      </p>
                      <p className="text-xs text-text-muted">
                        {getOperationLabel(event.operation)} • {formatDateTime(event.createdAt)}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={
                      event.status === "SUCCESS"
                        ? "success"
                        : event.status === "FAILED"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {event.status}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </Blade>
      )}

      {showAiActivity && (
        <Blade
          open={showAiActivity}
          onClose={onCloseAiActivity}
          title={t(K.settings.blades.aiTitle)}
          description={t(K.settings.blades.aiDesc)}
          icon={<Sparkles className="h-4 w-4" strokeWidth={1.5} />}
          size="md"
        >
          <div className="space-y-2">
            {recentAiProcessing.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="w-10 h-10" strokeWidth={1.5} />}
                title={t(K.settings.blades.noAi)}
              />
            ) : (
              recentAiProcessing.map((record) => (
                <div
                  key={record.id}
                  className="p-4 rounded-lg bg-surface-muted border border-border-subtle flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-4">
                    <p className="text-sm font-semibold text-text-primary truncate max-w-xs">
                      {record.document?.name || t(K.settings.blades.unknownDoc)}
                    </p>
                    <Badge
                      variant={
                        record.status === "COMPLETED"
                          ? "success"
                          : record.status === "FAILED"
                            ? "danger"
                            : record.status === "PROCESSING"
                              ? "warning"
                              : "info"
                      }
                    >
                      {record.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-text-muted">
                    {formatDateTime(record.createdAt)}
                    {record.processedAt &&
                      ` • ${t(K.settings.blades.completedAt, {
                        date: formatDateTime(record.processedAt),
                      })}`}
                  </p>
                  {record.errorMessage && (
                    <p className="text-xs text-danger bg-danger-subtle/50 p-2 rounded border border-danger/20">
                      {record.errorMessage}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </Blade>
      )}

      {showDeleteAccountModal && (
        <Blade
          open={showDeleteAccountModal}
          onClose={onCloseDeleteAccountModal}
          title={t(K.settings.blades.deleteAccountTitle)}
          description={t(K.settings.blades.deleteAccountDesc)}
          icon={<AlertOctagon className="h-4 w-4" />}
          size="md"
          footer={
            <>
              <Button
                variant="secondary"
                onClick={onCloseDeleteAccountModal}
                disabled={deletingAccount}
              >
                <X className="w-4 h-4" />
                {t(K.settings.blades.cancel)}
              </Button>
              <Button variant="danger" onClick={onDeleteAccount} disabled={deletingAccount}>
                {deletingAccount ? (
                  <LoadingSpinner className="w-4 h-4" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                {t(K.settings.blades.deleteEverything)}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">{t(K.settings.blades.deleteAccountBody)}</p>
            <ul className="text-xs text-text-secondary list-disc list-inside space-y-1">
              <li>{t(K.settings.blades.delItem1)}</li>
              <li>{t(K.settings.blades.delItem2)}</li>
              <li>{t(K.settings.blades.delItem3)}</li>
              <li>{t(K.settings.blades.delItem4)}</li>
              <li>{t(K.settings.blades.delItem5)}</li>
            </ul>
            <Alert variant="info">
              {t(K.settings.blades.driveNotAffectedPre)}{" "}
              <strong>{t(K.settings.blades.driveNotAffectedStrong)}</strong>{" "}
              {t(K.settings.blades.driveNotAffectedPost)}
            </Alert>
          </div>
        </Blade>
      )}

      {showDeleteDriveDocsModal && (
        <Blade
          open={showDeleteDriveDocsModal}
          onClose={onCloseDeleteDriveDocsModal}
          title={t(K.settings.blades.deleteDriveTitle)}
          description={t(K.settings.blades.deleteDriveDesc)}
          icon={<AlertOctagon className="h-4 w-4" />}
          size="md"
          footer={
            <>
              <Button
                variant="secondary"
                onClick={onCloseDeleteDriveDocsModal}
                disabled={deletingDriveDocs}
              >
                <X className="w-4 h-4" />
                {t(K.settings.blades.cancel)}
              </Button>
              <Button variant="danger" onClick={onDeleteDriveDocs} disabled={deletingDriveDocs}>
                {deletingDriveDocs ? (
                  <LoadingSpinner className="w-4 h-4" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                {t(K.settings.blades.deleteDriveConfirm)}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">
              {t(K.settings.blades.deleteDriveBodyPre)}{" "}
              <strong>{t(K.settings.blades.deleteDriveBodyStrong)}</strong>{" "}
              {t(K.settings.blades.deleteDriveBodyPost)}
            </p>
            <ul className="text-xs text-text-secondary list-disc list-inside space-y-1">
              <li>{t(K.settings.blades.ddItem1)}</li>
              <li>{t(K.settings.blades.ddItem2)}</li>
              <li>{t(K.settings.blades.ddItem3)}</li>
            </ul>
            <Alert variant="warning">{t(K.settings.blades.ddWarning)}</Alert>
          </div>
        </Blade>
      )}

      {showCleaningAiModal && (
        <Blade
          open={showCleaningAiModal}
          onClose={onCloseCleaningAiModal}
          title={t(K.settings.blades.cleanAiTitle)}
          description={t(K.settings.blades.cleanAiDesc)}
          icon={<AlertOctagon className="h-4 w-4" />}
          size="md"
          footer={
            <>
              <Button variant="secondary" onClick={onCloseCleaningAiModal} disabled={cleaningAi}>
                <X className="w-4 h-4" />
                {t(K.settings.blades.cancel)}
              </Button>
              <Button variant="danger" onClick={onCleanupAi} disabled={cleaningAi}>
                {cleaningAi ? (
                  <LoadingSpinner className="w-4 h-4" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                {t(K.settings.blades.cleanAiConfirm)}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">
              {t(K.settings.blades.cleanAiBodyPre)}{" "}
              <strong>{t(K.settings.blades.cleanAiBodyStrong)}</strong>{" "}
              {t(K.settings.blades.cleanAiBodyPost)}
            </p>
            <ul className="text-xs text-text-secondary list-disc list-inside space-y-1">
              <li>{t(K.settings.blades.caItem1)}</li>
              <li>{t(K.settings.blades.caItem2)}</li>
            </ul>
            <Alert variant="warning">{t(K.settings.blades.caWarning)}</Alert>
          </div>
        </Blade>
      )}

      <Blade
        open={showLockVerify}
        onClose={onCloseLockVerify}
        title={t(K.settings.blades.lockVerifyTitle)}
        description={t(K.settings.blades.lockVerifyDesc)}
        icon={<ShieldCheck className="h-4 w-4" />}
        size="sm"
        footer={
          <Button variant="ghost" onClick={onCloseLockVerify}>
            {t(K.settings.blades.cancel)}
          </Button>
        }
      >
        <div className="space-y-4">
          {verifyError && <Alert variant="danger">{verifyError}</Alert>}
          {appLockHasPin && (
            <div className="space-y-2">
              <Label>{t(K.settings.blades.enterPin)}</Label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={verifyPinValue}
                onChange={(e) => onVerifyPinChange(e.target.value.replace(/[^0-9]/g, ""))}
                placeholder="••••"
              />
              <Button
                variant="primary"
                className="w-full"
                disabled={verifyingLock}
                onClick={onConfirmDisableWithPin}
              >
                {verifyingLock ? t(K.settings.blades.verifying) : t(K.settings.blades.verifyPin)}
              </Button>
            </div>
          )}
          {appLockHasPasskey && (
            <Button
              variant="secondary"
              className="w-full"
              disabled={verifyingLock}
              onClick={onConfirmDisableWithPasskey}
            >
              {verifyingLock ? t(K.settings.blades.verifying) : t(K.settings.blades.verifyPasskey)}
            </Button>
          )}
        </div>
      </Blade>

      <Blade
        open={showPinModal}
        onClose={onClosePinModal}
        title={
          appLockHasPin ? t(K.settings.blades.pinModalChange) : t(K.settings.blades.pinModalSet)
        }
        description={t(K.settings.blades.pinModalDesc)}
        icon={<ShieldCheck className="h-4 w-4" />}
        size="sm"
        footer={
          <Button variant="ghost" onClick={onClosePinModal}>
            {t(K.settings.blades.cancel)}
          </Button>
        }
      >
        <form onSubmit={onSavePin} className="space-y-4">
          {pinError && <Alert variant="danger">{pinError}</Alert>}
          <div className="space-y-2">
            <Label htmlFor="settings-applock-pin">{t(K.settings.blades.pinLabel)}</Label>
            <Input
              id="settings-applock-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => onNewPinChange(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="••••"
              autoFocus
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-confirm-pin">{t(K.settings.blades.confirmPinLabel)}</Label>
            <Input
              id="settings-confirm-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={confirmPin}
              onChange={(e) => onConfirmPinChange(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="••••"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={savingPin || newPin.length !== 4 || confirmPin.length !== 4}
          >
            {savingPin ? t(K.settings.blades.savingSyncing) : t(K.settings.blades.savePin)}
          </Button>
        </form>
      </Blade>
    </>
  );
}
