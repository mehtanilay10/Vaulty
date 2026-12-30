"use client";

import { ArrowLeft, Check, Clock, Mail, ShieldCheck, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { FamilyModuleBadges } from "@/components/planning-sharing/family/FamilyModuleBadges";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import type { FamilyInvitationSummary } from "@/types/family";

const FAMILY_STATUS_LABEL_KEYS: Record<FamilyInvitationSummary["status"], TranslationKey> = {
  PENDING: K.family.statusPending,
  ACCEPTED: K.family.statusAccepted,
  REJECTED: K.family.statusRejected,
  REVOKED: K.family.statusRevoked,
  EXPIRED: K.family.statusExpired,
};

export function FamilyAcceptClient({
  token,
  invitation,
  currentEmail,
  emailMatches,
  error,
}: {
  token: string;
  invitation: FamilyInvitationSummary | null;
  currentEmail: string | null;
  emailMatches: boolean;
  error: { title: TranslationKey; message: TranslationKey } | null;
}) {
  const { t, formatDate } = useTranslation();
  const router = useRouter();
  const [busy, setBusy] = useState<"accept" | "reject" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const respond = async (action: "accept" | "reject") => {
    if (!token) return;

    setBusy(action);
    setMessage(null);

    try {
      const response = await fetch(`/api/family/invitations/${action}`, {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ token }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || t(K.family.accept.respondFailed));
      }

      if (action === "accept") {
        router.push("/planning-sharing/family");
        router.refresh();
      } else {
        router.push("/planning-sharing/family");
        router.refresh();
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t(K.family.accept.respondFailedGeneric));
    } finally {
      setBusy(null);
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-xl">
        <PageHeader title={t(error.title)} icon={<UserPlus className="h-5 w-5" />} />
        <Card className="mt-6 text-center">
          <div className="flex flex-col items-center gap-3 py-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-warning/25 bg-warning-subtle text-warning">
              <Mail className="h-6 w-6" />
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-text-muted">
              {t(error.message)}
            </p>
            <Link
              href="/planning-sharing/family"
              className="btn btn-secondary mt-2 inline-flex h-9 items-center gap-2 px-3.5 text-[13px]"
            >
              <ArrowLeft className="h-4 w-4" />
              {t(K.family.accept.goToFamily)}
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (!invitation) return null;

  const isPending = invitation.status === "PENDING";
  const canRespond = isPending && emailMatches;

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t(K.family.accept.title)} icon={<UserPlus className="h-5 w-5" />} />

      <Card className="mt-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-text-muted">{t(K.family.accept.invitedBy)}</p>
            <p className="mt-0.5 truncate text-[15px] font-semibold text-text-primary">
              {invitation.owner?.name ||
                invitation.owner?.email ||
                t(K.family.accept.fallbackOwner)}
            </p>
            {invitation.owner?.email && (
              <p className="truncate text-[12px] text-text-muted">{invitation.owner.email}</p>
            )}
          </div>
          <Badge
            variant={
              invitation.status === "PENDING"
                ? "warning"
                : invitation.status === "ACCEPTED"
                  ? "success"
                  : "default"
            }
          >
            {t(FAMILY_STATUS_LABEL_KEYS[invitation.status])}
          </Badge>
        </div>

        <div className="mt-5">
          <p className="mb-2 text-xs font-medium text-text-muted">
            {t(K.family.accept.modulesView)}
          </p>
          <FamilyModuleBadges flags={invitation} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-border-subtle pt-3 text-[11px] text-text-muted">
          <span className="flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5" />
            {t(K.family.accept.invitationFor, { email: invitation.email })}
          </span>
          <span className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            {t(K.family.accept.expires, {
              date: formatDate(invitation.expiresAt, {
                month: "short",
                day: "numeric",
                year: "numeric",
                timeZone: "UTC",
              }),
            })}
          </span>
        </div>

        {message && (
          <div className="mt-4">
            <Alert variant="danger">{message}</Alert>
          </div>
        )}

        {isPending && !emailMatches && (
          <div className="mt-4">
            <Alert variant="warning">
              {t(K.family.accept.mismatchPre)}{" "}
              <strong>{currentEmail || t(K.family.accept.unknownAccount)}</strong>
              {t(K.family.accept.mismatchMid)} <strong>{invitation.email}</strong>
              {t(K.family.accept.mismatchPost)}
            </Alert>
          </div>
        )}

        {!isPending && (
          <div className="mt-4">
            <Alert variant={invitation.status === "ACCEPTED" ? "success" : "info"}>
              {invitation.status === "ACCEPTED"
                ? t(K.family.accept.alreadyAccepted)
                : invitation.status === "EXPIRED"
                  ? t(K.family.accept.expired)
                  : t(K.family.accept.noLongerPending)}
            </Alert>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2 border-t border-border-subtle pt-4 sm:flex-row sm:justify-end">
          {canRespond ? (
            <>
              <Button variant="secondary" onClick={() => respond("reject")} disabled={!!busy}>
                <X className="h-4 w-4" />
                {busy === "reject" ? t(K.family.accept.declining) : t(K.family.accept.decline)}
              </Button>
              <Button onClick={() => respond("accept")} disabled={!!busy}>
                <Check className="h-4 w-4" />
                {busy === "accept" ? t(K.family.accept.accepting) : t(K.family.accept.accept)}
              </Button>
            </>
          ) : (
            <Link
              href="/planning-sharing/family"
              className="btn btn-secondary inline-flex h-9 items-center justify-center gap-2 px-3.5 text-[13px]"
            >
              <ArrowLeft className="h-4 w-4" />
              {t(K.family.accept.goToFamily)}
            </Link>
          )}
        </div>
      </Card>

      <div className="mt-4 flex items-start gap-2 text-[11px] leading-relaxed text-text-muted">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{t(K.family.accept.readOnlyNote)}</span>
      </div>
    </div>
  );
}
