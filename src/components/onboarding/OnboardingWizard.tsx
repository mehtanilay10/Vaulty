"use client";

import {
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileText,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

import { useAppLock } from "@/components/app-lock/AppLockProvider";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { K, useTranslation } from "@/i18n";
import {
  deriveKey,
  generateSalt,
  masterPasswordRuleKeys,
  validateMasterPassword,
} from "@/lib/crypto";
import { csrfHeaders } from "@/lib/csrf-client";
import { getStoredPinHash, storeWrappedVaultKey, wrapCryptoKey } from "@/lib/key-wrap";
import { cn } from "@/lib/utils";

interface OnboardingWizardProps {
  userName?: string | null;
  userEmail?: string | null;
  hasVault: boolean;
  hasAppLockPin: boolean;
  initialDriveConnected: boolean;
  driveConnectError?: string | null;
  hasEmailSync: boolean;
  initialInboundEmail?: string | null;
  initialInboundEnabled?: boolean;
  documentCount: number;
  accountCount: number;
}

const STEPS = [{ id: "welcome" }, { id: "vault" }, { id: "appLock" }, { id: "finish" }] as const;

const PASSKEY_STORAGE_KEY = "vaulty_app_lock_passkey_id";

export function OnboardingWizard({
  userName,
  userEmail,
  hasVault: initialHasVault,
  hasAppLockPin,
  initialDriveConnected,
  driveConnectError,
  hasEmailSync,
  initialInboundEmail = null,
  initialInboundEnabled = false,
  documentCount,
  accountCount,
}: OnboardingWizardProps) {
  const router = useRouter();
  const { update: updateSession } = useSession();
  const appLock = useAppLock();
  const { t } = useTranslation();

  const [stepIndex, setStepIndex] = useState(0);
  const stepRestored = useRef(false);
  const [hasVault, setHasVault] = useState(initialHasVault);
  const driveConnected = initialDriveConnected;
  const [passkeyRegistered, setPasskeyRegistered] = useState(false);
  const storedLocalPasskey = useSyncExternalStore(
    emptySubscribe,
    () => !!localStorage.getItem(PASSKEY_STORAGE_KEY),
    () => false,
  );
  const hasLocalPasskey = passkeyRegistered || storedLocalPasskey;

  const [masterPassword, setMasterPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [vaultErrors, setVaultErrors] = useState<string[]>([]);
  const [vaultSubmitting, setVaultSubmitting] = useState(false);
  const [inboundEmail, setInboundEmail] = useState<string | null>(initialInboundEmail);
  const [inboundEnabled, setInboundEnabled] = useState(initialInboundEnabled);
  const [inboundLoading, setInboundLoading] = useState(false);
  const [inboundCopied, setInboundCopied] = useState(false);

  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [appLockMethod, setAppLockMethod] = useState<"pin" | "passkey" | null>(null);
  const [appLockDone, setAppLockDone] = useState(false);
  const [appLockError, setAppLockError] = useState("");
  const [appLockSubmitting, setAppLockSubmitting] = useState(false);

  const [driveConnecting, setDriveConnecting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState("");

  // The derived vault KEK is kept in memory only so it can be wrapped for
  // App Lock convenience unlock right after the user sets a PIN.
  const vaultKeyRef = useRef<CryptoKey | null>(null);

  // Survive full-page redirects (e.g. Google Drive OAuth) mid-wizard.
  useEffect(() => {
    if (stepRestored.current) return;
    stepRestored.current = true;
    const stored = Number(sessionStorage.getItem("vaulty_onboarding_step"));
    if (Number.isInteger(stored) && stored > 0 && stored < STEPS.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore step from sessionStorage after hydration
      setStepIndex(stored);
    }
  }, []);

  useEffect(() => {
    sessionStorage.setItem("vaulty_onboarding_step", String(stepIndex));
  }, [stepIndex]);

  const appLockAlreadyConfigured =
    hasAppLockPin || hasLocalPasskey || appLockDone || appLock.hasPin;

  const goNext = () => setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  const goBack = () => setStepIndex((i) => Math.max(i - 1, 0));

  const completeOnboarding = async () => {
    setFinishing(true);
    setFinishError("");
    try {
      const res = await fetch("/api/user/onboarding", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ completed: true }),
      });
      if (!res.ok) throw new Error(t(K.onboarding.finish.failedFinish));
      await updateSession({ onboardingCompleted: true }).catch(() => {});
      sessionStorage.removeItem("vaulty_onboarding_step");
      router.push("/dashboard");
      router.refresh();
    } catch {
      setFinishError(t(K.onboarding.finish.finishError));
      setFinishing(false);
    }
  };

  const handleVaultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultErrors([]);

    const validation = validateMasterPassword(masterPassword);
    if (!validation.isValid) {
      setVaultErrors(
        masterPasswordRuleKeys(masterPassword).map((key) => t(`common.passwordRules.${key}`)),
      );
      return;
    }
    if (masterPassword !== confirmPassword) {
      setVaultErrors([t(K.onboarding.vault.passwordsDoNotMatch)]);
      return;
    }

    setVaultSubmitting(true);
    try {
      const salt = await generateSalt();
      const res = await fetch("/api/passwords/setup", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ masterPassword, encryptionSalt: salt }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || t(K.onboarding.vault.failedCreate));
      }
      vaultKeyRef.current = await deriveKey(masterPassword, salt);
      setHasVault(true);
      goNext();
    } catch (error) {
      setVaultErrors([error instanceof Error ? error.message : t(K.onboarding.vault.failedCreate)]);
    } finally {
      setVaultSubmitting(false);
    }
  };

  const wrapVaultKeyForPin = async () => {
    const key = vaultKeyRef.current;
    const pinHash = getStoredPinHash();
    if (!key || !pinHash) return;
    try {
      const wrapped = await wrapCryptoKey(pinHash, key);
      storeWrappedVaultKey(wrapped);
      await fetch("/api/user/app-lock", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ wrappedKey: wrapped }),
      }).catch(() => {});
    } catch (err) {
      console.error("Failed to wrap vault key for App Lock:", err);
    }
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAppLockError("");

    if (!/^\d{4}$/.test(pin)) {
      setAppLockError(t(K.onboarding.appLock.pinDigitsError));
      return;
    }
    if (pin !== pinConfirm) {
      setAppLockError(t(K.onboarding.appLock.pinsDoNotMatch));
      return;
    }

    setAppLockSubmitting(true);
    try {
      await appLock.setupPin(pin);
      await wrapVaultKeyForPin();
      setAppLockDone(true);
      goNext();
    } catch (error) {
      setAppLockError(
        error instanceof Error ? error.message : t(K.onboarding.appLock.failedSetPin),
      );
    } finally {
      setAppLockSubmitting(false);
    }
  };

  const handlePasskeySetup = async () => {
    setAppLockError("");
    setAppLockSubmitting(true);
    try {
      await appLock.setupWebAuthn();
      setPasskeyRegistered(true);
      setAppLockDone(true);
      goNext();
    } catch (error) {
      setAppLockError(
        error instanceof Error ? error.message : t(K.onboarding.appLock.failedPasskey),
      );
    } finally {
      setAppLockSubmitting(false);
    }
  };

  const handleDriveConnect = async () => {
    setDriveConnecting(true);
    try {
      const res = await fetch("/api/integrations/google-drive/connect");
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.authUrl) throw new Error("Failed to start Drive connection");
      window.location.href = data.authUrl;
    } catch {
      setDriveConnecting(false);
    }
  };

  const firstName = (userName || userEmail || t(K.onboarding.welcome.guest)).split(" ")[0];
  const currentStep = STEPS[stepIndex];

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-xl">
        {/* Progress */}
        <div className="mb-8 flex items-center gap-2">
          {STEPS.map((s, i) => (
            <div key={s.id} className="flex flex-1 flex-col gap-1.5">
              <div
                className={cn(
                  "h-1 rounded-full transition-colors",
                  i <= stepIndex ? "bg-brand" : "bg-surface-muted",
                )}
              />
              <span
                className={cn(
                  "text-[10.5px] font-medium",
                  i === stepIndex ? "text-text-primary" : "text-text-muted",
                )}
              >
                {t(`onboarding.steps.${s.id}`)}
              </span>
            </div>
          ))}
        </div>

        <div className="card p-6 sm:p-8">
          {/* Step: Welcome */}
          {currentStep.id === "welcome" && (
            <div className="space-y-6 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-subtle text-brand">
                <Sparkles className="h-7 w-7" />
              </div>
              <div className="space-y-2">
                <h1 className="font-serif text-2xl font-semibold text-text-primary">
                  {firstName
                    ? t(K.onboarding.welcome.greeting, { name: firstName })
                    : t(K.onboarding.welcome.title)}
                </h1>
                <p className="mx-auto max-w-md text-sm leading-relaxed text-text-secondary">
                  {t(K.onboarding.welcome.subtitle)}
                </p>
              </div>
              <ul className="mx-auto max-w-sm space-y-2.5 text-left">
                {[
                  {
                    icon: FileText,
                    text: t(K.onboarding.welcome.points.documents),
                  },
                  {
                    icon: KeyRound,
                    text: t(K.onboarding.welcome.points.credentials),
                  },
                  { icon: Wallet, text: t(K.onboarding.welcome.points.wealth) },
                  { icon: Mail, text: t(K.onboarding.welcome.points.email) },
                ].map(({ icon: Icon, text }) => (
                  <li
                    key={text}
                    className="flex items-center gap-3 text-[13px] text-text-secondary"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-brand">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
              <Button className="w-full" onClick={goNext}>
                {t(K.onboarding.welcome.cta)}
                <ChevronRight className="h-4 w-4" />
              </Button>
              <button
                type="button"
                onClick={completeOnboarding}
                disabled={finishing}
                className="text-xs font-medium text-text-muted hover:text-text-primary"
              >
                {finishing ? t(K.onboarding.welcome.finishing) : t(K.onboarding.welcome.skip)}
              </button>
            </div>
          )}

          {/* Step: Master password */}
          {currentStep.id === "vault" && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-subtle text-brand">
                    <Lock className="h-4.5 w-4.5" />
                  </span>
                  <h2 className="font-serif text-xl font-semibold text-text-primary">
                    {t(K.onboarding.vault.title)}
                  </h2>
                </div>
                <p className="pl-11 text-[13px] leading-relaxed text-text-secondary">
                  {t(K.onboarding.vault.subtitle)}
                </p>
              </div>

              {hasVault ? (
                <div className="flex items-start gap-3 rounded-xl border border-success/25 bg-success-subtle/50 p-4">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <p className="text-[13px] text-text-secondary">
                    {t(K.onboarding.vault.alreadySetUp)}{" "}
                    <span className="font-medium text-text-primary">{t(K.nav.credentials)}</span>.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleVaultSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-master-password">
                      {t(K.onboarding.vault.masterPassword)}
                    </Label>
                    <div className="relative">
                      <Input
                        id="ob-master-password"
                        type={showPassword ? "text" : "password"}
                        value={masterPassword}
                        onChange={(e) => setMasterPassword(e.target.value)}
                        placeholder={t(K.onboarding.vault.passwordPlaceholder)}
                        className="pr-10"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-confirm-password">
                      {t(K.onboarding.vault.confirmPassword)}
                    </Label>
                    <div className="relative">
                      <Input
                        id="ob-confirm-password"
                        type={showConfirm ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={t(K.onboarding.vault.confirmPlaceholder)}
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm(!showConfirm)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                      >
                        {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {vaultErrors.length > 0 && (
                    <Alert variant="danger">
                      <ul className="list-inside list-disc space-y-1">
                        {vaultErrors.map((err) => (
                          <li key={err} className="text-xs">
                            {err}
                          </li>
                        ))}
                      </ul>
                    </Alert>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      onClick={goBack}
                      className="text-xs font-medium text-text-muted hover:text-text-primary"
                    >
                      {t(K.common.back)}
                    </button>
                    <Button type="submit" disabled={vaultSubmitting}>
                      {vaultSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      {vaultSubmitting
                        ? t(K.onboarding.vault.creating)
                        : t(K.onboarding.vault.create)}
                    </Button>
                  </div>
                </form>
              )}

              {hasVault && (
                <div className="flex justify-end">
                  <Button onClick={goNext}>
                    {t(K.onboarding.vault.continue)}
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Step: App Lock */}
          {currentStep.id === "appLock" && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-subtle text-brand">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </span>
                  <h2 className="font-serif text-xl font-semibold text-text-primary">
                    {t(K.onboarding.appLock.title)}
                  </h2>
                </div>
                <p className="pl-11 text-[13px] leading-relaxed text-text-secondary">
                  {t(K.onboarding.appLock.subtitle)}
                </p>
              </div>

              {appLockAlreadyConfigured ? (
                <div className="flex items-start gap-3 rounded-xl border border-success/25 bg-success-subtle/50 p-4">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <p className="text-[13px] text-text-secondary">
                    {t(K.onboarding.appLock.alreadySetUp)}{" "}
                    <span className="font-medium text-text-primary">Settings → Security</span>.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setAppLockMethod("pin")}
                      className={cn(
                        "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors",
                        appLockMethod === "pin"
                          ? "border-brand bg-brand-subtle/40"
                          : "border-border-subtle hover:border-border",
                      )}
                    >
                      <Smartphone className="h-5 w-5 text-brand" />
                      <span className="text-[13px] font-semibold text-text-primary">
                        {t(K.onboarding.appLock.pinOption)}
                      </span>
                      <span className="text-[11.5px] text-text-muted">
                        {t(K.onboarding.appLock.pinOptionHint)}
                      </span>
                    </button>
                    {appLock.isWebAuthnAvailable && (
                      <button
                        type="button"
                        onClick={() => setAppLockMethod("passkey")}
                        className={cn(
                          "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors",
                          appLockMethod === "passkey"
                            ? "border-brand bg-brand-subtle/40"
                            : "border-border-subtle hover:border-border",
                        )}
                      >
                        <KeyRound className="h-5 w-5 text-brand" />
                        <span className="text-[13px] font-semibold text-text-primary">
                          {t(K.onboarding.appLock.passkeyOption)}
                        </span>
                        <span className="text-[11.5px] text-text-muted">
                          {t(K.onboarding.appLock.passkeyOptionHint)}
                        </span>
                      </button>
                    )}
                  </div>

                  {appLockMethod === "pin" && (
                    <form onSubmit={handlePinSubmit} className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="ob-pin">{t(K.onboarding.appLock.pinLabel)}</Label>
                          <Input
                            id="ob-pin"
                            type="password"
                            inputMode="numeric"
                            autoComplete="new-password"
                            maxLength={4}
                            value={pin}
                            onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ""))}
                            placeholder="••••"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="ob-pin-confirm">
                            {t(K.onboarding.appLock.confirmPinLabel)}
                          </Label>
                          <Input
                            id="ob-pin-confirm"
                            type="password"
                            inputMode="numeric"
                            autoComplete="new-password"
                            maxLength={4}
                            value={pinConfirm}
                            onChange={(e) => setPinConfirm(e.target.value.replace(/[^0-9]/g, ""))}
                            placeholder="••••"
                          />
                        </div>
                      </div>
                      <Button type="submit" disabled={appLockSubmitting} className="w-full">
                        {appLockSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                        {appLockSubmitting
                          ? t(K.onboarding.appLock.settingUp)
                          : t(K.onboarding.appLock.enable)}
                      </Button>
                    </form>
                  )}

                  {appLockMethod === "passkey" && (
                    <Button
                      className="w-full"
                      onClick={handlePasskeySetup}
                      disabled={appLockSubmitting}
                    >
                      {appLockSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                      {appLockSubmitting
                        ? t(K.onboarding.appLock.waitingPasskey)
                        : t(K.onboarding.appLock.createPasskey)}
                    </Button>
                  )}

                  {appLockError && <Alert variant="danger">{appLockError}</Alert>}
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={goBack}
                  className="text-xs font-medium text-text-muted hover:text-text-primary"
                >
                  {t(K.common.back)}
                </button>
                <div className="flex items-center gap-4">
                  {!appLockAlreadyConfigured && (
                    <button
                      type="button"
                      onClick={() => {
                        setAppLockDone(true);
                        goNext();
                      }}
                      className="text-xs font-medium text-text-muted hover:text-text-primary"
                    >
                      {t(K.onboarding.appLock.skip)}
                    </button>
                  )}
                  {appLockAlreadyConfigured && (
                    <Button onClick={goNext}>
                      {t(K.onboarding.vault.continue)}
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Step: Finish */}
          {currentStep.id === "finish" && (
            <div className="space-y-6">
              <div className="space-y-1.5 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-success-subtle text-success">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <h2 className="font-serif text-xl font-semibold text-text-primary">
                  {t(K.onboarding.finish.title)}
                </h2>
                <p className="mx-auto max-w-md text-[13px] leading-relaxed text-text-secondary">
                  {t(K.onboarding.finish.subtitle)}
                </p>
              </div>

              {driveConnectError && (
                <Alert variant="danger">
                  {t(K.onboarding.finish.driveError, { error: driveConnectError })}
                </Alert>
              )}

              <div className="rounded-xl border border-border-subtle bg-surface-muted/40 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-subtle text-brand">
                      <HardDrive className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold text-text-primary">Google Drive</p>
                      <p className="text-[11.5px] text-text-muted">
                        {driveConnected
                          ? t(K.onboarding.finish.driveConnected)
                          : t(K.onboarding.finish.driveDisconnected)}
                      </p>
                    </div>
                  </div>
                  {driveConnected ? (
                    <CheckCircle2 className="h-5 w-5 text-success" />
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={handleDriveConnect}
                      disabled={driveConnecting}
                    >
                      {driveConnecting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {t(K.onboarding.finish.connect)}
                    </Button>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-border-subtle bg-surface-muted/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-info-subtle text-info">
                      <Mail className="h-4.5 w-4.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-text-primary">
                        {t(K.onboarding.finish.inboundTitle)}
                      </p>
                      <p className="text-[11.5px] text-text-muted">
                        {inboundEnabled
                          ? t(K.onboarding.finish.inboundEnabled)
                          : t(K.onboarding.finish.inboundSubtitle)}
                      </p>
                    </div>
                  </div>
                  {inboundEnabled ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={inboundLoading}
                      onClick={async () => {
                        setInboundLoading(true);
                        try {
                          if (!inboundEmail) {
                            const getRes = await fetch("/api/settings/inbound-email");
                            if (getRes.ok) {
                              const data = (await getRes.json()) as {
                                forwardingAddress?: string;
                              };
                              if (data.forwardingAddress) setInboundEmail(data.forwardingAddress);
                            }
                          }
                          const patchRes = await fetch("/api/settings/inbound-email", {
                            method: "PATCH",
                            headers: csrfHeaders({ "Content-Type": "application/json" }),
                            body: JSON.stringify({ enabled: true }),
                          });
                          if (patchRes.ok) {
                            setInboundEnabled(true);
                          }
                        } finally {
                          setInboundLoading(false);
                        }
                      }}
                    >
                      {inboundLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {t(K.onboarding.finish.inboundEnable)}
                    </Button>
                  )}
                </div>

                {inboundEmail && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface px-3 py-2">
                    <code className="truncate font-mono text-[11.5px] text-text-primary">
                      {inboundEmail}
                    </code>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        void navigator.clipboard?.writeText(inboundEmail);
                        setInboundCopied(true);
                        setTimeout(() => setInboundCopied(false), 2000);
                      }}
                    >
                      {inboundCopied ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {inboundCopied
                        ? t(K.onboarding.finish.inboundCopied)
                        : t(K.onboarding.finish.inboundCopy)}
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {[
                  {
                    icon: FileText,
                    title: t(K.onboarding.finish.checklist.uploadDocument),
                    done: documentCount > 0,
                    hint: t(K.onboarding.finish.checklist.uploadHint),
                  },
                  {
                    icon: Wallet,
                    title: t(K.onboarding.finish.checklist.addWealth),
                    done: accountCount > 0,
                    hint: t(K.onboarding.finish.checklist.addWealthHint),
                  },
                  {
                    icon: Mail,
                    title: t(K.onboarding.finish.checklist.syncEmail),
                    done: hasEmailSync,
                    hint: t(K.onboarding.finish.checklist.syncEmailHint),
                  },
                ].map(({ icon: Icon, title, done, hint }) => (
                  <div
                    key={title}
                    className="flex items-center gap-2.5 rounded-lg border border-border-subtle bg-surface-muted/30 px-3 py-2.5"
                  >
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
                        done
                          ? "bg-success-subtle text-success"
                          : "bg-surface-muted text-text-muted",
                      )}
                    >
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Icon className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-semibold text-text-primary">
                        {title}
                      </p>
                      <p className="truncate text-[10.5px] text-text-muted">{hint}</p>
                    </div>
                  </div>
                ))}
              </div>

              {finishError && <Alert variant="danger">{finishError}</Alert>}

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={goBack}
                  className="text-xs font-medium text-text-muted hover:text-text-primary"
                >
                  {t(K.common.back)}
                </button>
                <Button onClick={completeOnboarding} disabled={finishing}>
                  {finishing && <Loader2 className="h-4 w-4 animate-spin" />}
                  {finishing ? t(K.onboarding.finish.opening) : t(K.onboarding.finish.openVault)}
                  {!finishing && <ChevronRight className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-center text-[11px] text-text-muted">
                {t(K.onboarding.finish.helper)}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
