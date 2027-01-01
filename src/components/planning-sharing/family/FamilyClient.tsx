"use client";

import {
  ArrowRight,
  Bell,
  Check,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  StickyNote,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { EmergencyAccessPanel } from "@/components/planning-sharing/family/EmergencyAccessPanel";
import { FamilyModuleBadges } from "@/components/planning-sharing/family/FamilyModuleBadges";
import { FamilyModulePicker } from "@/components/planning-sharing/family/FamilyModulePicker";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Blade } from "@/components/ui/Blade";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton } from "@/components/ui/CommandBar";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatCard } from "@/components/ui/StatCard";
import { formatDateValue, K, type Locale, type TranslationKey, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import { ensureFamilyKeyPair, syncOwnedFamilyCredentialKeys } from "@/lib/family-crypto";
import { usePasswordVault } from "@/lib/password-context";
import { useVaultAutoUnlock } from "@/lib/use-vault-auto-unlock";
import { cn } from "@/lib/utils";
import {
  emptyFamilyModuleFlags,
  type FamilyInvitationSummary,
  type FamilyMembershipSummary,
  type FamilyModuleFlags,
  type FamilyOverview,
} from "@/types/family";

type SharingTarget =
  | { kind: "invite" }
  | { kind: "invitation"; invitation: FamilyInvitationSummary }
  | { kind: "membership"; membership: FamilyMembershipSummary };

type KeyState = "idle" | "syncing" | "ready" | "locked" | "no-vault" | "error";

function displayName(
  user:
    | {
        name: string | null;
        email: string | null;
      }
    | null
    | undefined,
  fallback = "Family member",
) {
  return user?.name || user?.email || fallback;
}

function initials(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function formatDate(value: string, locale: Locale) {
  return formatDateValue(locale, value, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

const STATUS_VARIANTS: Record<
  FamilyInvitationSummary["status"],
  "default" | "success" | "warning" | "danger" | "info"
> = {
  PENDING: "warning",
  ACCEPTED: "success",
  REJECTED: "default",
  REVOKED: "default",
  EXPIRED: "danger",
};

const STATUS_LABEL_KEYS: Record<FamilyInvitationSummary["status"], TranslationKey> = {
  PENDING: K.family.statusPending,
  ACCEPTED: K.family.statusAccepted,
  REJECTED: K.family.statusRejected,
  REVOKED: K.family.statusRevoked,
  EXPIRED: K.family.statusExpired,
};

export function FamilyClient({ overview }: { overview: FamilyOverview }) {
  const { t, locale } = useTranslation();
  const { confirmAction } = useFeedback();
  const router = useRouter();
  const { isUnlocked, encryptionKey } = usePasswordVault();
  const { appUnlocked } = useVaultAutoUnlock();

  const [sharingTarget, setSharingTarget] = useState<SharingTarget | null>(null);
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [flags, setFlags] = useState<FamilyModuleFlags>(emptyFamilyModuleFlags());
  const [inviteEmail, setInviteEmail] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    variant: "success" | "warning" | "danger" | "info";
    message: string;
  } | null>(null);
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [asyncKeyState, setAsyncKeyState] = useState<"syncing" | "ready" | "error">("syncing");

  const credentialSharingActive = useMemo(() => {
    return (
      overview.ownedMemberships.some((membership) => membership.shareCredentials) ||
      overview.receivedMemberships.some((membership) => membership.shareCredentials) ||
      overview.sentInvitations.some(
        (invitation) => invitation.status === "PENDING" && invitation.shareCredentials,
      ) ||
      overview.receivedInvitations.some((invitation) => invitation.shareCredentials)
    );
  }, [overview]);

  const canSyncFamilyKeys =
    credentialSharingActive &&
    overview.hasVault &&
    appUnlocked &&
    isUnlocked &&
    Boolean(encryptionKey);

  const keyState: KeyState = !credentialSharingActive
    ? "idle"
    : !overview.hasVault
      ? "no-vault"
      : !appUnlocked || !isUnlocked || !encryptionKey
        ? "locked"
        : asyncKeyState;

  const [prevCanSync, setPrevCanSync] = useState(canSyncFamilyKeys);
  if (canSyncFamilyKeys !== prevCanSync) {
    setPrevCanSync(canSyncFamilyKeys);
    if (canSyncFamilyKeys) {
      setAsyncKeyState("syncing");
    }
  }

  useEffect(() => {
    if (!canSyncFamilyKeys || !encryptionKey) {
      return;
    }

    const controller = new AbortController();

    (async () => {
      try {
        await ensureFamilyKeyPair(
          encryptionKey,
          csrfHeaders({ "Content-Type": "application/json" }),
          controller.signal,
        );
        await syncOwnedFamilyCredentialKeys(
          encryptionKey,
          csrfHeaders({ "Content-Type": "application/json" }),
          controller.signal,
        );
        if (!controller.signal.aborted) setAsyncKeyState("ready");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        console.error("Family credential key sync failed:", error);
        if (!controller.signal.aborted) setAsyncKeyState("error");
      }
    })();

    return () => {
      controller.abort();
    };
  }, [canSyncFamilyKeys, encryptionKey]);

  const openInvite = () => {
    setInviteEmail("");
    setModalError(null);
    setFlags(emptyFamilyModuleFlags());
    setSharingTarget({ kind: "invite" });
  };

  const openEditInvitation = (invitation: FamilyInvitationSummary) => {
    setFlags({
      shareDocuments: invitation.shareDocuments,
      shareWealth: invitation.shareWealth,
      shareCredentials: invitation.shareCredentials,
      shareReminders: invitation.shareReminders,
      shareNotes: invitation.shareNotes,
      shareEmails: invitation.shareEmails,
    });
    setSharingTarget({ kind: "invitation", invitation });
  };

  const openEditMembership = (membership: FamilyMembershipSummary) => {
    setFlags({
      shareDocuments: membership.shareDocuments,
      shareWealth: membership.shareWealth,
      shareCredentials: membership.shareCredentials,
      shareReminders: membership.shareReminders,
      shareNotes: membership.shareNotes,
      shareEmails: membership.shareEmails,
    });
    setSharingTarget({ kind: "membership", membership });
  };

  const closeSharingModal = () => {
    if (busy) return;
    setSharingTarget(null);
    setModalError(null);
  };

  async function request(url: string, method: string, body?: unknown) {
    const response = await fetch(url, {
      method,
      headers: csrfHeaders(body ? { "Content-Type": "application/json" } : undefined),
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || t(K.family.requestFailed));
    }
    return data;
  }

  const handleSubmitSharing = async () => {
    if (!sharingTarget) return;

    if (sharingTarget.kind === "invite") {
      const email = inviteEmail.trim();
      if (!email) {
        setModalError(t(K.family.emailRequired));
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setModalError(t(K.family.emailInvalid));
        return;
      }
    }

    setBusy(true);
    setBanner(null);
    setModalError(null);

    try {
      if (sharingTarget.kind === "invite") {
        const data = await request("/api/family/invitations", "POST", {
          email: inviteEmail.trim(),
          ...flags,
        });
        setBanner({
          variant: data.emailSent ? "success" : "warning",
          message: data.emailSent
            ? t(K.family.inviteSent, { email: inviteEmail.trim() })
            : t(K.family.inviteCreatedNoEmail),
        });
        setShareLink(data.inviteUrl ?? null);
        setInviteEmail("");
      } else if (sharingTarget.kind === "invitation") {
        await request(`/api/family/invitations/${sharingTarget.invitation.id}`, "PATCH", flags);
        setBanner({
          variant: "success",
          message: t(K.family.inviteUpdated),
        });
      } else {
        await request(`/api/family/members/${sharingTarget.membership.id}`, "PATCH", flags);
        setBanner({
          variant: "success",
          message: t(K.family.memberUpdated),
        });
      }

      setSharingTarget(null);
      setModalError(null);
      router.refresh();
    } catch (error) {
      setModalError(error instanceof Error ? error.message : t(K.family.requestFailed));
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (membership: FamilyMembershipSummary) => {
    if (
      !(await confirmAction({
        title: t(K.family.removeTitle),
        description: t(K.family.removeDesc, {
          name: displayName(membership.member, t(K.family.credentials.familyMember)),
        }),
        confirmLabel: t(K.family.removeConfirm),
        tone: "danger",
      }))
    )
      return;

    setActionId(membership.id);
    setBanner(null);
    try {
      await request(`/api/family/members/${membership.id}`, "DELETE");
      setBanner({
        variant: "success",
        message: t(K.family.removed, {
          name: displayName(membership.member, t(K.family.credentials.familyMember)),
        }),
      });
      router.refresh();
    } catch (error) {
      setBanner({
        variant: "danger",
        message: error instanceof Error ? error.message : t(K.family.revokeFailed),
      });
    } finally {
      setActionId(null);
    }
  };

  const handleCancelInvitation = async (invitation: FamilyInvitationSummary) => {
    if (
      !(await confirmAction({
        title: t(K.family.cancelInvTitle),
        description: t(K.family.cancelInvDesc, { email: invitation.email }),
        confirmLabel: t(K.family.cancelInvConfirm),
        tone: "danger",
      }))
    )
      return;

    setActionId(invitation.id);
    setBanner(null);
    try {
      await request(`/api/family/invitations/${invitation.id}`, "DELETE");
      setBanner({ variant: "success", message: t(K.family.inviteCancelled) });
      router.refresh();
    } catch (error) {
      setBanner({
        variant: "danger",
        message: error instanceof Error ? error.message : t(K.family.cancelFailed),
      });
    } finally {
      setActionId(null);
    }
  };

  const handleResend = async (invitation: FamilyInvitationSummary) => {
    setActionId(invitation.id);
    setBanner(null);
    try {
      const data = await request(`/api/family/invitations/${invitation.id}/resend`, "POST");
      setBanner({
        variant: data.emailSent ? "success" : "warning",
        message: data.emailSent
          ? t(K.family.resent, { email: invitation.email })
          : t(K.family.resentNoEmail),
      });
      setShareLink(data.inviteUrl ?? null);
      router.refresh();
    } catch (error) {
      setBanner({
        variant: "danger",
        message: error instanceof Error ? error.message : t(K.family.resendFailed),
      });
    } finally {
      setActionId(null);
    }
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setBanner({
        variant: "danger",
        message: t(K.family.copyFailed),
      });
    }
  };

  // Accepted invitations are represented by memberships, so only pending ones are listed here.
  const pendingInvitations = overview.sentInvitations.filter(
    (invitation) => invitation.status === "PENDING",
  );
  const expiredInvitations = overview.sentInvitations.filter(
    (invitation) => invitation.status === "EXPIRED",
  );
  const activeFamilyCount = overview.ownedMemberships.length;
  const pendingFamilyCount = pendingInvitations.length;
  const sharedWithYouCount = overview.receivedMemberships.length;
  const sharedWithYouTotalCount = sharedWithYouCount + overview.receivedInvitations.length;
  const sharedByYouCount = activeFamilyCount + pendingFamilyCount + expiredInvitations.length;

  const keyNotice = (() => {
    if (!credentialSharingActive) return null;
    if (keyState === "no-vault") {
      return {
        variant: "warning" as const,
        message: t(K.family.keyNoVault),
      };
    }
    if (keyState === "locked") {
      return {
        variant: "info" as const,
        message: t(K.family.keyLocked),
      };
    }
    if (keyState === "error") {
      return {
        variant: "danger" as const,
        message: t(K.family.keyError),
      };
    }
    if (keyState === "ready") {
      const waiting = overview.ownedMemberships.filter(
        (membership) => membership.shareCredentials && membership.hasFamilyPublicKey === false,
      );
      if (waiting.length > 0) {
        return {
          variant: "info" as const,
          message: t(K.family.keyWaitingFor, {
            names: waiting
              .map((membership) =>
                displayName(membership.member, t(K.family.credentials.familyMember)),
              )
              .join(", "),
          }),
        };
      }
    }
    return null;
  })();

  return (
    <>
      <div className="space-y-3">
        <PageHeader title={t(K.family.title)} icon={<Users className="h-5 w-5" />} />

        <CommandBar>
          <CommandBarButton
            primary
            icon={<UserPlus className="h-3.5 w-3.5 text-white" />}
            onClick={openInvite}
          >
            {t(K.family.addMember)}
          </CommandBarButton>
          <CommandBarButton
            icon={<ShieldAlert className="h-3.5 w-3.5" />}
            onClick={() => setEmergencyOpen(true)}
          >
            {t(K.family.emergency.title)}
          </CommandBarButton>
        </CommandBar>
      </div>

      <div className="mt-6 space-y-6">
        {banner && <Alert variant={banner.variant}>{banner.message}</Alert>}

        {shareLink && (
          <Card className="overflow-hidden border-rose-500/25 bg-rose-500/5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-text-primary">
                  {t(K.family.invitationLink)}
                </p>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  {t(K.family.invitationLinkDesc)}
                </p>
                <code className="mt-2 block truncate rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5 text-[11px] text-text-secondary">
                  {shareLink}
                </code>
              </div>
              <Button variant="secondary" onClick={() => copyLink(shareLink)} className="shrink-0">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? t(K.family.copied) : t(K.family.copyLink)}
              </Button>
            </div>
          </Card>
        )}

        {keyNotice && <Alert variant={keyNotice.variant}>{keyNotice.message}</Alert>}

        <section
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          aria-label={t(K.family.overviewAria)}
        >
          <StatCard
            label={t(K.family.statMembers)}
            value={activeFamilyCount}
            icon={<Users className="h-4 w-4" />}
            hint={t(K.family.statMembersHint)}
            tone="rose"
          />
          <StatCard
            label={t(K.family.statPending)}
            value={pendingFamilyCount}
            icon={<Mail className="h-4 w-4" />}
            hint={t(K.family.statPendingHint)}
            tone="amber"
          />
          <StatCard
            label={t(K.family.statSharedWithYou)}
            value={sharedWithYouCount}
            icon={<Lock className="h-4 w-4" />}
            hint={t(K.family.statSharedWithYouHint)}
            tone="violet"
          />
        </section>

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
          {/* Left Card Column: Data shared by you (Active + Pending + Expired clubbed with status pills) */}
          <Card className="space-y-4 p-5">
            <SectionHeader
              icon={<ShieldCheck className="h-4 w-4" />}
              title={t(K.family.sharedByYou)}
              description={t(K.family.sharedByYouDesc)}
              count={sharedByYouCount}
            />

            {sharedByYouCount > 0 ? (
              <div className="space-y-3">
                {overview.ownedMemberships.map((membership) => {
                  const memberName = displayName(membership.member);
                  return (
                    <div
                      key={membership.id}
                      className="rounded-xl border border-border-subtle bg-surface-muted/25 p-4 transition-colors hover:border-border"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-500/20 bg-rose-500/10 text-[12px] font-semibold text-rose-600 dark:text-rose-400">
                            {initials(memberName) || <Users className="h-4 w-4" />}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-[13px] font-semibold text-text-primary">
                                {memberName}
                              </p>
                              <Badge variant="success">
                                <Check className="h-3 w-3" />
                                {t(K.family.active)}
                              </Badge>
                            </div>
                            <p className="truncate text-[11px] text-text-muted">
                              {membership.member?.email || t(K.family.noEmail)}
                            </p>
                            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-text-muted">
                              <Clock className="h-3 w-3" />
                              {t(K.family.joined, {
                                date: formatDate(membership.createdAt, locale),
                              })}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 rounded-lg border border-border-subtle bg-surface p-3">
                        <p className="section-eyebrow">{t(K.family.canView)}</p>
                        <div className="mt-2">
                          <FamilyModuleBadges flags={membership} />
                        </div>
                        {membership.shareCredentials && (
                          <p
                            className={cn(
                              "mt-2.5 flex items-center gap-1.5 text-[11px]",
                              membership.hasCredentialKey ? "text-success" : "text-warning",
                            )}
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            {membership.hasCredentialKey
                              ? t(K.family.keyReady)
                              : membership.hasFamilyPublicKey === false
                                ? t(K.family.keyWaitingMember)
                                : t(K.family.keyPreparing)}
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3">
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-text-muted">
                          <Lock className="h-3 w-3" />
                          {t(K.family.readOnlyAccess)}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditMembership(membership)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            {t(K.family.editAccess)}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRevoke(membership)}
                            disabled={actionId === membership.id}
                            className="text-danger hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {t(K.family.remove)}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {pendingInvitations.map((invitation) => (
                  <div
                    key={invitation.id}
                    className="rounded-xl border border-border-subtle bg-surface-muted/25 p-4 transition-colors hover:border-border"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-text-muted">
                          <Mail className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-[13px] font-semibold text-text-primary">
                              {invitation.email}
                            </p>
                            <Badge variant={STATUS_VARIANTS[invitation.status]}>
                              {t(STATUS_LABEL_KEYS[invitation.status])}
                            </Badge>
                          </div>
                          <div className="mt-2">
                            <FamilyModuleBadges flags={invitation} />
                          </div>
                          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-text-muted">
                            <Clock className="h-3.5 w-3.5" />
                            {t(K.family.expires, {
                              date: formatDate(invitation.expiresAt, locale),
                            })}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap justify-end gap-1.5 border-t border-border-subtle pt-3">
                      {invitation.inviteUrl && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => copyLink(invitation.inviteUrl!)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {t(K.family.copyLink)}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleResend(invitation)}
                        disabled={actionId === invitation.id}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {t(K.family.resend)}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditInvitation(invitation)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {t(K.family.edit)}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCancelInvitation(invitation)}
                        disabled={actionId === invitation.id}
                        className="text-danger hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t(K.family.cancel)}
                      </Button>
                    </div>
                  </div>
                ))}

                {expiredInvitations.map((invitation) => (
                  <div
                    key={invitation.id}
                    className="rounded-xl border border-border-subtle bg-surface-subtle/50 p-4 transition-colors hover:border-border"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-danger-subtle text-danger">
                          <Clock className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-[13px] font-semibold text-text-primary">
                              {invitation.email}
                            </p>
                            <Badge variant={STATUS_VARIANTS[invitation.status]}>
                              {t(STATUS_LABEL_KEYS[invitation.status])}
                            </Badge>
                          </div>
                          <div className="mt-2">
                            <FamilyModuleBadges flags={invitation} />
                          </div>
                          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-text-muted">
                            <Clock className="h-3.5 w-3.5" />
                            {t(K.family.expiredOn, {
                              date: formatDate(invitation.expiresAt, locale),
                            })}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap justify-end gap-1.5 border-t border-border-subtle pt-3">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleResend(invitation)}
                        disabled={actionId === invitation.id}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {t(K.family.renewResend)}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCancelInvitation(invitation)}
                        disabled={actionId === invitation.id}
                        className="text-danger hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {t(K.family.delete)}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Users className="h-6 w-6" />}
                title={t(K.family.emptySharedTitle)}
                description={t(K.family.emptySharedDesc)}
                action={
                  <Button onClick={openInvite}>
                    <UserPlus className="h-4 w-4" />
                    {t(K.family.addFirstMember)}
                  </Button>
                }
              />
            )}
          </Card>

          {/* Right Card Column: Data shared with you */}
          <Card className="space-y-4 p-5">
            <SectionHeader
              icon={<Lock className="h-4 w-4" />}
              title={t(K.family.sharedWithYouTitle)}
              description={t(K.family.sharedWithYouDesc)}
              count={sharedWithYouTotalCount}
            />

            {overview.receivedInvitations.length > 0 && (
              <div className="rounded-xl border border-warning/25 bg-warning-subtle/30 p-4">
                <p className="text-[13px] font-semibold text-text-primary">
                  {t(K.family.pendingInvTitle, { email: overview.email ?? "" })}
                </p>
                <div className="mt-3 space-y-2">
                  {overview.receivedInvitations.map((invitation) => (
                    <div
                      key={invitation.id}
                      className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-[12px] font-medium text-text-primary">
                          {displayName(invitation.owner)}
                        </p>
                        <div className="mt-1">
                          <FamilyModuleBadges flags={invitation} />
                        </div>
                      </div>
                      {invitation.inviteUrl && (
                        <Link
                          href={invitation.inviteUrl.replace(/^https?:\/\/[^/]+/, "")}
                          className="btn btn-primary inline-flex h-8 items-center justify-center gap-2 px-2.5 text-xs"
                        >
                          {t(K.family.reviewInvitation)}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {overview.receivedMemberships.length > 0 && (
              <div className="space-y-3">
                {overview.receivedMemberships.map((membership) => {
                  const ownerName = displayName(membership.owner);
                  return (
                    <div
                      key={membership.id}
                      className="rounded-xl border border-border-subtle bg-surface-muted/25 p-4 transition-colors hover:border-border-strong"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand/20 bg-brand-subtle text-[12px] font-semibold text-brand">
                            {initials(ownerName) || <Users className="h-4 w-4" />}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-semibold text-text-primary">
                              {ownerName}
                            </p>
                            <p className="truncate font-mono text-[11px] text-text-muted">
                              {membership.owner?.email || t(K.family.noEmail)}
                            </p>
                          </div>
                        </div>
                        <Badge variant="info">{t(K.family.credentials.readOnly)}</Badge>
                      </div>

                      <div className="mt-4">
                        <p className="section-eyebrow">{t(K.family.openSharedSpace)}</p>
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {membership.shareDocuments && (
                            <Link
                              href={`/planning-sharing/family/${membership.ownerId}/documents`}
                              className="group flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2.5 text-xs font-medium text-text-secondary transition-[background-color,border-color,color] duration-150 hover:border-brand/40 hover:bg-brand-subtle/40 hover:text-brand"
                            >
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-subtle text-brand">
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                              </span>
                              <span className="truncate">
                                {t(K.family.modules.documents.label)}
                              </span>
                              <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                          )}
                          {membership.shareWealth && (
                            <Link
                              href={`/planning-sharing/family/${membership.ownerId}/wealth`}
                              className="group flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2.5 text-xs font-medium text-text-secondary transition-[background-color,border-color,color] duration-150 hover:border-success/40 hover:bg-success-subtle/40 hover:text-success"
                            >
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-success-subtle text-success">
                                <Wallet className="h-3.5 w-3.5 shrink-0" />
                              </span>
                              <span className="truncate">{t(K.family.modules.wealth.label)}</span>
                              <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                          )}
                          {membership.shareCredentials && (
                            <Link
                              href={`/planning-sharing/family/${membership.ownerId}/credentials`}
                              className="group flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2.5 text-xs font-medium text-text-secondary transition-[background-color,border-color,color] duration-150 hover:border-brand/40 hover:bg-brand-subtle/40 hover:text-brand"
                            >
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-subtle text-brand">
                                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                              </span>
                              <span className="truncate">
                                {t(K.family.modules.credentials.label)}
                              </span>
                              <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                          )}
                          {membership.shareReminders && (
                            <Link
                              href={`/planning-sharing/family/${membership.ownerId}/reminders`}
                              className="group flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2.5 text-xs font-medium text-text-secondary transition-[background-color,border-color,color] duration-150 hover:border-warning/40 hover:bg-warning-subtle/40 hover:text-warning"
                            >
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-warning-subtle text-warning">
                                <Bell className="h-3.5 w-3.5 shrink-0" />
                              </span>
                              <span className="truncate">
                                {t(K.family.modules.reminders.label)}
                              </span>
                              <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                          )}
                          {membership.shareNotes && (
                            <Link
                              href={`/planning-sharing/family/${membership.ownerId}/notes`}
                              className="group flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2.5 text-xs font-medium text-text-secondary transition-[background-color,border-color,color] duration-150 hover:border-info/40 hover:bg-info-subtle/40 hover:text-info"
                            >
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-info-subtle text-info">
                                <StickyNote className="h-3.5 w-3.5 shrink-0" />
                              </span>
                              <span className="truncate">{t(K.family.modules.notes.label)}</span>
                              <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                          )}
                          {membership.shareEmails && (
                            <Link
                              href={`/planning-sharing/family/${membership.ownerId}/emails`}
                              className="group flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2.5 text-xs font-medium text-text-secondary transition-[background-color,border-color,color] duration-150 hover:border-sky-500/40 hover:bg-sky-500/10 hover:text-sky-600 dark:hover:text-sky-400"
                            >
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400">
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                              </span>
                              <span className="truncate">{t(K.family.modules.emails.label)}</span>
                              <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" />
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {sharedWithYouTotalCount === 0 && (
              <EmptyState
                icon={<Lock className="h-6 w-6" />}
                title={t(K.family.emptyReceivedTitle)}
                description={t(K.family.emptyReceivedDesc)}
              />
            )}
          </Card>
        </div>
      </div>

      <Blade
        open={emergencyOpen}
        size="xl"
        onClose={() => setEmergencyOpen(false)}
        title={t(K.family.emergency.title)}
        description={t(K.family.emergency.subtitle)}
        icon={<ShieldAlert className="h-4 w-4" />}
      >
        <EmergencyAccessPanel embedded ownedMemberships={overview.ownedMemberships} />
      </Blade>

      <Blade
        open={!!sharingTarget}
        size="lg"
        onClose={closeSharingModal}
        title={
          sharingTarget?.kind === "invite"
            ? t(K.family.bladeInviteTitle)
            : t(K.family.bladeEditTitle)
        }
        description={
          sharingTarget?.kind === "invite"
            ? t(K.family.bladeInviteDesc)
            : sharingTarget?.kind === "invitation"
              ? t(K.family.bladeInvDesc, { email: sharingTarget.invitation.email })
              : t(K.family.bladeMemberDesc, {
                  name: displayName(
                    sharingTarget?.membership.member,
                    t(K.family.credentials.familyMember),
                  ),
                })
        }
        icon={sharingTarget?.kind === "invite" ? <UserPlus className="h-4 w-4" /> : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={closeSharingModal} disabled={busy}>
              {t(K.family.cancel)}
            </Button>
            <Button onClick={handleSubmitSharing} disabled={busy}>
              {busy
                ? t(K.family.saving)
                : sharingTarget?.kind === "invite"
                  ? t(K.family.sendInvitation)
                  : t(K.family.saveChanges)}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {modalError && <Alert variant="danger">{modalError}</Alert>}

          {sharingTarget?.kind === "invite" && (
            <div>
              <Label htmlFor="family-email">{t(K.family.emailLabel)}</Label>
              <Input
                id="family-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="family@example.com"
                value={inviteEmail}
                onChange={(event) => {
                  setInviteEmail(event.target.value);
                  setModalError(null);
                }}
                className="mt-1.5"
              />
            </div>
          )}

          <div>
            <Label>{t(K.family.sharedModules)}</Label>
            <div className="mt-1.5">
              <FamilyModulePicker flags={flags} onChange={setFlags} />
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-text-muted">{t(K.family.readOnlyNote)}</p>

          {sharingTarget?.kind === "invite" && overview.sentInvitations.length > 0 && (
            <div className="space-y-2 border-t border-border-subtle pt-4">
              <Label>{t(K.family.existingInvitations)}</Label>
              <div className="space-y-2">
                {overview.sentInvitations.map((invitation) => (
                  <div
                    key={invitation.id}
                    className="rounded-xl border border-border-subtle bg-surface p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[12px] font-medium text-text-primary">
                        {invitation.email}
                      </p>
                      <Badge variant={STATUS_VARIANTS[invitation.status]}>
                        {t(STATUS_LABEL_KEYS[invitation.status])}
                      </Badge>
                    </div>
                    <div className="mt-1.5">
                      <FamilyModuleBadges flags={invitation} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Blade>
    </>
  );
}
