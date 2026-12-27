"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bot, Clock, History, MessageSquare, Plug, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { PageHeader } from "@/components/shell/PageHeader";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Switch } from "@/components/ui/Switch";
import { Tabs, Tab } from "@/components/ui/Tabs";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { csrfHeaders } from "@/lib/csrf-client";
import {
  AGENT_MISSIONS,
  type AgentActionCard,
  type AgentMissionId,
  type AgentRunResult,
} from "@/lib/agent/types";
import { AgentActionList, AgentStepsTrace } from "@/components/agent/AgentActionCards";
import { cn } from "@/lib/utils";

interface MissionsPayload {
  autoApproveLowRisk: boolean;
  pendingActions: AgentActionCard[];
  runs: Array<{
    id: string;
    missionType: string;
    goal: string;
    status: string;
    finalResponse: string | null;
    steps: AgentRunResult["steps"];
    actions: AgentActionCard[];
    createdAt: string;
  }>;
}

type AgentTab = "missions" | "activity";

export function VaultyAgentClient() {
  const { toast } = useFeedback();
  const [data, setData] = useState<MissionsPayload | null>(null);
  const [activeTab, setActiveTab] = useState<AgentTab>("missions");
  const [runningMission, setRunningMission] = useState<AgentMissionId | null>(null);
  const [activeResult, setActiveResult] = useState<AgentRunResult | null>(null);
  const [togglingAutoApprove, setTogglingAutoApprove] = useState(false);

  const loadMissions = async () => {
    try {
      const res = await fetch("/api/agent/missions");
      if (res.ok) {
        const payload = (await res.json()) as MissionsPayload;
        setData(payload);
      }
    } catch {
      // Non-blocking initial load
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/agent/missions")
      .then((res) => (res.ok ? (res.json() as Promise<MissionsPayload>) : null))
      .then((payload) => {
        if (active && payload) {
          setData(payload);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleToggleAutoApprove = async (next: boolean) => {
    if (togglingAutoApprove) return;
    setTogglingAutoApprove(true);
    setData((prev) => (prev ? { ...prev, autoApproveLowRisk: next } : prev));
    try {
      const res = await fetch("/api/agent/missions", {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ autoApproveLowRisk: next }),
      });
      if (!res.ok) throw new Error("Failed to save preference.");
      toast(
        next
          ? "Low-risk auto-run enabled for notes, reminders, and tags."
          : "Confirm-to-execute enabled for all agent write actions.",
        "info",
      );
    } catch {
      setData((prev) => (prev ? { ...prev, autoApproveLowRisk: !next } : prev));
      toast("Could not update execution mode.", "error");
    } finally {
      setTogglingAutoApprove(false);
    }
  };

  const handleRunMission = async (missionId: AgentMissionId) => {
    if (runningMission) return;
    setRunningMission(missionId);
    try {
      const res = await fetch("/api/agent/missions", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ missionId }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(result.error || "Mission failed.");
      }
      setActiveResult(result as AgentRunResult);
      toast("Autonomous mission completed.", "success");
      await loadMissions();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not run agent mission.", "error");
    } finally {
      setRunningMission(null);
    }
  };

  const autoApproveLowRisk = data?.autoApproveLowRisk ?? false;
  const pendingActions = data?.pendingActions ?? [];
  const runs = data?.runs ?? [];

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <PageHeader
          title="Vaulty Agent"
          subtitle="Autonomous cross-module Life-Ops missions & approvals · Passwords & PINs stay encrypted client-side"
          icon={<Bot className="h-5 w-5" strokeWidth={1.5} />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5">
                <label
                  htmlFor="vaulty-agent-mode-switch"
                  className="cursor-pointer text-[11.5px] font-medium text-text-secondary select-none"
                >
                  {autoApproveLowRisk ? "Low-risk auto-run" : "Confirm-to-execute"}
                </label>
                <Switch
                  id="vaulty-agent-mode-switch"
                  checked={autoApproveLowRisk}
                  onChange={(checked) => void handleToggleAutoApprove(checked)}
                  disabled={togglingAutoApprove}
                  aria-label="Toggle between Confirm-to-execute and Low-risk auto-run"
                />
              </div>

              <Link
                href="/agent/mcp"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-primary shadow-2xs transition-colors hover:border-brand/40 hover:text-brand"
              >
                <Plug className="h-3.5 w-3.5 text-brand" />
                MCP Access
              </Link>
              <Link
                href="/chat"
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-text-primary shadow-2xs transition-colors hover:border-brand/40 hover:text-brand"
              >
                <MessageSquare className="h-3.5 w-3.5 text-brand" />
                Open AI Chat
              </Link>
            </div>
          }
        />

        <div className="flex sm:hidden items-center justify-between rounded-lg border border-border-subtle bg-surface px-3 py-2">
          <label
            htmlFor="vaulty-agent-mode-switch-mobile"
            className="cursor-pointer text-xs font-medium text-text-secondary select-none"
          >
            {autoApproveLowRisk ? "Low-risk auto-run" : "Confirm-to-execute"}
          </label>
          <Switch
            id="vaulty-agent-mode-switch-mobile"
            checked={autoApproveLowRisk}
            onChange={(checked) => void handleToggleAutoApprove(checked)}
            disabled={togglingAutoApprove}
            aria-label="Toggle between Confirm-to-execute and Low-risk auto-run"
          />
        </div>
      </div>

      <Tabs>
        <Tab
          value="missions"
          active={activeTab === "missions"}
          onClick={() => setActiveTab("missions")}
          icon={<Sparkles className="h-4 w-4" />}
        >
          One-Click Missions ({AGENT_MISSIONS.length})
        </Tab>
        <Tab
          value="activity"
          active={activeTab === "activity"}
          onClick={() => setActiveTab("activity")}
          icon={<History className="h-4 w-4" />}
        >
          Approvals &amp; History ({pendingActions.length})
        </Tab>
      </Tabs>

      {activeTab === "missions" ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {AGENT_MISSIONS.map((mission) => {
              const isRunning = runningMission === mission.id;
              return (
                <button
                  key={mission.id}
                  type="button"
                  disabled={Boolean(runningMission)}
                  onClick={() => void handleRunMission(mission.id)}
                  className={cn(
                    "group flex flex-col justify-between rounded-xl border border-border-subtle bg-surface p-4 text-left shadow-2xs transition-all hover:border-brand/40 hover:bg-brand-subtle/20 disabled:cursor-not-allowed disabled:opacity-60",
                    activeResult?.missionType === mission.id &&
                      "border-brand/40 bg-brand-subtle/15",
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-brand">
                        {mission.badge}
                      </span>
                      {isRunning ? (
                        <LoadingSpinner className="h-3.5 w-3.5 text-brand" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-brand/60 group-hover:text-brand" />
                      )}
                    </div>
                    <p className="mt-1.5 text-[13.5px] font-semibold text-text-primary group-hover:text-brand">
                      {mission.title}
                    </p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-text-muted">
                      {mission.description}
                    </p>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1 border-t border-border-subtle pt-2.5">
                    {mission.modules.map((m) => (
                      <span
                        key={m}
                        className="rounded border border-border-subtle bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-text-secondary"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {activeResult && (
            <Card className="overflow-x-auto p-5">
              <AgentStepsTrace steps={activeResult.steps} defaultExpanded />
              <div className="prose prose-sm max-w-none text-sm text-text-primary">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{activeResult.response}</ReactMarkdown>
              </div>
              <AgentActionList
                actions={activeResult.actions}
                onActionUpdated={() => {
                  void loadMissions();
                }}
              />
            </Card>
          )}

          {!activeResult && pendingActions.length > 0 && (
            <Card className="p-5">
              <AgentActionList
                actions={pendingActions}
                onActionUpdated={() => {
                  void loadMissions();
                }}
              />
            </Card>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {pendingActions.length > 0 && (
            <Card className="p-5">
              <AgentActionList
                actions={pendingActions}
                onActionUpdated={() => {
                  void loadMissions();
                }}
              />
            </Card>
          )}

          {runs.length === 0 ? (
            <Card className="p-8 text-center text-sm text-text-muted">
              No autonomous mission runs recorded yet. Launch a mission from the Missions tab!
            </Card>
          ) : (
            <div className="space-y-3">
              {runs.map((run) => (
                <Card key={run.id} className="overflow-x-auto p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-text-primary">
                        {run.goal}
                      </span>
                      <Badge
                        variant={
                          run.status === "COMPLETED"
                            ? "success"
                            : run.status === "AWAITING_APPROVAL"
                              ? "warning"
                              : "default"
                        }
                      >
                        {run.status}
                      </Badge>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-text-muted">
                      <Clock className="h-3 w-3" />
                      {new Date(run.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {run.steps.length > 0 && <AgentStepsTrace steps={run.steps} />}
                  {run.finalResponse && (
                    <div className="prose prose-sm max-w-none text-xs sm:text-sm text-text-primary">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{run.finalResponse}</ReactMarkdown>
                    </div>
                  )}
                  {run.actions.length > 0 && (
                    <AgentActionList
                      actions={run.actions}
                      onActionUpdated={() => {
                        void loadMissions();
                      }}
                    />
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
