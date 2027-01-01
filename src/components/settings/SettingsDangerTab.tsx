"use client";

import { AlertOctagon, AlertTriangle, Trash2 } from "lucide-react";

import { SettingsSection } from "@/components/settings/SettingsPrimitives";
import { Button } from "@/components/ui/Button";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { K, useTranslation } from "@/i18n";

export function SettingsDangerTab({
  deletingDriveDocs,
  cleaningAi,
  deletingAccount,
  onOpenDeleteDriveDocs,
  onOpenCleaningAi,
  onOpenDeleteAccount,
}: {
  deletingDriveDocs: boolean;
  cleaningAi: boolean;
  deletingAccount: boolean;
  onOpenDeleteDriveDocs: () => void;
  onOpenCleaningAi: () => void;
  onOpenDeleteAccount: () => void;
}) {
  const { t } = useTranslation();

  return (
    <SettingsSection
      id="danger-zone"
      icon={<AlertOctagon className="h-4 w-4" />}
      title={t(K.settings.danger.title)}
      description={t(K.settings.danger.desc)}
      className="border-danger/30"
      tone="danger"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="danger" onClick={onOpenDeleteDriveDocs} disabled={deletingDriveDocs}>
          {deletingDriveDocs ? (
            <LoadingSpinner className="w-4 h-4" />
          ) : (
            <Trash2 className="w-4 h-4" />
          )}
          {t(K.settings.danger.deleteDriveDocs)}
        </Button>
        <Button variant="danger" onClick={onOpenCleaningAi} disabled={cleaningAi}>
          {cleaningAi ? <LoadingSpinner className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
          {t(K.settings.danger.cleanAi)}
        </Button>
        <Button variant="danger" onClick={onOpenDeleteAccount} disabled={deletingAccount}>
          {deletingAccount ? (
            <LoadingSpinner className="w-4 h-4" />
          ) : (
            <AlertTriangle className="w-4 h-4" />
          )}
          {t(K.settings.danger.deleteAccount)}
        </Button>
      </div>
    </SettingsSection>
  );
}
