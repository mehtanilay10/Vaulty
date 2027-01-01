"use client";

import { AlertTriangle, Check, Clock, ShieldAlert, ShieldCheck, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { formatDateValue, K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";
import type { FamilyMembershipSummary } from "@/types/family";

interface EmergencyUser {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
}

interface EmergencyGrantItem {
  id: string;
  ownerId: string;
  contactId: string;
  waitingPeriodDays: number;
  grantDocuments: boolean;
  grantWealth: boolean;
  grantReminders: boolean;
  grantNotes: boolean;
  grantEmails: boolean;
  status: "IDLE" | "PENDING" | "GRANTED" | "DENIED" | "CANCELLED";
  requestedAt: string | null;
  unlocksAt: string | null;
  resolvedAt: string | null;
  contact?: EmergencyUser;
  owner?: EmergencyUser;
}

export function EmergencyAccessPanel({
  ownedMemberships,
  embedded = false,
}: {
  ownedMemberships: FamilyMembershipSummary[];
  embedded?: boolean;
}) {
  const { t, locale } = useTranslation();
  const { toast, confirmAction } = useFeedback();

  const [outgoing, setOutgoing] = useState<EmergencyGrantItem[]>([]);
  const [incoming, setIncoming] = useState<EmergencyGrantItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedContactId, setSelectedContactId] = useState("");
  const effectiveContactId = selectedContactId || ownedMemberships[0]?.memberId || "";
  const [waitingDays, setWaitingDays] = useState("7");
  const [grantDocuments, setGrantDocuments] = useState(true);
  const [grantWealth, setGrantWealth] = useState(true);
  const [grantReminders, setGrantReminders] = useState(true);
  const [grantNotes, setGrantNotes] = useState(false);
  const [grantEmails, setGrantEmails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadGrants = useCallback(async () => {
    try {
      const res = await fetch("/api/family/emergency");
      if (!res.ok) return;
      const data = (await res.json()) as {
        outgoing?: EmergencyGrantItem[];
        incoming?: EmergencyGrantItem[];
      };
      setOutgoing(data.outgoing ?? []);
      setIncoming(data.incoming ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGrants();
  }, [loadGrants]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveContactId) return;
    setSaving(true);
    try {
      const res = await fetch("/api/family/emergency", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          contactId: effectiveContactId,
          waitingPeriodDays: Math.min(30, Math.max(1, Number(waitingDays) || 7)),
          grantDocuments,
          grantWealth,
          grantReminders,
          grantNotes,
          grantEmails,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast(data.error || t(K.family.emergency.saveFailed), "error");
        return;
      }
      toast(t(K.family.emergency.savedToast), "success");
      await loadGrants();
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (
    grant: EmergencyGrantItem,
    action: "request" | "deny" | "approve" | "cancel",
  ) => {
    if (action === "request") {
      const ok = await confirmAction({
        title: t(K.family.emergency.requestConfirmTitle),
        description: t(K.family.emergency.requestConfirmDesc, { days: grant.waitingPeriodDays }),
        confirmLabel: t(K.family.emergency.requestBtn),
        tone: "danger",
      });
      if (!ok) return;
    }

    setBusyId(grant.id);
    try {
      const res = await fetch("/api/family/emergency", {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id: grant.id, action }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast(data.error || t(K.family.emergency.saveFailed), "error");
        return;
      }
      const msgKey =
        action === "request"
          ? K.family.emergency.requestedToast
          : action === "deny"
            ? K.family.emergency.deniedToast
            : action === "approve"
              ? K.family.emergency.approvedToast
              : K.family.emergency.cancelledToast;
      toast(t(msgKey), "success");
      await loadGrants();
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/family/emergency", {
        method: "DELETE",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        toast(t(K.family.emergency.removedToast), "success");
        await loadGrants();
      }
    } finally {
      setBusyId(null);
    }
  };

  const renderStatusBadge = (grant: EmergencyGrantItem) => {
    if (grant.status === "PENDING") {
      const unlockDate = grant.unlocksAt
        ? formatDateValue(locale, grant.unlocksAt, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "";
      return (
        <Badge variant="warning">
          <Clock className="h-3 w-3" />
          {t(K.family.emergency.statusPending, { date: unlockDate })}
        </Badge>
      );
    }
    if (grant.status === "GRANTED") {
      return (
        <Badge variant="success">
          <Check className="h-3 w-3" />
          {t(K.family.emergency.statusGranted)}
        </Badge>
      );
    }
    if (grant.status === "DENIED") {
      return <Badge variant="danger">{t(K.family.emergency.statusDenied)}</Badge>;
    }
    if (grant.status === "CANCELLED") {
      return <Badge variant="default">{t(K.family.emergency.statusCancelled)}</Badge>;
    }
    return <Badge variant="default">{t(K.family.emergency.statusIdle)}</Badge>;
  };

  const content = (
    <>
      {!embedded && (
        <SectionHeader
          icon={<ShieldAlert className="h-4 w-4 text-warning" />}
          title={t(K.family.emergency.title)}
          description={t(K.family.emergency.subtitle)}
        />
      )}

      {ownedMemberships.length > 0 && (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-xl border border-border-subtle bg-surface-muted/30 p-4"
        >
          <p className="text-xs font-semibold text-text-primary">
            {t(K.family.emergency.designateTitle)}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="emergency-contact-select">{t(K.family.emergency.contactLabel)}</Label>
              <Select
                id="emergency-contact-select"
                value={effectiveContactId}
                onChange={(e) => setSelectedContactId(e.target.value)}
              >
                {ownedMemberships.map((m) => (
                  <option key={m.memberId} value={m.memberId}>
                    {m.member?.name || m.member?.email || m.memberId}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="emergency-waiting-days">
                {t(K.family.emergency.waitingDaysLabel)}
              </Label>
              <Input
                id="emergency-waiting-days"
                type="number"
                min={1}
                max={30}
                value={waitingDays}
                onChange={(e) => setWaitingDays(e.target.value)}
              />
              <p className="mt-1 text-[11px] text-text-muted">
                {t(K.family.emergency.waitingDaysHint)}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-text-secondary">
              {t(K.family.emergency.modulesLabel)}
            </p>
            <div className="flex flex-wrap gap-4">
              {[
                { label: t(K.nav.documents), checked: grantDocuments, onChange: setGrantDocuments },
                { label: t(K.nav.wealth), checked: grantWealth, onChange: setGrantWealth },
                { label: t(K.nav.reminders), checked: grantReminders, onChange: setGrantReminders },
                { label: t(K.nav.notes), checked: grantNotes, onChange: setGrantNotes },
                { label: t(K.nav.emails), checked: grantEmails, onChange: setGrantEmails },
              ].map((item) => (
                <label
                  key={item.label}
                  className="inline-flex items-center gap-2 text-xs text-text-primary"
                >
                  <Switch checked={item.checked} onChange={item.onChange} />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" variant="primary" disabled={saving}>
              <ShieldCheck className="h-3.5 w-3.5" />
              {saving ? t(K.family.emergency.saving) : t(K.family.emergency.saveBtn)}
            </Button>
          </div>
        </form>
      )}

      {!loading && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-text-secondary">
              {t(K.family.emergency.outgoingTitle)}
            </p>
            {outgoing.length === 0 ? (
              <p className="rounded-lg border border-border-subtle bg-surface-muted/20 p-3 text-xs text-text-muted">
                {t(K.family.emergency.noOutgoing)}
              </p>
            ) : (
              outgoing.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-surface p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-text-primary">
                        {g.contact?.name || g.contact?.email}
                      </p>
                      <p className="text-[11px] text-text-muted">
                        {t(K.family.emergency.waitingBadge, { days: g.waitingPeriodDays })}
                      </p>
                    </div>
                    {renderStatusBadge(g)}
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5 pt-1">
                    {g.status === "PENDING" && (
                      <>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busyId === g.id}
                          onClick={() => void handleAction(g, "deny")}
                        >
                          <X className="h-3.5 w-3.5" />
                          {t(K.family.emergency.denyBtn)}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busyId === g.id}
                          onClick={() => void handleAction(g, "approve")}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {t(K.family.emergency.approveBtn)}
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === g.id}
                      onClick={() => void handleRemove(g.id)}
                      className="text-danger hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t(K.family.emergency.removeBtn)}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-text-secondary">
              {t(K.family.emergency.incomingTitle)}
            </p>
            {incoming.length === 0 ? (
              <p className="rounded-lg border border-border-subtle bg-surface-muted/20 p-3 text-xs text-text-muted">
                {t(K.family.emergency.noIncoming)}
              </p>
            ) : (
              incoming.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-col gap-2 rounded-xl border border-border-subtle bg-surface p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-text-primary">
                        {g.owner?.name || g.owner?.email}
                      </p>
                      <p className="text-[11px] text-text-muted">
                        {t(K.family.emergency.waitingBadge, { days: g.waitingPeriodDays })}
                      </p>
                    </div>
                    {renderStatusBadge(g)}
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5 pt-1">
                    {g.status === "PENDING" ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === g.id}
                        onClick={() => void handleAction(g, "cancel")}
                      >
                        <X className="h-3.5 w-3.5" />
                        {t(K.family.emergency.cancelBtn)}
                      </Button>
                    ) : g.status !== "GRANTED" ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === g.id}
                        onClick={() => void handleAction(g, "request")}
                      >
                        <AlertTriangle className="h-3.5 w-3.5 text-warning" />
                        {t(K.family.emergency.requestBtn)}
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );

  if (embedded) {
    return <div className="space-y-5">{content}</div>;
  }

  return <Card className="space-y-5">{content}</Card>;
}
