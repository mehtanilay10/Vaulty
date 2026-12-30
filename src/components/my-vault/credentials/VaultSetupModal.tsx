"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Modal } from "@/components/ui/Modal";
import { K, useTranslation } from "@/i18n";
import { generateSalt, masterPasswordRuleKeys, validateMasterPassword } from "@/lib/crypto";
import { csrfHeaders } from "@/lib/csrf-client";

interface VaultSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSetupComplete: (masterPassword: string, salt: string, vaultId: string) => void;
}

export function VaultSetupModal({ isOpen, onClose, onSetupComplete }: VaultSetupModalProps) {
  const { t } = useTranslation();
  const [masterPassword, setMasterPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors([]);

    // Validate password strength
    const validation = validateMasterPassword(masterPassword);
    if (!validation.isValid) {
      setErrors(
        masterPasswordRuleKeys(masterPassword).map((key) => t(`common.passwordRules.${key}`)),
      );
      return;
    }

    // Check passwords match
    if (masterPassword !== confirmPassword) {
      setErrors([t(K.credentials.vaultSetup.errMismatch)]);
      return;
    }

    setIsSubmitting(true);

    try {
      // Generate salt for encryption
      const salt = await generateSalt();

      // Send plain password to API (server will hash with bcrypt)
      const response = await fetch("/api/passwords/setup", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          masterPassword,
          encryptionSalt: salt,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || t(K.credentials.vaultSetup.errSetupFailed));
      }

      const data = await response.json();

      // Pass master password and salt to parent (for key derivation)
      onSetupComplete(masterPassword, salt, data.vaultId);

      // Reset form and close modal
      setMasterPassword("");
      setConfirmPassword("");
      onClose();
    } catch (error) {
      setErrors([
        error instanceof Error ? error.message : t(K.credentials.vaultSetup.errSetupFailed),
      ]);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal open={isOpen} onClose={onClose} title={t(K.credentials.vaultSetup.title)}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="masterPassword">{t(K.credentials.vaultSetup.masterPassword)}</Label>
          <div className="relative">
            <Input
              id="masterPassword"
              type={showPassword ? "text" : "password"}
              value={masterPassword}
              onChange={(e) => setMasterPassword(e.target.value)}
              placeholder={t(K.credentials.vaultSetup.masterPlaceholder)}
              className="pr-10"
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
          <p className="text-xs text-text-muted">{t(K.credentials.vaultSetup.masterDesc)}</p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">{t(K.credentials.vaultSetup.confirmPassword)}</Label>
          <div className="relative">
            <Input
              id="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t(K.credentials.vaultSetup.confirmPlaceholder)}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
            >
              {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {errors.length > 0 && (
          <Alert variant="danger">
            <ul className="list-disc list-inside space-y-1">
              {errors.map((error, i) => (
                <li key={i} className="text-xs">
                  {error}
                </li>
              ))}
            </ul>
          </Alert>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t(K.credentials.vaultSetup.cancel)}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? t(K.credentials.vaultSetup.settingUp)
              : t(K.credentials.vaultSetup.createVault)}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
