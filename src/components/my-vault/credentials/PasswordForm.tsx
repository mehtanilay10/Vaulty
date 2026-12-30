"use client";

import {
  Building2,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  Lock,
  ShieldCheck,
  Star,
  User,
} from "lucide-react";
import { useEffect, useState } from "react";

import { Alert } from "@/components/ui/Alert";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import {
  decryptEnvelopeWithKey,
  encryptEnvelopeWithKey,
  isEnvelopeEncryption,
} from "@/lib/envelope-crypto";
import { parseOtpAuthUri } from "@/lib/totp";
import { Credential } from "@/types/credentials";

type CredentialType = "APP" | "BANK";

const AVAILABLE_ICONS: { name: string; Component: React.ElementType }[] = [
  { name: "lock", Component: Lock },
  { name: "user", Component: User },
  { name: "globe", Component: Globe },
  { name: "building", Component: Building2 },
  { name: "shield", Component: ShieldCheck },
  { name: "star", Component: Star },
];

interface PasswordFormProps {
  isOpen: boolean;
  onClose: () => void;
  credentialType: CredentialType;
  encryptionKey: CryptoKey;
  onSave: () => void;
  editingCredential?: Credential | null;
  vaultSalt?: string | null;
  authenticatorOnly?: boolean;
}

function computePasswordStrength(password: string): {
  strength: number;
  colorClass: string;
} {
  if (!password) return { strength: 0, colorClass: "bg-surface-muted" };
  const checks = [
    password.length >= 8,
    password.length >= 12,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const passed = checks.filter(Boolean).length;
  if (passed <= 1) return { strength: 1, colorClass: "bg-danger" };
  if (passed === 2) return { strength: 2, colorClass: "bg-danger" };
  if (passed === 3) return { strength: 3, colorClass: "bg-warning" };
  if (passed === 4) return { strength: 4, colorClass: "bg-success" };
  return { strength: 4, colorClass: "bg-success" };
}

export function PasswordForm({
  isOpen,
  onClose,
  credentialType,
  encryptionKey,
  onSave,
  editingCredential,
  vaultSalt,
  authenticatorOnly = false,
}: PasswordFormProps) {
  const { t } = useTranslation();
  const [formData, setFormData] = useState({
    name: "",
    url: "",
    username: "",
    password: "",
    totpSecret: "",
    netbankPassword: "",
    atmPin: "",
    upiPin: "",
    mobileAppPin: "",
    mobileTransactionPin: "",
    icon: "",
    iconColor: "",
  });

  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load existing data if editing
  useEffect(() => {
    if (editingCredential) {
      const decryptFields = async () => {
        try {
          const decrypted: Record<string, string | boolean | null> = {};
          for (const [key, value] of Object.entries(editingCredential)) {
            if (
              value &&
              typeof value === "string" &&
              key !== "id" &&
              key !== "vaultId" &&
              key !== "createdAt" &&
              key !== "updatedAt" &&
              key !== "isFavorite"
            ) {
              if (key === "icon" || key === "iconColor") {
                decrypted[key] = value;
              } else {
                try {
                  if (isEnvelopeEncryption(value)) {
                    const parsed = JSON.parse(value);
                    decrypted[key] = await decryptEnvelopeWithKey(parsed, encryptionKey);
                  }
                } catch {
                  decrypted[key] = "";
                }
              }
            }
          }
          setFormData((prev) => ({ ...prev, ...decrypted }));
        } catch (err) {
          console.error("Error decrypting credential:", err);
        }
      };
      decryptFields();
    }
  }, [editingCredential, encryptionKey]);

  const handleCopy = async (text: string, field: string) => {
    await navigator.clipboard.writeText(text);
    setCopied({ ...copied, [field]: true });
    setTimeout(() => setCopied({ ...copied, [field]: false }), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    if (credentialType === "APP" && authenticatorOnly) {
      if (!formData.totpSecret.trim()) {
        setError(t(K.credentials.form.errTotpRequired));
        setIsSubmitting(false);
        return;
      }
    }

    // For bank credentials, require at least one password field
    if (credentialType === "BANK") {
      const hasPassword =
        formData.netbankPassword ||
        formData.atmPin ||
        formData.upiPin ||
        formData.mobileAppPin ||
        formData.mobileTransactionPin;

      if (!hasPassword) {
        setError(t(K.credentials.form.errBankPasswordRequired));
        setIsSubmitting(false);
        return;
      }
    }

    try {
      // Encrypt sensitive fields with versioned envelope encryption (KEK + DEK + AES-256-GCM);
      // icon/iconColor are stored as plaintext UI hints
      const encryptedData: Record<string, string | null> = {};
      for (const [key, value] of Object.entries(formData)) {
        if (key === "icon" || key === "iconColor") {
          if (value) {
            encryptedData[key] = value;
          } else if (authenticatorOnly && key === "icon" && !editingCredential) {
            encryptedData[key] = "shield";
          } else if (editingCredential) {
            encryptedData[key] = null;
          }
        } else if (key === "password" && authenticatorOnly && !value) {
          // API requires a non-empty encrypted password payload even for TOTP-only entries
          const envelope = await encryptEnvelopeWithKey("", encryptionKey, vaultSalt || undefined);
          encryptedData[key] = JSON.stringify(envelope);
        } else if (value) {
          const envelope = await encryptEnvelopeWithKey(
            value,
            encryptionKey,
            vaultSalt || undefined,
          );
          encryptedData[key] = JSON.stringify(envelope);
        } else if (editingCredential) {
          // When editing, send null for cleared fields so backend removes the old stored value
          encryptedData[key] = null;
        }
      }

      const endpoint = credentialType === "APP" ? "/api/passwords/app" : "/api/passwords/bank";
      const method = editingCredential ? "PUT" : "POST";
      const url = editingCredential ? `${endpoint}/${editingCredential.id}` : endpoint;

      const response = await fetch(url, {
        method,
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(encryptedData),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || t(K.credentials.form.errSaveFailed));
      }

      onSave();
      onClose();
      setFormData({
        name: "",
        url: "",
        username: "",
        password: "",
        totpSecret: "",
        netbankPassword: "",
        atmPin: "",
        upiPin: "",
        mobileAppPin: "",
        mobileTransactionPin: "",
        icon: "",
        iconColor: "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t(K.credentials.form.errSaveFailed));
    } finally {
      setIsSubmitting(false);
    }
  };

  const togglePasswordVisibility = (field: string) => {
    setShowPasswords({ ...showPasswords, [field]: !showPasswords[field] });
  };

  const selectIcon = (name: string, color?: string) => {
    setFormData((prev) => ({ ...prev, icon: name, iconColor: color || prev.iconColor }));
  };

  const renderPasswordField = (label: string, field: keyof typeof formData, required = false) => {
    const isSecretField = field === "password" || field === "netbankPassword";
    const strengthInfo = isSecretField ? computePasswordStrength(formData[field]) : null;
    const strengthLabels = [
      "",
      t(K.credentials.form.strengthVeryWeak),
      t(K.credentials.form.strengthWeak),
      t(K.credentials.form.strengthFair),
      t(K.credentials.form.strengthStrong),
    ];
    const strengthLabel = strengthInfo ? strengthLabels[strengthInfo.strength] : "";

    return (
      <div className="space-y-2">
        <Label htmlFor={field}>
          {label} {required && <span className="text-danger">*</span>}
        </Label>
        <div className="relative">
          <Input
            id={field}
            type={showPasswords[field] ? "text" : field === "username" ? "text" : "password"}
            value={formData[field]}
            onChange={(e) => setFormData({ ...formData, [field]: e.target.value })}
            placeholder={t(K.credentials.form.enterPlaceholder, {
              label: label.toLowerCase(),
            })}
            className="pr-20"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1">
            {field !== "username" && (
              <button
                type="button"
                onClick={() => togglePasswordVisibility(field)}
                className="p-1 text-text-muted hover:text-text-primary"
                title={
                  showPasswords[field]
                    ? t(K.credentials.form.hidePassword)
                    : t(K.credentials.form.showPassword)
                }
              >
                {showPasswords[field] ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            )}
            {formData[field] && (
              <button
                type="button"
                onClick={() => handleCopy(formData[field], field)}
                className="p-1 text-text-muted hover:text-text-primary"
                title={t(K.credentials.card.copyToClipboard)}
              >
                {copied[field] ? (
                  <Check className="h-4 w-4 text-success" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        </div>
        {strengthInfo && formData[field] && (
          <div className="mt-1 space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-text-muted">{t(K.credentials.form.passwordStrength)}</span>
              <span className="font-medium text-text-secondary">{strengthLabel}</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((step) => (
                <span
                  key={step}
                  className={`h-1.5 rounded-full transition-colors ${
                    step <= strengthInfo.strength ? strengthInfo.colorClass : "bg-surface-muted"
                  }`}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderTotpField = () => (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label htmlFor="totpSecret">
          {t(K.credentials.form.totpLabel)}{" "}
          {authenticatorOnly && <span className="text-danger">*</span>}
        </Label>
        <span className="text-[11px] text-text-muted">
          {authenticatorOnly
            ? t(K.credentials.form.totpRequired)
            : t(K.credentials.form.totpOptional)}
        </span>
      </div>
      <div className="relative">
        <Input
          id="totpSecret"
          type={showPasswords.totpSecret ? "text" : "password"}
          value={formData.totpSecret}
          onChange={(e) => {
            const val = e.target.value;
            const parsed = parseOtpAuthUri(val);
            setFormData({
              ...formData,
              totpSecret: parsed?.secret ? parsed.secret : val,
            });
          }}
          placeholder={t(K.credentials.form.totpPlaceholder)}
          className="pr-20 font-mono text-xs"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1">
          <button
            type="button"
            onClick={() => togglePasswordVisibility("totpSecret")}
            className="p-1 text-text-muted hover:text-text-primary"
            title={
              showPasswords.totpSecret
                ? t(K.credentials.form.hideTotp)
                : t(K.credentials.form.showTotp)
            }
          >
            {showPasswords.totpSecret ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
          {formData.totpSecret && (
            <button
              type="button"
              onClick={() => handleCopy(formData.totpSecret, "totpSecret")}
              className="p-1 text-text-muted hover:text-text-primary"
              title={t(K.credentials.card.copyToClipboard)}
            >
              {copied.totpSecret ? (
                <Check className="h-4 w-4 text-success" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          )}
        </div>
      </div>
      <p className="text-[11px] text-text-muted">{t(K.credentials.form.totpHint)}</p>
    </div>
  );

  return (
    <Blade
      open={isOpen}
      onClose={onClose}
      title={
        authenticatorOnly
          ? editingCredential
            ? t(K.credentials.form.titleEdit2fa)
            : t(K.credentials.form.titleAdd2fa)
          : editingCredential
            ? credentialType === "APP"
              ? t(K.credentials.form.titleEditApp)
              : t(K.credentials.form.titleEditBank)
            : credentialType === "APP"
              ? t(K.credentials.form.titleAddApp)
              : t(K.credentials.form.titleAddBank)
      }
      description={
        authenticatorOnly
          ? t(K.credentials.form.desc2fa)
          : editingCredential
            ? t(K.credentials.form.descEdit)
            : t(K.credentials.form.descAdd)
      }
      icon={<Lock className="h-5 w-5" />}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t(K.credentials.form.cancel)}
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting
              ? t(K.credentials.form.saving)
              : editingCredential
                ? t(K.credentials.form.update)
                : t(K.credentials.form.save)}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert variant="danger">
            <p className="text-xs">{error}</p>
          </Alert>
        )}

        <div className="space-y-2">
          <Label htmlFor="name">
            {t(K.credentials.form.name)} <span className="text-danger">*</span>
          </Label>
          <Input
            id="name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            placeholder={
              credentialType === "APP"
                ? t(K.credentials.form.namePlaceholderApp)
                : t(K.credentials.form.namePlaceholderBank)
            }
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="icon">{t(K.credentials.form.icon)}</Label>
          <div className="grid grid-cols-6 gap-2">
            {AVAILABLE_ICONS.map(({ name: iconName, Component: Icon }) => (
              <button
                key={iconName}
                type="button"
                onClick={() => selectIcon(iconName)}
                className={cn(
                  "flex h-9 w-full items-center justify-center rounded-md border transition-colors",
                  formData.icon === iconName
                    ? "border-brand bg-brand/10 text-brand"
                    : "border-border-subtle text-text-muted hover:border-text-muted hover:bg-surface-muted",
                )}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="iconColor">{t(K.credentials.form.iconColor)}</Label>
            <div className="flex items-center gap-2.5">
              <input
                id="iconColor"
                type="color"
                value={formData.iconColor || "#2563eb"}
                onChange={(e) => setFormData({ ...formData, iconColor: e.target.value })}
                className="h-9 w-12 cursor-pointer rounded-lg border border-border-subtle bg-surface p-1"
              />
              <span className="font-mono text-xs text-text-muted">
                {formData.iconColor || "#2563eb"}
              </span>
            </div>
          </div>
        </div>

        {credentialType === "APP" && (
          <div className="space-y-2">
            <Label htmlFor="url">{t(K.credentials.form.url)}</Label>
            <Input
              id="url"
              value={formData.url}
              onChange={(e) => setFormData({ ...formData, url: e.target.value })}
              placeholder={t(K.credentials.form.urlPlaceholder)}
            />
          </div>
        )}

        {renderPasswordField(t(K.credentials.form.username), "username", true)}

        {credentialType === "APP" ? (
          authenticatorOnly ? (
            <>
              {renderTotpField()}
              {renderPasswordField(t(K.credentials.form.passwordOptional), "password", false)}
            </>
          ) : (
            <>
              {renderPasswordField(t(K.credentials.form.password), "password", true)}
              {renderTotpField()}
            </>
          )
        ) : (
          <>
            {renderPasswordField(t(K.credentials.form.netbankPassword), "netbankPassword")}
            {renderPasswordField(t(K.credentials.form.atmPin), "atmPin")}
            {renderPasswordField(t(K.credentials.form.upiPin), "upiPin")}
            {renderPasswordField(t(K.credentials.form.mobileAppPin), "mobileAppPin")}
            {renderPasswordField(
              t(K.credentials.form.mobileTransactionPin),
              "mobileTransactionPin",
            )}
          </>
        )}
      </form>
    </Blade>
  );
}

function cn(...classes: (string | boolean | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
