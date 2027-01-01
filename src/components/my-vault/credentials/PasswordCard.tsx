"use client";

import {
  Building2,
  Check,
  ChevronRight,
  Copy,
  Edit,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Lock,
  ShieldCheck,
  Star,
  Trash2,
  User,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { K, type TFunc, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import {
  decryptEnvelopeWithKey,
  type EncryptionEnvelope,
  isEnvelopeEncryption,
} from "@/lib/envelope-crypto";
import { generateTOTP, getTOTPRemainingSeconds } from "@/lib/totp";
import { Credential } from "@/types/credentials";

interface PasswordCardProps {
  credential: Credential;
  type: "APP" | "BANK";
  encryptionKey: CryptoKey;
  onEdit?: () => void;
  onDelete?: () => void;
  onFavoriteToggle?: (id: string, isFavorite: boolean) => void;
  readOnly?: boolean;
}

const ICONS: Record<string, React.ElementType> = {
  lock: Lock,
  user: User,
  globe: Globe,
  building: Building2,
  shield: ShieldCheck,
  star: Star,
  // PascalCase aliases for backward compatibility
  Lock,
  User,
  Globe,
  Building2,
  ShieldCheck,
  Star,
};

type TranslateFn = TFunc;

function formatLastAccessed(dateStr: string, t: TranslateFn): string {
  try {
    const date = new Date(dateStr);
    const now = Date.now();
    const diffSec = Math.floor((now - date.getTime()) / 1000);
    if (diffSec < 60) return t(K.credentials.card.justNow);
    if (diffSec < 3600) return t(K.credentials.card.minsAgo, { n: Math.floor(diffSec / 60) });
    if (diffSec < 86400) return t(K.credentials.card.hoursAgo, { n: Math.floor(diffSec / 3600) });
    if (diffSec < 86400 * 7)
      return t(K.credentials.card.daysAgo, { n: Math.floor(diffSec / 86400) });
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  } catch {
    return dateStr;
  }
}

export function PasswordCard({
  credential,
  type,
  encryptionKey,
  onEdit,
  onDelete,
  onFavoriteToggle,
  readOnly = false,
}: PasswordCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showFields, setShowFields] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<Record<string, boolean>>({});
  const [decryptedData, setDecryptedData] = useState<Record<string, string>>({});
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [isFavorite, setIsFavorite] = useState(!!credential.isFavorite);
  const [lastAccessedAt, setLastAccessedAt] = useState<string | null>(
    credential.lastAccessedAt || null,
  );
  const [totpCode, setTotpCode] = useState<string>("");
  const [totpRemaining, setTotpRemaining] = useState<number>(30);
  const [copiedTOTP, setCopiedTOTP] = useState(false);
  const copyTimeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const { toast } = useFeedback();
  const { t } = useTranslation();

  // Cancel pending clipboard-reset timers when the card unmounts.
  useEffect(() => {
    const timeouts = copyTimeoutsRef.current;
    return () => {
      for (const timeout of timeouts) clearTimeout(timeout);
      timeouts.clear();
    };
  }, []);

  const [prevTotpActive, setPrevTotpActive] = useState(() =>
    Boolean(isExpanded && decryptedData.totpSecret),
  );
  const totpActive = Boolean(isExpanded && decryptedData.totpSecret);
  if (totpActive !== prevTotpActive) {
    setPrevTotpActive(totpActive);
    if (!totpActive) {
      setTotpCode("");
    }
  }

  useEffect(() => {
    if (!isExpanded || !decryptedData.totpSecret) {
      return;
    }

    let isMounted = true;

    const updateTOTP = async () => {
      try {
        const remaining = getTOTPRemainingSeconds(30);
        if (isMounted) setTotpRemaining(remaining);
        const code = await generateTOTP(decryptedData.totpSecret);
        if (isMounted) setTotpCode(code);
      } catch (err) {
        console.error("Failed to generate TOTP code:", err);
      }
    };

    void updateTOTP();
    const interval = setInterval(() => {
      void updateTOTP();
    }, 1000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isExpanded, decryptedData.totpSecret]);

  const handleCopyTOTP = async () => {
    if (!totpCode) return;
    try {
      await navigator.clipboard.writeText(totpCode);
      void recordActivity("COPY");
      setCopiedTOTP(true);
      const timeout = setTimeout(() => {
        copyTimeoutsRef.current.delete(timeout);
        setCopiedTOTP(false);
      }, 2000);
      copyTimeoutsRef.current.add(timeout);
      toast(t(K.credentials.card.copiedToast), "success");
    } catch (err) {
      console.error("Failed to copy TOTP code to clipboard:", err);
      toast(t(K.credentials.card.clipboardError), "error");
    }
  };

  const handleToggleFavorite = async () => {
    if (readOnly || !onFavoriteToggle) return;
    const next = !isFavorite;
    setIsFavorite(next);
    try {
      await onFavoriteToggle(credential.id, next);
    } catch (err) {
      setIsFavorite(!next);
      console.error("Failed to toggle favorite:", err);
    }
  };

  const recordActivity = async (action: "VIEW" | "COPY") => {
    try {
      const auditAction = readOnly ? (action === "COPY" ? "FAMILY_COPY" : "FAMILY_VIEW") : action;
      const response = await fetch("/api/passwords/audit", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ credentialId: credential.id, type, action: auditAction }),
      });
      if (response.ok) {
        const result = await response.json();
        if (result?.lastAccessedAt) {
          setLastAccessedAt(result.lastAccessedAt);
        }
      }
    } catch {
      /* Access logging must not prevent the user from viewing the item. */
    }
  };

  const handleCopy = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      void recordActivity("COPY");
      setCopied((current) => ({ ...current, [field]: true }));
      const timeout = setTimeout(async () => {
        copyTimeoutsRef.current.delete(timeout);
        setCopied((current) => ({ ...current, [field]: false }));
        // Clear only if the clipboard still contains the value Vaulty copied.
        try {
          if ((await navigator.clipboard.readText()) === text)
            await navigator.clipboard.writeText("");
        } catch {
          /* Clipboard read permission may be unavailable. */
        }
      }, 30000);
      copyTimeoutsRef.current.add(timeout);
    } catch (err) {
      console.error("Failed to copy to clipboard:", err);
      toast(t(K.credentials.card.clipboardErrorGeneric), "error");
    }
  };

  const decryptField = useCallback(
    async (value: string): Promise<string | null> => {
      if (!value || !encryptionKey) return null;

      try {
        if (isEnvelopeEncryption(value)) {
          const parsed = JSON.parse(value);
          return await decryptEnvelopeWithKey(parsed as EncryptionEnvelope, encryptionKey);
        }
        return null;
      } catch (err) {
        console.error("Failed to decrypt credential field:", err);
        return null;
      }
    },
    [encryptionKey],
  );

  // Decrypt the display name eagerly so the credential is identifiable in the list.
  // All secret fields are decrypted lazily when the card is expanded.
  useEffect(() => {
    const decryptName = async () => {
      try {
        if (credential.name) {
          const decryptedName = await decryptField(credential.name);
          if (decryptedName !== null) {
            setDecryptedData((prev) => ({ ...prev, name: decryptedName }));
          }
        }
      } catch (err) {
        console.error("Error decrypting name:", err);
      }
    };
    decryptName();
  }, [credential.name, encryptionKey, decryptField]);

  const handleExpand = async () => {
    if (isExpanded) {
      setIsExpanded(false);
      return;
    }
    if (isDecrypting) return;
    setIsExpanded(true);
    void recordActivity("VIEW");
    if (Object.keys(decryptedData).length > 0 && decryptedData.name) {
      // Name already decrypted; decrypt remaining secret fields if not yet done.
      const hasSecrets = Object.keys(decryptedData).some((k) => k !== "name");
      if (!hasSecrets) {
        setIsDecrypting(true);
        try {
          const decrypted: Record<string, string> = {};
          for (const [key, value] of Object.entries(credential)) {
            if (
              value &&
              typeof value === "string" &&
              key !== "id" &&
              key !== "vaultId" &&
              key !== "createdAt" &&
              key !== "updatedAt" &&
              key !== "isFavorite" &&
              key !== "icon" &&
              key !== "iconColor"
            ) {
              const result = await decryptField(value);
              if (result !== null) decrypted[key] = result;
            }
          }
          setDecryptedData((prev) => ({ ...prev, ...decrypted }));
        } catch (err) {
          console.error("Error decrypting credential:", err);
        } finally {
          setIsDecrypting(false);
        }
      }
      return;
    }

    setIsDecrypting(true);
    try {
      const decrypted: Record<string, string> = {};
      for (const [key, value] of Object.entries(credential)) {
        if (
          value &&
          typeof value === "string" &&
          key !== "id" &&
          key !== "vaultId" &&
          key !== "createdAt" &&
          key !== "updatedAt" &&
          key !== "isFavorite" &&
          key !== "icon" &&
          key !== "iconColor"
        ) {
          const result = await decryptField(value);
          if (result !== null) decrypted[key] = result;
        }
      }
      setDecryptedData(decrypted);
    } catch (err) {
      console.error("Error decrypting credential:", err);
    } finally {
      setIsDecrypting(false);
    }
  };

  const toggleFieldVisibility = (field: string) => {
    setShowFields({ ...showFields, [field]: !showFields[field] });
  };

  const renderField = (
    label: string,
    field: string,
    options?: { isSecret?: boolean; isUrl?: boolean },
  ) => {
    const displayValue = decryptedData[field];
    if (!displayValue) return null;

    const isSecret = options?.isSecret ?? true;
    const isUrl = options?.isUrl ?? false;
    const isShown = !isSecret || !!showFields[field];

    let targetHref = "";
    if (isUrl && displayValue) {
      targetHref =
        displayValue.startsWith("http://") || displayValue.startsWith("https://")
          ? displayValue
          : `https://${displayValue}`;
    }

    return (
      <div className="flex items-center justify-between py-2 border-b border-border-subtle last:border-0">
        <span className="text-xs text-text-muted w-1/3">{label}</span>
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {isUrl && isShown ? (
            <a
              href={targetHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-brand hover:underline truncate flex items-center gap-1 min-w-0"
              title={displayValue}
            >
              <span className="truncate">{displayValue}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          ) : (
            <span className="text-xs font-medium text-text-primary truncate">
              {isShown ? displayValue : "••••••••"}
            </span>
          )}
          {isSecret && (
            <button
              type="button"
              onClick={() => toggleFieldVisibility(field)}
              className="p-1 text-text-muted hover:text-text-primary shrink-0"
              title={showFields[field] ? t(K.credentials.card.hide) : t(K.credentials.card.show)}
            >
              {showFields[field] ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => handleCopy(displayValue, field)}
            className="p-1 text-text-muted hover:text-text-primary shrink-0"
            title={t(K.credentials.card.copyToClipboard)}
          >
            {copied[field] ? (
              <Check className="h-3.5 w-3.5 text-success" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    );
  };

  const passwordValue = decryptedData.password || "";
  const passwordStrength = passwordValue
    ? [
        passwordValue.length >= 12,
        /[a-z]/.test(passwordValue) && /[A-Z]/.test(passwordValue),
        /\d/.test(passwordValue),
        /[^A-Za-z0-9]/.test(passwordValue),
      ].filter(Boolean).length
    : 0;
  const strengthLabel = [
    t(K.credentials.card.strengthVeryWeak),
    t(K.credentials.card.strengthWeak),
    t(K.credentials.card.strengthFair),
    t(K.credentials.card.strengthStrong),
    t(K.credentials.card.strengthVeryStrong),
  ][passwordStrength];
  const normalizedIcon = credential.icon?.toLowerCase();
  const IconComponent = normalizedIcon ? ICONS[normalizedIcon] : undefined;
  const nameLooksEncrypted =
    typeof credential.name === "string" && credential.name.trim().startsWith("{");
  const displayName =
    decryptedData.name ||
    (nameLooksEncrypted ? t(K.credentials.card.encryptedCredential) : credential.name);

  return (
    <Card className="overflow-hidden p-0 transition-colors hover:border-border-strong">
      <div className="flex items-center gap-2 px-4 py-3">
        <button
          type="button"
          onClick={handleExpand}
          disabled={isDecrypting}
          aria-expanded={isExpanded}
          aria-label={t(K.credentials.card.expandAria, {
            action: isExpanded ? t(K.credentials.card.collapse) : t(K.credentials.card.expand),
            name: displayName || t(K.credentials.card.credentialFallback),
          })}
          className="flex min-w-0 flex-1 items-center gap-3.5 rounded-lg text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface-muted text-brand">
            {IconComponent ? (
              <IconComponent
                className="h-5 w-5"
                style={{ color: credential.iconColor || "currentColor" }}
              />
            ) : type === "APP" ? (
              <Globe className="h-5 w-5" />
            ) : (
              <Building2 className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <ChevronRight
                className={`h-4 w-4 shrink-0 text-text-muted transition-transform duration-200 ${isExpanded ? "rotate-90" : ""}`}
              />
              <h3 className="truncate text-[14px] font-semibold tracking-tight text-text-primary">
                {displayName}
              </h3>
              {isDecrypting && (
                <span className="shrink-0 font-mono text-[11px] text-text-muted">
                  {t(K.credentials.card.decrypting)}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-text-muted">
              <span className="font-mono text-[11px]">
                {type === "APP" ? t(K.credentials.card.typeApp) : t(K.credentials.card.typeBank)}
              </span>
              {readOnly && (
                <Badge variant="info" className="gap-1 py-0">
                  <Lock className="h-2.5 w-2.5" /> {t(K.credentials.card.readOnly)}
                </Badge>
              )}
              {lastAccessedAt && (
                <span suppressHydrationWarning className="font-mono text-[10.5px] text-text-muted">
                  ·{" "}
                  {t(K.credentials.card.accessedAt, {
                    time: formatLastAccessed(lastAccessedAt, t),
                  })}
                </span>
              )}
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {!readOnly && onFavoriteToggle && (
            <button
              type="button"
              onClick={handleToggleFavorite}
              className={`rounded-lg p-2 transition-colors hover:bg-surface-muted ${isFavorite ? "text-warning" : "text-text-muted hover:text-text-primary"}`}
              aria-label={
                isFavorite ? t(K.credentials.card.removeFav) : t(K.credentials.card.addFav)
              }
              aria-pressed={isFavorite}
              title={isFavorite ? t(K.credentials.card.removeFav) : t(K.credentials.card.addFav)}
            >
              <Star className={`h-4 w-4 ${isFavorite ? "fill-current" : ""}`} />
            </button>
          )}
          {!readOnly && onEdit && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onEdit}
              aria-label={t(K.credentials.card.editCredential)}
              title={t(K.credentials.card.editCredential)}
            >
              <Edit className="h-4 w-4" />
            </Button>
          )}
          {!readOnly && onDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onDelete}
              aria-label={t(K.credentials.card.deleteCredential)}
              title={t(K.credentials.card.deleteCredential)}
            >
              <Trash2 className="h-4 w-4 text-danger" />
            </Button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-border-subtle bg-surface-muted/30 px-4 py-3">
          {isDecrypting && Object.keys(decryptedData).length === 0 ? (
            <p className="py-2 text-xs text-text-muted">
              {t(K.credentials.card.decryptingDetails)}
            </p>
          ) : Object.keys(decryptedData).length > 0 ? (
            <>
              {type === "APP" ? (
                <>
                  {renderField(t(K.credentials.card.fieldUrl), "url", {
                    isSecret: false,
                    isUrl: true,
                  })}
                  {renderField(t(K.credentials.card.fieldUsername), "username", {
                    isSecret: false,
                  })}
                  {renderField(t(K.credentials.card.fieldPassword), "password", { isSecret: true })}
                  {passwordValue && (
                    <div className="mt-2">
                      <div className="mb-1 flex justify-between text-[11px]">
                        <span className="text-text-muted">
                          {t(K.credentials.card.passwordStrength)}
                        </span>
                        <span className="font-medium text-text-secondary">{strengthLabel}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {[0, 1, 2, 3].map((n) => (
                          <span
                            key={n}
                            className={`h-1.5 rounded-full ${n < passwordStrength ? "bg-success" : "bg-surface-muted"}`}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {decryptedData.totpSecret && (
                    <div className="mt-3 rounded-xl border border-brand/20 bg-brand/5 p-3.5 dark:bg-brand/10">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-brand" />
                          <span className="text-xs font-semibold text-text-primary">
                            {t(K.credentials.card.authenticator2fa)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-text-muted">
                          <div className="relative flex h-5 w-5 items-center justify-center">
                            <svg className="h-5 w-5 -rotate-90 transform" viewBox="0 0 36 36">
                              <path
                                className="text-border-subtle"
                                strokeWidth="3.5"
                                stroke="currentColor"
                                fill="none"
                                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                              />
                              <path
                                className={
                                  totpRemaining <= 5
                                    ? "text-danger transition-colors duration-300"
                                    : "text-brand transition-colors duration-300"
                                }
                                strokeDasharray={`${(totpRemaining / 30) * 100}, 100`}
                                strokeWidth="3.5"
                                strokeLinecap="round"
                                stroke="currentColor"
                                fill="none"
                                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                              />
                            </svg>
                          </div>
                          <span
                            className={`font-mono text-[11px] font-medium ${
                              totpRemaining <= 5 ? "text-danger" : "text-text-secondary"
                            }`}
                          >
                            {totpRemaining}s
                          </span>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="flex items-baseline gap-2">
                          <span className="privacy-sensitive font-mono text-2xl font-bold tracking-wider text-text-primary">
                            {totpCode
                              ? totpCode.length === 6
                                ? `${totpCode.slice(0, 3)} ${totpCode.slice(3)}`
                                : totpCode
                              : "••••••"}
                          </span>
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={handleCopyTOTP}
                          disabled={!totpCode}
                          className="gap-1.5 text-xs"
                          aria-label={t(K.credentials.card.copyCodeAria)}
                        >
                          {copiedTOTP ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-success" />
                              <span className="text-success">{t(K.credentials.card.copied)}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>{t(K.credentials.card.copyCode)}</span>
                            </>
                          )}
                        </Button>
                      </div>

                      <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className={`h-full transition-[width,background-color] duration-1000 ease-linear ${
                            totpRemaining <= 5 ? "bg-danger" : "bg-brand"
                          }`}
                          style={{ width: `${(totpRemaining / 30) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}
                  {renderField(t(K.credentials.card.fieldTotpKey), "totpSecret", {
                    isSecret: true,
                  })}
                </>
              ) : (
                <>
                  {renderField(t(K.credentials.card.fieldUsername), "username", {
                    isSecret: false,
                  })}
                  {renderField(t(K.credentials.card.fieldNetbankPassword), "netbankPassword", {
                    isSecret: true,
                  })}
                  {renderField(t(K.credentials.card.fieldAtmPin), "atmPin", { isSecret: true })}
                  {renderField(t(K.credentials.card.fieldUpiPin), "upiPin", { isSecret: true })}
                  {renderField(t(K.credentials.card.fieldMobileAppPin), "mobileAppPin", {
                    isSecret: true,
                  })}
                  {renderField(t(K.credentials.card.fieldMobileTxnPin), "mobileTransactionPin", {
                    isSecret: true,
                  })}
                </>
              )}
            </>
          ) : (
            <p className="py-2 text-xs text-text-muted">{t(K.credentials.card.noDetails)}</p>
          )}
        </div>
      )}
    </Card>
  );
}
