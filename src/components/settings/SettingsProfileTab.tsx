"use client";

import {
  Bell,
  CheckCircle2,
  Download,
  Languages,
  Mail,
  Monitor,
  Moon,
  Shield,
  Smartphone,
  Sun,
} from "lucide-react";
import { useState } from "react";

import { SettingsSection } from "@/components/settings/SettingsPrimitives";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Switch } from "@/components/ui/Switch";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { K, localeKeys, locales, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { cn } from "@/lib/utils";
import type { User as UserType } from "@/types";

export function SettingsProfileTab({
  user,
  theme,
  resolvedTheme,
  setTheme,
  inAppAlerts,
  emailAlerts,
  savingPreferences,
  savePreferences,
  isDownloadingTakeout,
  onDownloadTakeout,
}: {
  user: UserType;
  theme: string | undefined;
  resolvedTheme: string | undefined;
  setTheme: (theme: string) => void;
  inAppAlerts: boolean;
  emailAlerts: boolean;
  savingPreferences: boolean;
  savePreferences: (email: boolean, inApp: boolean) => void;
  isDownloadingTakeout: boolean;
  onDownloadTakeout: () => void;
}) {
  const { locale, setLocale, t } = useTranslation();
  const browserTimezone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  })();
  const [timezone, setTimezone] = useState(user?.timezone || browserTimezone);
  const [savingTimezone, setSavingTimezone] = useState(false);

  const handleTimezoneChange = async (value: string) => {
    const previous = timezone;
    setTimezone(value);
    setSavingTimezone(true);
    try {
      const res = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ timezone: value || null }),
      });
      if (!res.ok) throw new Error("save failed");
    } catch {
      setTimezone(previous);
    } finally {
      setSavingTimezone(false);
    }
  };

  return (
    <>
      <SettingsSection
        id="identity"
        icon={<Shield className="h-4 w-4" />}
        title={t(K.settings.profile.identityTitle)}
        description={t(K.settings.profile.identityDesc)}
      >
        <div className="flex flex-col gap-4 rounded-lg border border-border-subtle bg-surface-muted p-4 sm:flex-row sm:items-center">
          <UserAvatar src={user?.image} name={user?.name} email={user?.email} size="xl" />
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-text-primary">
              {user?.name || t(K.settings.profile.standardUser)}
            </h3>
            <p className="truncate text-[13px] text-text-secondary">{user?.email}</p>
            <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-success">
              <CheckCircle2 className="h-3.5 w-3.5" /> {t(K.settings.profile.authenticated)}
            </span>
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        id="theme"
        icon={<Sun className="h-4 w-4" />}
        title={t(K.settings.profile.themeTitle)}
        description={t(K.settings.profile.themeDesc)}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => {
              setTheme("light");
              try {
                localStorage.setItem("theme", "light");
                document.documentElement.classList.remove("dark");
                document
                  .querySelector('meta[name="color-scheme"]')
                  ?.setAttribute("content", "light");
              } catch {}
            }}
            className={cn(
              "group flex flex-col gap-3 rounded-xl border p-3.5 text-left transition-[background-color,border-color] duration-150",
              theme === "light" || (!theme && resolvedTheme === "light")
                ? "border-brand bg-brand-subtle/35 ring-1 ring-brand/30"
                : "border-border-subtle bg-surface hover:border-border-strong",
            )}
          >
            <div className="flex h-14 w-full flex-col justify-between rounded-lg border border-[#e3e0d6] bg-[#f6f5f0] p-2">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#1e40af]" />
                <span className="h-1.5 w-10 rounded bg-[#18181b]/20" />
              </div>
              <div className="h-5 w-full rounded border border-[#e3e0d6] bg-[#ffffff]" />
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                <Sun className="h-3.5 w-3.5 text-warning" />
                {t(K.settings.profile.light)}
              </span>
              {(theme === "light" || (!theme && resolvedTheme === "light")) && (
                <CheckCircle2 className="h-3.5 w-3.5 text-brand" />
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setTheme("dark");
              try {
                localStorage.setItem("theme", "dark");
                document.documentElement.classList.add("dark");
                document
                  .querySelector('meta[name="color-scheme"]')
                  ?.setAttribute("content", "dark");
              } catch {}
            }}
            className={cn(
              "group flex flex-col gap-3 rounded-xl border p-3.5 text-left transition-[background-color,border-color] duration-150",
              theme === "dark"
                ? "border-brand bg-brand-subtle/35 ring-1 ring-brand/30"
                : "border-border-subtle bg-surface hover:border-border-strong",
            )}
          >
            <div className="flex h-14 w-full flex-col justify-between rounded-lg border border-[#242b38] bg-[#0b0e14] p-2">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#60a5fa]" />
                <span className="h-1.5 w-10 rounded bg-[#f4f4f5]/25" />
              </div>
              <div className="h-5 w-full rounded border border-[#242b38] bg-[#12161f]" />
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                <Moon className="h-3.5 w-3.5 text-brand" />
                {t(K.settings.profile.dark)}
              </span>
              {theme === "dark" && <CheckCircle2 className="h-3.5 w-3.5 text-brand" />}
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setTheme("system");
              try {
                localStorage.setItem("theme", "system");
                const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
                if (prefersDark) {
                  document.documentElement.classList.add("dark");
                } else {
                  document.documentElement.classList.remove("dark");
                }
                document
                  .querySelector('meta[name="color-scheme"]')
                  ?.setAttribute("content", "light dark");
              } catch {}
            }}
            className={cn(
              "group flex flex-col gap-3 rounded-xl border p-3.5 text-left transition-[background-color,border-color] duration-150",
              theme === "system"
                ? "border-brand bg-brand-subtle/35 ring-1 ring-brand/30"
                : "border-border-subtle bg-surface hover:border-border-strong",
            )}
          >
            <div className="grid h-14 w-full grid-cols-2 overflow-hidden rounded-lg border border-border-subtle">
              <div className="flex flex-col justify-between bg-[#f6f5f0] p-1.5">
                <span className="h-1.5 w-5 rounded bg-[#1e40af]" />
                <span className="h-4 w-full rounded bg-white" />
              </div>
              <div className="flex flex-col justify-between bg-[#0b0e14] p-1.5">
                <span className="h-1.5 w-5 rounded bg-[#60a5fa]" />
                <span className="h-4 w-full rounded bg-[#12161f]" />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                <Monitor className="h-3.5 w-3.5 text-text-secondary" />
                {t(K.settings.profile.system)}
              </span>
              {theme === "system" && <CheckCircle2 className="h-3.5 w-3.5 text-brand" />}
            </div>
          </button>
        </div>
      </SettingsSection>

      <SettingsSection
        id="language"
        icon={<Languages className="h-4 w-4" />}
        title={t(K.settings.language.title)}
        description={t(K.settings.language.description)}
      >
        <div className="space-y-3">
          <div>
            <Label htmlFor="display-language">{t(K.settings.language.label)}</Label>
            <select
              id="display-language"
              value={locale}
              onChange={(e) => setLocale(e.target.value as typeof locale)}
              className="mt-1.5 w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-text-primary transition-colors focus:border-brand focus:outline-none"
            >
              {localeKeys.map((key) => (
                <option key={key} value={key}>
                  {locales[key].nativeLabel}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-text-muted">{t(K.settings.language.helper)}</p>
          </div>
          <div>
            <Label htmlFor="user-timezone">{t(K.settings.language.timezoneLabel)}</Label>
            <input
              id="user-timezone"
              list="vaulty-timezones"
              value={timezone}
              onChange={(e) => void handleTimezoneChange(e.target.value)}
              disabled={savingTimezone}
              placeholder="e.g., Asia/Kolkata"
              className="mt-1.5 w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm text-text-primary transition-colors focus:border-brand focus:outline-none"
            />
            <datalist id="vaulty-timezones">
              {typeof Intl.supportedValuesOf === "function"
                ? Intl.supportedValuesOf("timeZone").map((tz) => <option key={tz} value={tz} />)
                : null}
            </datalist>
            <p className="mt-1.5 text-xs text-text-muted">
              {t(K.settings.language.timezoneHelper)}
            </p>
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        id="notifications"
        icon={<Bell className="h-4 w-4" />}
        title={t(K.settings.profile.notifTitle)}
        description={t(K.settings.profile.notifDesc)}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted p-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface text-text-muted">
                <Smartphone className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-text-primary">
                  {t(K.settings.profile.inAppTitle)}
                </p>
                <p className="text-[11px] text-text-muted">{t(K.settings.profile.inAppDesc)}</p>
              </div>
            </div>
            <Switch
              checked={inAppAlerts}
              onChange={(checked) => savePreferences(emailAlerts, checked)}
              disabled={savingPreferences}
              aria-label={t(K.settings.profile.inAppTitle)}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-surface-muted p-3.5">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface text-text-muted">
                <Mail className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-text-primary">
                  {t(K.settings.profile.emailTitle)}
                </p>
                <p className="text-[11px] text-text-muted">
                  {t(K.settings.profile.emailDesc, { email: user.email ?? "" })}
                </p>
              </div>
            </div>
            <Switch
              checked={emailAlerts}
              onChange={(checked) => savePreferences(checked, inAppAlerts)}
              disabled={savingPreferences}
              aria-label={t(K.settings.profile.emailTitle)}
            />
          </div>
        </div>
      </SettingsSection>

      <SettingsSection
        id="takeout"
        icon={<Download className="h-4 w-4" />}
        title={t(K.settings.profile.takeoutTitle)}
        description={t(K.settings.profile.takeoutDesc)}
      >
        <div className="flex flex-col gap-4 rounded-lg border border-border-subtle bg-surface-muted p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-[13px] font-semibold text-text-primary">
              {t(K.settings.profile.takeoutItem)}
            </p>
            <p className="text-xs text-text-muted">{t(K.settings.profile.takeoutItemDesc)}</p>
          </div>
          <Button onClick={onDownloadTakeout} disabled={isDownloadingTakeout} className="shrink-0">
            {isDownloadingTakeout ? (
              <LoadingSpinner className="w-4 h-4 mr-2" />
            ) : (
              <Download className="w-4 h-4 mr-2" />
            )}
            {isDownloadingTakeout
              ? t(K.settings.profile.exporting)
              : t(K.settings.profile.exportAll)}
          </Button>
        </div>
      </SettingsSection>
    </>
  );
}
