"use client";

import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cpu,
  ListOrdered,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useState } from "react";

import { useFeedback } from "@/components/providers/FeedbackProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { K, useTranslation } from "@/i18n";
import type {
  AgentActionCard,
  AgentPlanItem,
  AgentRunMetrics,
  AgentToolStep,
} from "@/lib/agent/types";
import { csrfHeaders } from "@/lib/csrf-client";
import { cn } from "@/lib/utils";

export function AgentStepsTrace({
  steps,
  defaultExpanded = false,
}: {
  steps: AgentToolStep[];
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const { t } = useTranslation();

  if (!steps || steps.length === 0) return null;

  return (
    <div className="mb-2.5 rounded-lg border border-border-subtle bg-surface-muted/50 px-3 py-2">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left text-[11.5px] font-medium text-text-secondary hover:text-text-primary"
      >
        <span className="inline-flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5 text-brand" />
          <span>
            {steps.length === 1
              ? t(K.agent.stepsExecutedOne, { n: steps.length })
              : t(K.agent.stepsExecutedMany, { n: steps.length })}
          </span>
        </span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-text-muted" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
        )}
      </button>

      {expanded && (
        <div className="mt-2 space-y-1.5 border-t border-border-subtle pt-2">
          {steps.map((step) => (
            <div
              key={step.id}
              className="flex items-start justify-between gap-2 text-[11px] leading-snug"
            >
              <div className="min-w-0 flex-1">
                <span className="font-mono font-semibold text-text-primary">{step.label}</span>
                <span className="text-text-muted"> — {step.summary}</span>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-text-muted">
                {step.durationMs}ms
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AgentPlanCard({ plan }: { plan?: AgentPlanItem[] | null }) {
  const [expanded, setExpanded] = useState(true);
  const { t } = useTranslation();

  if (!plan || plan.length === 0) return null;

  return (
    <div className="mb-2.5 rounded-lg border border-brand/25 bg-brand-subtle/25 px-3 py-2">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left text-[11.5px] font-medium text-text-secondary hover:text-text-primary"
      >
        <span className="inline-flex items-center gap-1.5">
          <ListOrdered className="h-3.5 w-3.5 text-brand" />
          <span>
            {plan.length === 1
              ? t(K.agent.planStepsOne, { n: plan.length })
              : t(K.agent.planStepsMany, { n: plan.length })}
          </span>
        </span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 text-text-muted" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
        )}
      </button>

      {expanded && (
        <ol className="mt-2 space-y-1 border-t border-brand/15 pt-2">
          {plan.map((item, idx) => (
            <li
              key={item.id}
              className="flex items-start gap-2 text-[11px] leading-snug text-text-secondary"
            >
              <span className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand/15 font-mono text-[9px] font-semibold text-brand">
                {idx + 1}
              </span>
              <span>{item.text}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function AgentRunMetricsBar({ metrics }: { metrics?: AgentRunMetrics | null }) {
  const { t } = useTranslation();
  if (!metrics) return null;

  const chips: Array<{ label: string; value: string | number }> = [
    { label: t(K.agent.chipToolCalls), value: metrics.toolsUsed },
    { label: t(K.agent.chipActionsProposed), value: metrics.writeActionsProposed },
    { label: t(K.agent.chipActionsExecuted), value: metrics.writeActionsExecuted },
    { label: t(K.agent.chipDocsReferenced), value: metrics.documentsReferenced },
  ];
  if (metrics.memoriesRecalled > 0) {
    chips.push({ label: t(K.agent.chipMemories), value: metrics.memoriesRecalled });
  }

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-2.5">
      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">
        <Sparkles className="h-3 w-3 text-brand" />
        {t(K.agent.runImpact)}
      </span>
      {chips.map((chip) => (
        <span
          key={chip.label}
          className="rounded border border-border-subtle bg-surface-muted px-1.5 py-0.5 text-[10.5px] text-text-secondary"
        >
          <span className="font-semibold text-text-primary">{chip.value}</span> {chip.label}
        </span>
      ))}
      <span className="ml-auto font-mono text-[10px] text-text-muted">
        {(metrics.durationMs / 1000).toFixed(1)}s
      </span>
    </div>
  );
}

export function AgentStatsBar({
  runCount,
  toolCalls,
  actionsProposed,
  actionsExecuted,
  avgDurationMs,
}: {
  runCount: number;
  toolCalls: number;
  actionsProposed: number;
  actionsExecuted: number;
  avgDurationMs: number;
}) {
  const { t } = useTranslation();
  if (runCount === 0) return null;

  const chips = [
    { label: t(K.agent.statRuns), value: runCount },
    { label: t(K.agent.chipToolCalls), value: toolCalls },
    {
      label: t(K.agent.statActions),
      value: `${actionsExecuted}/${actionsProposed}`,
    },
    { label: t(K.agent.statAvgDuration), value: `${(avgDurationMs / 1000).toFixed(1)}s` },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-muted/40 px-2.5 py-2">
      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-text-muted">
        <Sparkles className="h-3 w-3 text-brand" />
        {t(K.agent.statsTitle)}
      </span>
      {chips.map((chip) => (
        <span
          key={chip.label}
          className="rounded border border-border-subtle bg-surface px-1.5 py-0.5 text-[10.5px] text-text-secondary"
        >
          <span className="font-semibold text-text-primary">{chip.value}</span> {chip.label}
        </span>
      ))}
    </div>
  );
}

export function AgentActionList({
  actions,
  onActionUpdated,
}: {
  actions: AgentActionCard[];
  onActionUpdated?: (updated: AgentActionCard) => void;
}) {
  const { toast } = useFeedback();
  const { t } = useTranslation();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [localState, setLocalState] = useState<Record<string, AgentActionCard>>({});

  if (!actions || actions.length === 0) return null;

  const handleDecision = async (action: AgentActionCard, decision: "approve" | "reject") => {
    if (busyId) return;
    setBusyId(action.id);
    try {
      const res = await fetch(`/api/agent/actions/${action.id}`, {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ decision }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t(K.agent.actionUpdateFailed));
      }
      const updated = (data.action || {
        ...action,
        status: decision === "approve" ? "EXECUTED" : "REJECTED",
      }) as AgentActionCard;
      setLocalState((prev) => ({ ...prev, [action.id]: updated }));
      onActionUpdated?.(updated);
      toast(
        decision === "approve"
          ? t(K.agent.executedToast, { title: updated.title })
          : t(K.agent.dismissedToast, { title: updated.title }),
        decision === "approve" ? "success" : "info",
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : t(K.agent.actionFailed), "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-3 space-y-2 border-t border-border-subtle pt-3">
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-text-muted">
          <Sparkles className="h-3 w-3 text-brand" />
          {t(K.agent.proposedActions, { n: actions.length })}
        </p>
        <span className="inline-flex items-center gap-1 text-[10.5px] text-text-muted">
          <ShieldCheck className="h-3 w-3 text-success" />
          {t(K.agent.humanLoop)}
        </span>
      </div>

      <div className="space-y-2">
        {actions.map((raw) => {
          const action = localState[raw.id] ?? raw;
          const isPending = action.status === "PENDING_APPROVAL";
          const isExecuted = action.status === "EXECUTED";
          const isRejected = action.status === "REJECTED";
          const isBusy = busyId === action.id;

          return (
            <div
              key={action.id}
              className={cn(
                "rounded-lg border px-3 py-2.5 transition-colors",
                isPending
                  ? "border-brand/30 bg-brand-subtle/35"
                  : isExecuted
                    ? "border-success/30 bg-success/5"
                    : "border-border-subtle bg-surface-muted/40",
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12.5px] font-semibold text-text-primary">
                      {action.title}
                    </span>
                    <Badge
                      variant={
                        action.risk === "HIGH"
                          ? "danger"
                          : action.risk === "MEDIUM"
                            ? "warning"
                            : "default"
                      }
                    >
                      {t(K.agent.riskBadge, { risk: action.risk })}
                    </Badge>
                    {isExecuted && (
                      <Badge variant="success">
                        <CheckCircle2 className="mr-1 h-3 w-3" /> {t(K.agent.executed)}
                      </Badge>
                    )}
                    {isRejected && <Badge variant="default">{t(K.agent.dismissed)}</Badge>}
                    {isPending && (
                      <Badge variant="warning">
                        <Clock className="mr-1 h-3 w-3" /> {t(K.agent.needsApproval)}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 text-[11.5px] text-text-secondary">{action.description}</p>
                </div>

                {isPending && (
                  <div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:w-auto">
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={isBusy}
                      className="flex-1 sm:flex-initial"
                      onClick={() => handleDecision(action, "approve")}
                    >
                      {isBusy ? t(K.agent.runningBtn) : t(K.agent.approveRun)}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isBusy}
                      onClick={() => handleDecision(action, "reject")}
                      aria-label={t(K.agent.dismissAria, { title: action.title })}
                    >
                      <XCircle className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
