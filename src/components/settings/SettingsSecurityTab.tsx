"use client";

import { Activity, KeyRound, ShieldCheck, Trash2 } from "lucide-react";

import { MasterPasswordManager } from "@/components/settings/MasterPasswordManager";
import { PdfPasswordSettings } from "@/components/settings/PdfPasswordSettings";
import {
  SettingsSection,
  type SettingsSecurityEvent,
} from "@/components/settings/SettingsPrimitives";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Switch";
import { K, useTranslation } from "@/i18n";

export function SettingsSecurityTab({
  appLockEnabled,
  appLockHasPin,
  appLockHasPasskey,
  hasVault,
  revokingSessions,
  securityEvents,
  onAppLockToggle,
  onOpenPinModal,
  onClearPin,
  onClearPasskey,
  onClearAllAppLock,
  onRevokeSessions,
}: {
  appLockEnabled: boolean;
  appLockHasPin: boolean;
  appLockHasPasskey: boolean;
  hasVault: boolean;
  revokingSessions: boolean;
  securityEvents: SettingsSecurityEvent[];
  onAppLockToggle: (next: boolean) => void;
  onOpenPinModal: () => void;
  onClearPin: () => void;
  onClearPasskey: () => void;
  onClearAllAppLock: () => void;
  onRevokeSessions: () => void;
}) {
  const { t, formatDateTime } = useTranslation();

  return (
    <>
      <SettingsSection
        id="app-lock"
        icon={<ShieldCheck className="h-4 w-4" />}
        title={t(K.settings.security.appLockTitle)}
        description={t(K.settings.security.appLockDesc)}
        badge={
          <Badge variant={appLockEnabled ? "success" : "default"}>
            {appLockEnabled ? t(K.settings.security.enabled) : t(K.settings.security.disabled)}
          </Badge>
        }
      >
        <div className="flex flex-col gap-4 rounded-lg border border-border-subtle bg-surface-muted p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-text-primary">
              {t(K.settings.security.appLockBodyTitle)}
            </p>
            <p className="mt-0.5 max-w-lg text-xs text-text-muted">
              {t(K.settings.security.appLockBodyDesc)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge variant={appLockHasPin ? "success" : "default"}>
                {appLockHasPin ? t(K.settings.security.pinSet) : t(K.settings.security.pinNotSet)}
              </Badge>
              <Badge variant={appLockHasPasskey ? "success" : "default"}>
                {appLockHasPasskey
                  ? t(K.settings.security.passkeySet)
                  : t(K.settings.security.passkeyNotSet)}
              </Badge>
            </div>
          </div>
          <Switch
            checked={appLockEnabled}
            onChange={onAppLockToggle}
            aria-label={t(K.settings.security.toggleAria)}
          />
        </div>

        {/* App lock credential management and cleanup */}
        <div className="mt-3 flex flex-wrap items-center gap-2 pt-2">
          <Button
            size="sm"
            variant={appLockHasPin ? "secondary" : "primary"}
            onClick={onOpenPinModal}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {appLockHasPin ? t(K.settings.security.changePin) : t(K.settings.security.setPin)}
          </Button>
          {appLockHasPin && (
            <Button
              size="sm"
              variant="ghost"
              className="text-danger hover:bg-danger/10 hover:text-danger"
              onClick={onClearPin}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t(K.settings.security.removePin)}
            </Button>
          )}
          {appLockHasPasskey && (
            <Button
              size="sm"
              variant="ghost"
              className="text-danger hover:bg-danger/10 hover:text-danger"
              onClick={onClearPasskey}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t(K.settings.security.removePasskey)}
            </Button>
          )}
          {(appLockHasPin || appLockHasPasskey) && (
            <Button
              size="sm"
              variant="ghost"
              className="text-danger hover:bg-danger-subtle hover:text-danger font-medium ml-auto"
              onClick={onClearAllAppLock}
            >
              {t(K.settings.security.resetAll)}
            </Button>
          )}
        </div>
      </SettingsSection>

      <SettingsSection
        id="master-password"
        icon={<KeyRound className="h-4 w-4" />}
        title={t(K.settings.security.masterPasswordTitle)}
        description={t(K.settings.security.masterPasswordDesc)}
        badge={
          <Badge variant={hasVault ? "success" : "default"}>
            {hasVault ? t(K.settings.security.configured) : t(K.settings.security.notSetUp)}
          </Badge>
        }
      >
        <MasterPasswordManager hasVault={hasVault} />
      </SettingsSection>

      <SettingsSection
        id="pdf-passwords"
        icon={<KeyRound className="h-4 w-4" />}
        title={t(K.settings.security.pdfTitle)}
        description={t(K.settings.security.pdfDesc)}
      >
        <PdfPasswordSettings />
      </SettingsSection>

      <SettingsSection
        id="sessions"
        icon={<ShieldCheck className="h-4 w-4" />}
        title={t(K.settings.security.sessionsTitle)}
        description={t(K.settings.security.sessionsDesc)}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-text-secondary">{t(K.settings.security.sessionsBody)}</p>
          <Button variant="secondary" onClick={onRevokeSessions} disabled={revokingSessions}>
            {revokingSessions ? t(K.settings.security.revoking) : t(K.settings.security.signOutAll)}
          </Button>
        </div>
      </SettingsSection>

      <SettingsSection
        id="security-activity"
        icon={<Activity className="h-4 w-4" />}
        title={t(K.settings.security.activityTitle)}
        description={t(K.settings.security.activityDesc)}
      >
        {securityEvents.length ? (
          <div className="divide-y divide-border-subtle">
            {securityEvents.map((event) => (
              <div
                key={`${event.source}-${event.id}`}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-text-primary">
                    {event.action.replaceAll("_", " ").toLowerCase()}
                  </p>
                  <p className="text-xs text-text-muted">
                    {event.source === "CREDENTIALS"
                      ? t(K.settings.security.credentialVault)
                      : t(K.settings.security.account)}
                  </p>
                </div>
                <time className="shrink-0 text-xs text-text-muted">
                  {formatDateTime(event.createdAt)}
                </time>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-text-muted">{t(K.settings.security.noActivity)}</p>
        )}
      </SettingsSection>
    </>
  );
}
