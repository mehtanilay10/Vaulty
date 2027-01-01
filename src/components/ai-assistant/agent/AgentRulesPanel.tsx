"use client";

import { Bot, Clock, FileText, Mail, Plus, Sparkles, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { Textarea } from "@/components/ui/Textarea";
import { K, useTranslation } from "@/i18n";
import { csrfHeaders } from "@/lib/csrf-client";

type RuleTrigger = "EMAIL_RECEIVED" | "DOCUMENT_UPLOADED" | "SCHEDULED";

interface AgentRuleItem {
  id: string;
  name: string;
  instruction: string;
  trigger: RuleTrigger;
  filterKeyword: string | null;
  scheduleTime: string | null;
  scheduleTimezone: string | null;
  scheduleDaysOfWeek: number[];
  isActive: boolean;
  lastTriggeredAt: string | null;
  triggerCount: number;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function defaultTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function scheduleBadge(rule: AgentRuleItem): string | null {
  if (rule.trigger !== "SCHEDULED") return null;
  const days =
    rule.scheduleDaysOfWeek.length > 0
      ? rule.scheduleDaysOfWeek.map((d) => WEEKDAYS[d]).join(",")
      : "Daily";
  if (!rule.scheduleTime) return days;
  return `${days} ${rule.scheduleTime}${rule.scheduleTimezone ? ` ${rule.scheduleTimezone}` : ""}`;
}

export function AgentRulesPanel() {
  const { t } = useTranslation();
  const { toast } = useFeedback();

  const [rules, setRules] = useState<AgentRuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState<RuleTrigger>("EMAIL_RECEIVED");
  const [filterKeyword, setFilterKeyword] = useState("");
  const [instruction, setInstruction] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const [scheduleTimezone, setScheduleTimezone] = useState(defaultTimezone);
  const [scheduleDays, setScheduleDays] = useState<number[]>([]);

  const loadRules = useCallback(async () => {
    try {
      const res = await fetch("/api/agent/rules");
      if (!res.ok) return;
      const data = (await res.json()) as { rules?: AgentRuleItem[] };
      setRules(data.rules ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !instruction.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/agent/rules", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          name: name.trim(),
          trigger,
          filterKeyword: filterKeyword.trim() || null,
          instruction: instruction.trim(),
          isActive: true,
          ...(trigger === "SCHEDULED"
            ? {
                scheduleTime: scheduleTime || null,
                scheduleTimezone: scheduleTime ? scheduleTimezone || null : null,
                scheduleDaysOfWeek: scheduleDays,
              }
            : {}),
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast(data.error || "Failed to create rule.", "error");
        return;
      }
      setName("");
      setFilterKeyword("");
      setInstruction("");
      setScheduleTime("");
      setScheduleDays([]);
      toast(t(K.agent.rules.createdToast), "success");
      await loadRules();
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (rule: AgentRuleItem, next: boolean) => {
    setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, isActive: next } : r)));
    const res = await fetch(`/api/agent/rules/${rule.id}`, {
      method: "PATCH",
      headers: csrfHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ isActive: next }),
    });
    if (res.ok) {
      toast(t(K.agent.rules.toggledToast), "success");
    } else {
      await loadRules();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/agent/rules/${id}`, {
      method: "DELETE",
      headers: csrfHeaders(),
    });
    if (res.ok) {
      setRules((prev) => prev.filter((r) => r.id !== id));
      toast(t(K.agent.rules.deletedToast), "success");
    }
  };

  const triggerMeta = (tr: RuleTrigger) => {
    if (tr === "DOCUMENT_UPLOADED") {
      return { icon: FileText, label: t(K.agent.rules.triggerDocument) };
    }
    if (tr === "SCHEDULED") {
      return { icon: Clock, label: t(K.agent.rules.triggerScheduled) };
    }
    return { icon: Mail, label: t(K.agent.rules.triggerEmail) };
  };

  return (
    <div className="space-y-5">
      <Card className="space-y-4">
        <SectionHeader
          icon={<Sparkles className="h-4 w-4 text-brand" />}
          title={t(K.agent.rules.title)}
          description={t(K.agent.rules.subtitle)}
        />

        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="agent-rule-name">{t(K.agent.rules.nameLabel)}</Label>
              <Input
                id="agent-rule-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t(K.agent.rules.namePlaceholder)}
                required
              />
            </div>
            <div>
              <Label htmlFor="agent-rule-trigger">{t(K.agent.rules.triggerLabel)}</Label>
              <Select
                id="agent-rule-trigger"
                value={trigger}
                onChange={(e) => setTrigger(e.target.value as RuleTrigger)}
              >
                <option value="EMAIL_RECEIVED">{t(K.agent.rules.triggerEmail)}</option>
                <option value="DOCUMENT_UPLOADED">{t(K.agent.rules.triggerDocument)}</option>
                <option value="SCHEDULED">{t(K.agent.rules.triggerScheduled)}</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="agent-rule-keyword">{t(K.agent.rules.keywordLabel)}</Label>
              <Input
                id="agent-rule-keyword"
                value={filterKeyword}
                onChange={(e) => setFilterKeyword(e.target.value)}
                placeholder={t(K.agent.rules.keywordPlaceholder)}
              />
            </div>
          </div>

          {trigger === "SCHEDULED" && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-surface-muted/30 p-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="agent-rule-time">{t(K.agent.rules.scheduleTimeLabel)}</Label>
                <Input
                  id="agent-rule-time"
                  type="time"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="agent-rule-tz">{t(K.agent.rules.scheduleTimezoneLabel)}</Label>
                <Input
                  id="agent-rule-tz"
                  value={scheduleTimezone}
                  onChange={(e) => setScheduleTimezone(e.target.value)}
                  placeholder="e.g., Asia/Kolkata"
                  disabled={!scheduleTime}
                />
              </div>
              <div>
                <Label>{t(K.agent.rules.scheduleDaysLabel)}</Label>
                <div className="flex flex-wrap gap-1 pt-1">
                  {WEEKDAYS.map((day, idx) => {
                    const active = scheduleDays.includes(idx);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          setScheduleDays((prev) =>
                            prev.includes(idx)
                              ? prev.filter((d) => d !== idx)
                              : [...prev, idx].sort(),
                          )
                        }
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? "bg-brand text-white"
                            : "bg-surface-muted text-text-secondary hover:bg-surface"
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div>
            <Label htmlFor="agent-rule-instruction">{t(K.agent.rules.instructionLabel)}</Label>
            <Textarea
              id="agent-rule-instruction"
              rows={2}
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder={t(K.agent.rules.instructionPlaceholder)}
              required
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" variant="primary" disabled={creating}>
              <Plus className="h-3.5 w-3.5" />
              {creating ? t(K.agent.rules.saving) : t(K.agent.rules.saveBtn)}
            </Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-3">
        {loading ? (
          <div className="space-y-2.5">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : rules.length === 0 ? (
          <EmptyState
            icon={<Bot className="h-5 w-5" />}
            title={t(K.agent.rules.emptyTitle)}
            description={t(K.agent.rules.emptyDesc)}
          />
        ) : (
          <div className="space-y-2.5">
            {rules.map((rule) => {
              const meta = triggerMeta(rule.trigger);
              const TriggerIcon = meta.icon;
              return (
                <div
                  key={rule.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-border-subtle bg-surface-muted/25 p-3.5 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-semibold text-text-primary">{rule.name}</p>
                      <Badge variant="brand">
                        <TriggerIcon className="h-3 w-3" />
                        {meta.label}
                      </Badge>
                      {rule.filterKeyword && (
                        <Badge variant="default">“{rule.filterKeyword}”</Badge>
                      )}
                      {scheduleBadge(rule) && (
                        <Badge variant="default">{scheduleBadge(rule)}</Badge>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-text-secondary">
                      {rule.instruction}
                    </p>
                    <p className="text-[11px] text-text-muted">
                      {rule.triggerCount > 0
                        ? t(K.agent.rules.runsCount, { count: rule.triggerCount })
                        : t(K.agent.rules.neverRun)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Switch
                      checked={rule.isActive}
                      onChange={(next) => void handleToggle(rule, next)}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void handleDelete(rule.id)}
                      className="text-danger hover:text-danger"
                      aria-label={t(K.agent.rules.deleteBtn)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
