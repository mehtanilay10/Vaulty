"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export const dynamic = "force-dynamic";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { K, useTranslation } from "@/i18n";
import { generateSalt, masterPasswordRuleKeys, validateMasterPassword } from "@/lib/crypto";
import { csrfHeaders } from "@/lib/csrf-client";
import {
  decryptEnvelopeWithKey,
  deriveKEK,
  encryptEnvelopeWithKey,
  EncryptionEnvelope,
} from "@/lib/envelope-crypto";
import { generateRecoveryKey, hashRecoveryAnswer, unwrapRecoveryKEK } from "@/lib/key-recovery";

interface RecoveryStatus {
  isConfigured: boolean;
  hasRecoverySetup: boolean;
  credentialCount: number;
  questions: { id: string; question: string }[];
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [recoveryStatus, setRecoveryStatus] = useState<RecoveryStatus | null>(null);

  const [masterPassword, setMasterPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Recovery fields
  const [recoveryKey, setRecoveryKey] = useState("");
  const [answers, setAnswers] = useState<string[]>(["", "", ""]);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rekeyProgress, setRekeyProgress] = useState("");
  const { t } = useTranslation();

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlToken = params.get("token") || "";
      setTimeout(() => setToken(urlToken), 0);
    }
  }, []);

  // Fetch vault status once token is available
  useEffect(() => {
    if (!token) return;

    let isMounted = true;
    fetch(`/api/passwords/recovery/verify?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not retrieve vault recovery status");
        return res.json();
      })
      .then((data: RecoveryStatus) => {
        if (!isMounted) return;
        setRecoveryStatus(data);
        if (data.questions?.length) {
          setAnswers(new Array(data.questions.length).fill(""));
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.warn("Failed to load vault status:", err);
      })
      .finally(() => {
        if (isMounted) setLoadingStatus(false);
      });

    return () => {
      isMounted = false;
    };
  }, [token]);

  const isPopulated = (recoveryStatus?.credentialCount ?? 0) > 0;
  const hasRecovery = Boolean(recoveryStatus?.hasRecoverySetup);

  const handleStandardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);

    const validation = validateMasterPassword(masterPassword);
    if (!validation.isValid) {
      setError(
        masterPasswordRuleKeys(masterPassword)
          .map((key) => t(`common.passwordRules.${key}`))
          .join(". "),
      );
      return;
    }

    if (masterPassword !== confirmPassword) {
      setError(t(K.auth.resetPassword.passwordsDoNotMatch));
      return;
    }

    if (!token) {
      setError(t(K.auth.resetPassword.invalidResetLink));
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/passwords/reset/confirm", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ token, masterPassword }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || t(K.auth.resetPassword.failedReset));
      }

      setSuccess(true);
      setMasterPassword("");
      setConfirmPassword("");

      setTimeout(() => {
        router.push("/auth/signin");
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.auth.resetPassword.failedReset));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecoveryRekeySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);

    const validation = validateMasterPassword(masterPassword);
    if (!validation.isValid) {
      setError(
        masterPasswordRuleKeys(masterPassword)
          .map((key) => t(`common.passwordRules.${key}`))
          .join(". "),
      );
      return;
    }

    if (masterPassword !== confirmPassword) {
      setError(t(K.auth.resetPassword.passwordsDoNotMatch));
      return;
    }

    const cleanRecoveryKey = recoveryKey.trim();
    if (!/^[a-f0-9]{64}$/i.test(cleanRecoveryKey)) {
      setError(t(K.auth.resetPassword.invalidRecoveryKey));
      return;
    }

    for (let i = 0; i < answers.length; i++) {
      if (!answers[i]?.trim()) {
        setError(t(K.auth.resetPassword.answerQuestion, { n: i + 1 }));
        return;
      }
    }

    setIsSubmitting(true);
    setRekeyProgress(t(K.auth.resetPassword.progressVerify));

    try {
      // 1. Verify recovery key and security questions on server
      const verifyRes = await fetch("/api/passwords/recovery/verify", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          token,
          recoveryKey: cleanRecoveryKey,
          answers: answers.map((a) => a.trim()),
        }),
      });

      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        throw new Error(verifyData.error || t(K.auth.resetPassword.failedVerifyRecovery));
      }

      setRekeyProgress(t(K.auth.resetPassword.progressDecrypt));

      // 2. Unwrap old KEK using recovery key and stored salt/iv
      const oldKEK = await unwrapRecoveryKEK({
        recoveryKey: cleanRecoveryKey,
        recoverySalt: verifyData.recoverySalt,
        recoveryIv: verifyData.recoveryIv,
        recoveryEncryptedKEK: verifyData.recoveryEncryptedKEK,
        recoveryKdfIterations: verifyData.recoveryKdfIterations,
      });

      setRekeyProgress(t(K.auth.resetPassword.progressReencrypt));

      // 3. Decrypt all credentials with oldKEK and re-encrypt with newKEK
      const newSalt = await generateSalt();
      const newKEK = await deriveKEK(masterPassword, newSalt);

      const helperDecrypt = async (
        ciphertext: string | null | undefined,
      ): Promise<string | null> => {
        if (!ciphertext) return null;
        try {
          const envelope = JSON.parse(ciphertext) as EncryptionEnvelope;
          return await decryptEnvelopeWithKey(envelope, oldKEK);
        } catch {
          return null;
        }
      };

      const helperEncrypt = async (plain: string | null): Promise<string | null> => {
        if (plain === null || plain === undefined) return null;
        const envelope = await encryptEnvelopeWithKey(plain, newKEK, newSalt);
        return JSON.stringify(envelope);
      };

      // App credentials
      const rawApps = (verifyData.appCredentials || []) as Array<{
        id: string;
        name: string;
        url?: string | null;
        username: string;
        password: string;
        icon?: string | null;
        iconColor?: string | null;
      }>;

      const reencryptedApps = [];
      for (const app of rawApps) {
        const decryptedName = await helperDecrypt(app.name);
        const decryptedUrl = app.url ? await helperDecrypt(app.url) : null;
        const decryptedUsername = await helperDecrypt(app.username);
        const decryptedPassword = await helperDecrypt(app.password);

        if (!decryptedName || !decryptedUsername || !decryptedPassword) {
          throw new Error(t(K.auth.resetPassword.decryptAppFailed, { id: app.id }));
        }

        reencryptedApps.push({
          id: app.id,
          name: (await helperEncrypt(decryptedName))!,
          url: decryptedUrl ? await helperEncrypt(decryptedUrl) : null,
          username: (await helperEncrypt(decryptedUsername))!,
          password: (await helperEncrypt(decryptedPassword))!,
          icon: app.icon || null,
          iconColor: app.iconColor || null,
        });
      }

      // Bank credentials
      const rawBanks = (verifyData.bankCredentials || []) as Array<{
        id: string;
        name: string;
        username: string;
        netbankPassword?: string | null;
        atmPin?: string | null;
        upiPin?: string | null;
        mobileAppPin?: string | null;
        mobileTransactionPin?: string | null;
        icon?: string | null;
        iconColor?: string | null;
      }>;

      const reencryptedBanks = [];
      for (const bank of rawBanks) {
        const decName = await helperDecrypt(bank.name);
        const decUsername = await helperDecrypt(bank.username);
        if (!decName || !decUsername) {
          throw new Error(t(K.auth.resetPassword.decryptBankFailed, { id: bank.id }));
        }

        const decNetbank = bank.netbankPassword ? await helperDecrypt(bank.netbankPassword) : null;
        const decAtm = bank.atmPin ? await helperDecrypt(bank.atmPin) : null;
        const decUpi = bank.upiPin ? await helperDecrypt(bank.upiPin) : null;
        const decAppPin = bank.mobileAppPin ? await helperDecrypt(bank.mobileAppPin) : null;
        const decTxPin = bank.mobileTransactionPin
          ? await helperDecrypt(bank.mobileTransactionPin)
          : null;

        reencryptedBanks.push({
          id: bank.id,
          name: (await helperEncrypt(decName))!,
          username: (await helperEncrypt(decUsername))!,
          netbankPassword: decNetbank ? await helperEncrypt(decNetbank) : null,
          atmPin: decAtm ? await helperEncrypt(decAtm) : null,
          upiPin: decUpi ? await helperEncrypt(decUpi) : null,
          mobileAppPin: decAppPin ? await helperEncrypt(decAppPin) : null,
          mobileTransactionPin: decTxPin ? await helperEncrypt(decTxPin) : null,
          icon: bank.icon || null,
          iconColor: bank.iconColor || null,
        });
      }

      setRekeyProgress(t(K.auth.resetPassword.progressRecovery));

      // Re-wrap new KEK with the same offline recovery key
      const newRecovery = await generateRecoveryKey(newKEK, cleanRecoveryKey);
      const hashedAnswers = await Promise.all(
        (recoveryStatus?.questions || []).map(async (q, idx) => ({
          id: q.id,
          question: q.question,
          answerHash: await hashRecoveryAnswer(answers[idx].trim()),
        })),
      );

      setRekeyProgress(t(K.auth.resetPassword.progressSubmit));

      const rekeyRes = await fetch("/api/passwords/recovery/rekey", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          token,
          recoveryKey: cleanRecoveryKey,
          answers: answers.map((a) => a.trim()),
          newMasterPassword: masterPassword,
          newEncryptionSalt: newSalt,
          appCredentials: reencryptedApps,
          bankCredentials: reencryptedBanks,
          newRecoverySetup: {
            recoveryKeyId: newRecovery.keyId,
            recoveryKeyHash: await hashRecoveryAnswer(cleanRecoveryKey),
            recoveryEncryptedKEK: newRecovery.encryptedKEK,
            recoverySalt: newRecovery.salt,
            recoveryIv: newRecovery.iv,
            recoveryKdfIterations: newRecovery.kdfIterations,
            recoveryQuestions: hashedAnswers,
          },
        }),
      });

      const rekeyData = await rekeyRes.json();
      if (!rekeyRes.ok) {
        throw new Error(rekeyData.error || t(K.auth.resetPassword.failedCommitRekey));
      }

      setSuccess(true);
      setMasterPassword("");
      setConfirmPassword("");
      setRecoveryKey("");

      setTimeout(() => {
        router.push("/auth/signin");
      }, 2000);
    } catch (err) {
      console.error("Recovery rekey error:", err);
      setError(err instanceof Error ? err.message : t(K.auth.resetPassword.failedRekey));
    } finally {
      setIsSubmitting(false);
      setRekeyProgress("");
    }
  };

  const validToken = Boolean(token);

  if (!validToken) {
    return (
      <div className="atelier-grid-bg flex min-h-screen flex-col items-center justify-center bg-background p-4">
        <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 shadow-sm">
          <Alert variant="danger">
            <p className="text-sm">{t(K.auth.resetPassword.invalidToken)}</p>
          </Alert>
          <div className="mt-4 flex justify-end">
            <Button onClick={() => router.push("/auth/signin")}>
              {t(K.auth.resetPassword.backToSignIn)}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="atelier-grid-bg flex min-h-screen flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-lg">
        {success ? (
          <div className="rounded-2xl border border-border-subtle bg-surface p-6 text-center shadow-sm sm:p-8">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-success/25 bg-success-subtle text-success">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-text-primary">
              {t(K.auth.resetPassword.successTitle)}
            </h2>
            <p className="mt-2 text-sm text-text-muted">
              {isPopulated
                ? t(K.auth.resetPassword.successBodyPopulated, {
                    count: recoveryStatus?.credentialCount ?? 0,
                  })
                : t(K.auth.resetPassword.successBodyEmpty)}
            </p>
            <div className="mt-6">
              <Button onClick={() => router.push("/auth/signin")} className="w-full">
                {t(K.auth.resetPassword.continueToSignIn)}
              </Button>
            </div>
          </div>
        ) : loadingStatus ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border-subtle bg-surface p-8 py-12 shadow-sm">
            <Loader2 className="h-8 w-8 animate-spin text-brand" />
            <p className="mt-3 text-sm text-text-muted">{t(K.auth.resetPassword.checkingStatus)}</p>
          </div>
        ) : isPopulated && !hasRecovery ? (
          <div className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6 shadow-sm sm:p-7">
            <div className="flex items-center gap-3 text-danger">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h2 className="text-lg font-semibold tracking-tight text-text-primary">
                {t(K.auth.resetPassword.lockTitle)}
              </h2>
            </div>
            <Alert variant="danger">
              <p className="text-sm">
                {t(K.auth.resetPassword.lockBody, {
                  count: recoveryStatus?.credentialCount ?? 0,
                })}
              </p>
            </Alert>
            <p className="text-sm text-text-secondary">{t(K.auth.resetPassword.lockExplanation)}</p>
            <p className="text-sm text-text-muted">{t(K.auth.resetPassword.lockHint)}</p>
            <div className="flex justify-end pt-2">
              <Button onClick={() => router.push("/auth/signin")}>
                {t(K.auth.resetPassword.backToSignIn)}
              </Button>
            </div>
          </div>
        ) : isPopulated && hasRecovery ? (
          // Populated Vault Recovery Re-key Form
          <div className="space-y-5 rounded-2xl border border-border-subtle bg-surface p-6 shadow-sm sm:p-7">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand/20 bg-brand-subtle text-brand">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-text-primary">
                  {t(K.auth.resetPassword.rekeyTitle)}
                </h2>
                <p className="font-mono text-[11px] tabular-nums text-text-muted">
                  {t(K.auth.resetPassword.rekeyCount, {
                    count: recoveryStatus?.credentialCount ?? 0,
                  })}
                </p>
              </div>
            </div>

            <Alert variant="info">
              <p className="text-xs leading-relaxed">{t(K.auth.resetPassword.rekeyInfo)}</p>
            </Alert>

            <form onSubmit={handleRecoveryRekeySubmit} className="space-y-4">
              {/* New Password */}
              <div className="space-y-2">
                <Label htmlFor="masterPassword">{t(K.auth.resetPassword.newMasterPassword)}</Label>
                <div className="relative">
                  <Input
                    id="masterPassword"
                    type={showPassword ? "text" : "password"}
                    value={masterPassword}
                    onChange={(e) => setMasterPassword(e.target.value)}
                    placeholder={t(K.auth.resetPassword.newPasswordPlaceholder)}
                    className="pr-10"
                    disabled={isSubmitting}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">
                  {t(K.auth.resetPassword.confirmNewMasterPassword)}
                </Label>
                <div className="relative">
                  <Input
                    id="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t(K.auth.resetPassword.confirmPasswordPlaceholder)}
                    className="pr-10"
                    disabled={isSubmitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Offline Recovery Key */}
              <div className="space-y-2 pt-2 border-t border-border-subtle">
                <div className="flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-brand" />
                  <Label htmlFor="recoveryKey">{t(K.auth.resetPassword.recoveryKeyLabel)}</Label>
                </div>
                <Input
                  id="recoveryKey"
                  type="text"
                  value={recoveryKey}
                  onChange={(e) =>
                    setRecoveryKey(e.target.value.toLowerCase().replace(/[^a-f0-9]/g, ""))
                  }
                  placeholder="e.g. 7f8a9b..."
                  maxLength={64}
                  className="font-mono text-xs"
                  disabled={isSubmitting}
                />
                <p className="text-[11px] text-text-muted">
                  {t(K.auth.resetPassword.recoveryKeyHint)}
                </p>
              </div>

              {/* Recovery Questions */}
              <div className="space-y-3 pt-2 border-t border-border-subtle">
                <div className="flex items-center gap-1.5">
                  <HelpCircle className="h-4 w-4 text-brand" />
                  <Label>{t(K.auth.resetPassword.securityQuestions)}</Label>
                </div>

                {recoveryStatus?.questions.map((q, idx) => (
                  <div key={q.id} className="space-y-1.5">
                    <p className="text-xs font-medium text-text-secondary">
                      {idx + 1}. {q.question}
                    </p>
                    <Input
                      type="text"
                      value={answers[idx] || ""}
                      onChange={(e) => {
                        const updated = [...answers];
                        updated[idx] = e.target.value;
                        setAnswers(updated);
                      }}
                      placeholder={t(K.auth.resetPassword.yourAnswer)}
                      disabled={isSubmitting}
                    />
                  </div>
                ))}
              </div>

              {error && (
                <Alert variant="danger">
                  <p className="text-xs">{error}</p>
                </Alert>
              )}

              {isSubmitting && rekeyProgress && (
                <div className="flex items-center gap-2 p-3 bg-brand-subtle/50 rounded-lg text-xs font-medium text-brand">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{rekeyProgress}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => router.push("/auth/signin")}
                  disabled={isSubmitting}
                >
                  {t(K.auth.resetPassword.cancel)}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? t(K.auth.resetPassword.rekeying)
                    : t(K.auth.resetPassword.rekeySubmit)}
                </Button>
              </div>
            </form>
          </div>
        ) : (
          // Empty Vault Standard Reset Form
          <div className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6 shadow-sm sm:p-7">
            <form onSubmit={handleStandardSubmit} className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand/20 bg-brand-subtle text-brand">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-text-primary">
                    {t(K.auth.resetPassword.resetTitle)}
                  </h2>
                  <p className="text-xs text-text-muted">{t(K.auth.resetPassword.resetSubtitle)}</p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="masterPassword">{t(K.auth.resetPassword.newMasterPassword)}</Label>
                <div className="relative">
                  <Input
                    id="masterPassword"
                    type={showPassword ? "text" : "password"}
                    value={masterPassword}
                    onChange={(e) => setMasterPassword(e.target.value)}
                    placeholder={t(K.auth.resetPassword.newPasswordPlaceholder)}
                    className="pr-10"
                    disabled={isSubmitting}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-xs text-text-muted">{t(K.auth.resetPassword.passwordHint)}</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">
                  {t(K.auth.resetPassword.confirmNewMasterPassword)}
                </Label>
                <div className="relative">
                  <Input
                    id="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t(K.auth.resetPassword.confirmPasswordPlaceholder)}
                    className="pr-10"
                    disabled={isSubmitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {error && (
                <Alert variant="danger">
                  <p className="text-xs">{error}</p>
                </Alert>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => router.push("/auth/signin")}
                  disabled={isSubmitting}
                >
                  {t(K.auth.resetPassword.cancel)}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting
                    ? t(K.auth.resetPassword.resetting)
                    : t(K.auth.resetPassword.resetSubmit)}
                </Button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
