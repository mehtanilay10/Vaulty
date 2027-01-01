"use client";

import { Building2, Globe, KeyRound, Lock, ShieldCheck, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { PasswordCard } from "@/components/my-vault/credentials/PasswordCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import {
  decryptFamilyPrivateKey,
  ensureFamilyKeyPair,
  rotateFamilyKeyPair,
  unwrapVaultKeyWithPrivateKey,
} from "@/lib/family-crypto";
import { usePasswordVault } from "@/lib/password-context";
import { useVaultAutoUnlock } from "@/lib/use-vault-auto-unlock";
import type { Credential } from "@/types/credentials";

interface SharedCredentialData {
  id: string;
  vaultId: string;
  name: string;
  username: string;
  url?: string | null;
  password?: string | null;
  netbankPassword?: string | null;
  atmPin?: string | null;
  upiPin?: string | null;
  mobileAppPin?: string | null;
  mobileTransactionPin?: string | null;
  isFavorite: boolean;
  icon?: string | null;
  iconColor?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface FamilyCredentialGroup {
  membershipId: string;
  owner: {
    id: string;
    name: string | null;
    email: string | null;
    image: string | null;
  } | null;
  vaultId: string | null;
  wrappedKey: string | null;
  keyVersion: number | null;
  keyUpdatedAt: string | null;
  appCredentials: SharedCredentialData[];
  bankCredentials: SharedCredentialData[];
}

type KeyState = "idle" | "locked" | "preparing" | "ready" | "error";

function ownerName(group: FamilyCredentialGroup, fallback: string) {
  return group.owner?.name || group.owner?.email || fallback;
}

export function FamilyCredentialsClient({
  hasVault,
  initialGroups,
}: {
  hasVault: boolean;
  initialGroups: FamilyCredentialGroup[];
}) {
  const { t } = useTranslation();
  const { isUnlocked, encryptionKey } = usePasswordVault();
  const { appUnlocked } = useVaultAutoUnlock();

  const [groups] = useState(initialGroups);
  const [ownerKeys, setOwnerKeys] = useState<Record<string, CryptoKey>>({});
  const [failedMemberships, setFailedMemberships] = useState<string[]>([]);
  const [asyncKeyState, setAsyncKeyState] = useState<"preparing" | "ready" | "error">("preparing");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const anyWrappedKey = groups.some((group) => !!group.wrappedKey);
  const canSyncKeys =
    hasVault && anyWrappedKey && appUnlocked && isUnlocked && Boolean(encryptionKey);
  const keyState: KeyState =
    !hasVault || !anyWrappedKey
      ? "idle"
      : !appUnlocked || !isUnlocked || !encryptionKey
        ? "locked"
        : asyncKeyState;

  const syncKey = canSyncKeys ? `${groups.map((g) => g.membershipId).join(",")}` : "";
  const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
  if (syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    if (syncKey) {
      setAsyncKeyState("preparing");
      setErrorMessage(null);
    }
  }

  useEffect(() => {
    if (!canSyncKeys || !encryptionKey) {
      return;
    }

    let cancelled = false;

    const prepare = async () => {
      try {
        const headers = csrfHeaders({ "Content-Type": "application/json" });
        const keyData = await ensureFamilyKeyPair(encryptionKey, headers);

        if (!keyData?.encryptedPrivateKey || !keyData.privateKeyIv) {
          throw new Error(t(K.family.credentials.familyKeyMissing));
        }

        let privateKey;
        try {
          privateKey = await decryptFamilyPrivateKey(
            keyData.encryptedPrivateKey,
            keyData.privateKeyIv,
            encryptionKey,
          );
        } catch {
          // The private key was encrypted with an old master password. Rotate
          // it; owners will re-wrap their keys on their next Family visit.
          const rotated = await rotateFamilyKeyPair(encryptionKey, headers);
          if (!rotated?.encryptedPrivateKey || !rotated.privateKeyIv) {
            throw new Error(t(K.family.credentials.rotateFailed));
          }
          privateKey = await decryptFamilyPrivateKey(
            rotated.encryptedPrivateKey,
            rotated.privateKeyIv,
            encryptionKey,
          );
        }

        const unwrapped: Record<string, CryptoKey> = {};
        const failed: string[] = [];

        for (const group of groups) {
          if (!group.wrappedKey) continue;
          try {
            unwrapped[group.membershipId] = await unwrapVaultKeyWithPrivateKey(
              group.wrappedKey,
              privateKey,
            );
          } catch (error) {
            console.error("Failed to unwrap family credential key:", error);
            failed.push(group.membershipId);
          }
        }

        if (!cancelled) {
          setOwnerKeys(unwrapped);
          setFailedMemberships(failed);
          setAsyncKeyState("ready");
        }
      } catch (error) {
        console.error("Failed to prepare family credential keys:", error);
        if (!cancelled) {
          setErrorMessage(
            error instanceof Error ? error.message : t(K.family.credentials.prepareFailed),
          );
          setAsyncKeyState("error");
        }
      }
    };

    void prepare();

    return () => {
      cancelled = true;
    };
  }, [canSyncKeys, encryptionKey, groups, t]);

  return (
    <>
      <PageHeader
        title={t(K.family.credentials.title)}
        icon={<KeyRound className="h-5 w-5" />}
        actions={
          <Link
            href="/planning-sharing/family"
            className="btn btn-secondary inline-flex h-9 items-center gap-2 px-3.5 text-[13px]"
          >
            {t(K.family.credentials.manageFamily)}
          </Link>
        }
      />

      <div className="mt-6 space-y-4">
        {groups.length === 0 && (
          <Card>
            <EmptyState
              icon={<KeyRound className="h-6 w-6" />}
              title={t(K.family.credentials.noSharedTitle)}
              description={t(K.family.credentials.noSharedDesc)}
              action={
                <Link
                  href="/planning-sharing/family"
                  className="btn btn-primary inline-flex h-9 items-center gap-2 px-3.5 text-[13px]"
                >
                  {t(K.family.credentials.goToFamily)}
                </Link>
              }
            />
          </Card>
        )}

        {groups.length > 0 && !hasVault && (
          <Alert variant="warning">
            {t(K.family.credentials.needVaultPre)}{" "}
            <Link href="/my-vault/credentials" className="font-semibold underline">
              {t(K.family.credentials.needVaultLink)}
            </Link>{" "}
            {t(K.family.credentials.needVaultPost)}
          </Alert>
        )}

        {keyState === "locked" && (
          <Alert variant="info">{t(K.family.credentials.lockedInfo)}</Alert>
        )}

        {keyState === "preparing" && (
          <Card className="flex items-center justify-center gap-3 p-8 text-[13px] text-text-muted">
            <LoadingSpinner />
            {t(K.family.credentials.preparing)}
          </Card>
        )}

        {keyState === "error" && (
          <Alert variant="danger">{errorMessage || t(K.family.credentials.prepareFailed)}</Alert>
        )}

        {groups.map((group) => {
          const ownerKey = ownerKeys[group.membershipId];
          const failed = failedMemberships.includes(group.membershipId);
          const ownerDisplayName = ownerName(group, t(K.family.credentials.familyMember));
          const apps: Credential[] = group.appCredentials.map((credential) => ({
            ...credential,
            type: "APP" as const,
          }));
          const banks: Credential[] = group.bankCredentials.map((credential) => ({
            ...credential,
            type: "BANK" as const,
          }));

          return (
            <section key={group.membershipId} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info" className="gap-1">
                  <User className="h-3 w-3" />
                  {t(K.family.credentials.ownerLabel, { name: ownerDisplayName })}
                </Badge>
                <Badge variant="default" className="gap-1">
                  <Lock className="h-3 w-3" />
                  {t(K.family.credentials.readOnly)}
                </Badge>
                {ownerKey && (
                  <Badge variant="success" className="gap-1">
                    <ShieldCheck className="h-3 w-3" />
                    {t(K.family.credentials.decryptedLocally)}
                  </Badge>
                )}
              </div>

              {!group.wrappedKey && (
                <Alert variant="warning">
                  {t(K.family.credentials.keyNotShared, { name: ownerDisplayName })}
                </Alert>
              )}

              {group.wrappedKey && !ownerKey && keyState !== "preparing" && (
                <Alert variant={failed ? "danger" : "info"}>
                  {failed
                    ? t(K.family.credentials.keyDecryptFailed)
                    : t(K.family.credentials.keyWaiting)}
                </Alert>
              )}

              {ownerKey && (
                <div className="space-y-4">
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-text-secondary">
                      <Globe className="h-3.5 w-3.5" />
                      {t(K.family.credentials.appCredentials)}
                      <Badge variant="default">{apps.length}</Badge>
                    </div>
                    {apps.length === 0 ? (
                      <Card className="p-4 text-[12px] text-text-muted">
                        {t(K.family.credentials.noAppCreds)}
                      </Card>
                    ) : (
                      <div className="grid grid-cols-1 gap-3">
                        {apps.map((credential) => (
                          <PasswordCard
                            key={credential.id}
                            credential={credential}
                            type="APP"
                            encryptionKey={ownerKey}
                            readOnly
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-text-secondary">
                      <Building2 className="h-3.5 w-3.5" />
                      {t(K.family.credentials.bankCredentials)}
                      <Badge variant="default">{banks.length}</Badge>
                    </div>
                    {banks.length === 0 ? (
                      <Card className="p-4 text-[12px] text-text-muted">
                        {t(K.family.credentials.noBankCreds)}
                      </Card>
                    ) : (
                      <div className="grid grid-cols-1 gap-3">
                        {banks.map((credential) => (
                          <PasswordCard
                            key={credential.id}
                            credential={credential}
                            type="BANK"
                            encryptionKey={ownerKey}
                            readOnly
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
