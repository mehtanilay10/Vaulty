"use client";

import {
  Bot,
  Clock,
  FileText,
  History,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  AgentActionList,
  AgentPlanCard,
  AgentRunMetricsBar,
  AgentStatsBar,
  AgentStepsTrace,
} from "@/components/ai-assistant/agent/AgentActionCards";
import { AgentRulesPanel } from "@/components/ai-assistant/agent/AgentRulesPanel";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ResizableSplitPane } from "@/components/ui/ResizableSplitPane";
import { Skeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { Tab, Tabs } from "@/components/ui/Tabs";
import { K, type TranslationKey, useTranslation } from "@/i18n";
import {
  AGENT_MISSIONS,
  type AgentActionCard,
  type AgentMissionId,
  type AgentPlanItem,
  type AgentReferencedDoc,
  type AgentRunMetrics,
  type AgentRunResult,
  type AgentToolStep,
} from "@/lib/agent/types";
import { csrfHeaders } from "@/lib/csrf-client";
import { cn } from "@/lib/utils";

type TFunc = (key: TranslationKey, vars?: Record<string, string | number>) => string;

const MermaidChart = dynamic(
  () => import("@/components/ui/MermaidChart").then((m) => m.MermaidChart),
  {
    loading: () => (
      <div className="flex justify-center py-2 text-xs text-text-muted">Loading chart...</div>
    ),
    ssr: false,
  },
);

function CustomMarkdown({ content }: { content: string }) {
  return (
    <div className="prose prose-sm max-w-none overflow-x-auto text-sm text-text-primary">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }: React.ComponentPropsWithoutRef<"code">) {
            const match = /language-(\w+)/.exec(className || "");
            if (match && match[1] === "mermaid") {
              return <MermaidChart chart={String(children).replace(/\n$/, "")} />;
            }
            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function AgentThreadSkeleton() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t(K.agent.loadingRuns)} className="space-y-4 py-1">
      <div className="flex justify-end">
        <Skeleton className="h-10 w-56 rounded-2xl rounded-br-sm sm:w-72" />
      </div>
      <div className="flex justify-start">
        <div className="w-[88%] max-w-xl space-y-3 rounded-2xl rounded-bl-sm border border-border-subtle bg-surface p-4 shadow-2xs sm:w-[78%]">
          <Skeleton className="h-7 w-44 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-full rounded" />
            <Skeleton className="h-3.5 w-[92%] rounded" />
            <Skeleton className="h-3.5 w-[74%] rounded" />
          </div>
        </div>
      </div>
    </div>
  );
}

interface MissionRunPayload {
  id: string;
  missionType: string;
  goal: string;
  status: string;
  finalResponse: string | null;
  steps: AgentToolStep[];
  plan?: AgentPlanItem[] | null;
  metrics?: AgentRunMetrics | null;
  durationMs?: number | null;
  actions: AgentActionCard[];
  createdAt: string;
}

interface MissionsPayload {
  autoApproveLowRisk: boolean;
  pendingActions: AgentActionCard[];
  runs: MissionRunPayload[];
}

function missionField(
  t: TFunc,
  missionType: string,
  field: "title" | "shortTitle" | "description",
): string {
  if (!AGENT_MISSIONS.some((m) => m.id === missionType)) return missionType;
  return t(`agent.missions.${missionType as AgentMissionId}.${field}`);
}

function missionTitle(t: TFunc, missionType: string): string {
  return missionField(t, missionType, "title");
}

function missionShortTitle(t: TFunc, missionType: string): string {
  return missionField(t, missionType, "shortTitle");
}

function missionDescription(t: TFunc, mission: (typeof AGENT_MISSIONS)[number]): string {
  return t(`agent.missions.${mission.id}.description`);
}

export function AgentClient() {
  const { toast } = useFeedback();
  const { t, formatDateTime } = useTranslation();
  const [data, setData] = useState<MissionsPayload | null>(null);
  const [runningMission, setRunningMission] = useState<AgentMissionId | null>(null);
  const [activeResult, setActiveResult] = useState<AgentRunResult | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [autoApproveLowRisk, setAutoApproveLowRisk] = useState(false);
  const [togglingAutoApprove, setTogglingAutoApprove] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"missions" | "rules">("missions");
  const [error, setError] = useState<string | null>(null);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadMissions = async () => {
    try {
      const res = await fetch("/api/agent/missions");
      if (res.ok) {
        const payload = (await res.json()) as MissionsPayload;
        setData(payload);
        setAutoApproveLowRisk(payload.autoApproveLowRisk);
      }
    } catch {
      // Non-blocking refresh
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/agent/missions")
      .then((res) => (res.ok ? (res.json() as Promise<MissionsPayload>) : null))
      .then((payload) => {
        if (active && payload) {
          setData(payload);
          setAutoApproveLowRisk(payload.autoApproveLowRisk);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const isNearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < 140;
    if (isNearBottom) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [data, activeResult, runningMission, selectedRunId]);

  const handleToggleAutoApprove = async (next: boolean) => {
    if (togglingAutoApprove) return;
    setTogglingAutoApprove(true);
    setAutoApproveLowRisk(next);
    try {
      const res = await fetch("/api/agent/missions", {
        method: "PATCH",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ autoApproveLowRisk: next }),
      });
      if (!res.ok) throw new Error(t(K.agent.prefSaveFailed));
      toast(next ? t(K.agent.autoRunOn) : t(K.agent.autoRunOff), "info");
    } catch {
      setAutoApproveLowRisk(!next);
      toast(t(K.agent.modeUpdateFailed), "error");
    } finally {
      setTogglingAutoApprove(false);
    }
  };

  const handleRunMission = async (missionId: AgentMissionId) => {
    if (runningMission) return;
    setRunningMission(missionId);
    setError(null);
    setSelectedRunId(null);
    setActiveResult(null);
    try {
      const res = await fetch("/api/agent/missions", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ missionId }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(result.error || t(K.agent.missionFailed));
      }
      const runResult = result as AgentRunResult;
      setActiveResult(runResult);
      setSelectedRunId(runResult.runId);
      toast(t(K.agent.runDone), "success");
      await loadMissions();
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.agent.runFailed);
      setError(message);
      toast(message, "error");
    } finally {
      setRunningMission(null);
    }
  };

  const pendingActions = data?.pendingActions ?? [];
  const runs = data?.runs ?? [];
  const loading = data === null;

  const selectedRun =
    activeResult && selectedRunId === activeResult.runId
      ? null
      : (runs.find((r) => r.id === selectedRunId) ?? null);
  const viewingRun = activeResult ?? selectedRun;

  const renderExecutionToggle = (compact = false) => (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-2.5 py-1.5",
        compact && "w-full justify-between",
      )}
    >
      <label
        htmlFor={compact ? "agent-mode-switch-mobile" : "agent-mode-switch"}
        className="cursor-pointer text-[11.5px] font-medium text-text-secondary select-none"
      >
        {autoApproveLowRisk ? t(K.agent.modeAuto) : t(K.agent.modeConfirm)}
      </label>
      <Switch
        id={compact ? "agent-mode-switch-mobile" : "agent-mode-switch"}
        checked={autoApproveLowRisk}
        onChange={(checked) => void handleToggleAutoApprove(checked)}
        disabled={togglingAutoApprove}
        aria-label={t(K.agent.modeToggleAria)}
      />
    </div>
  );

  const renderAssistantBubble = (params: {
    plan?: AgentPlanItem[] | null;
    steps: AgentToolStep[];
    content: string;
    metrics?: AgentRunMetrics | null;
    actions: AgentActionCard[];
    referencedDocs?: AgentReferencedDoc[];
  }) => (
    <div className="flex justify-start">
      <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl rounded-bl-sm border border-border-subtle bg-surface px-3.5 py-2.5 shadow-2xs sm:px-4 sm:py-3">
        <AgentPlanCard plan={params.plan ?? null} />
        {params.steps.length > 0 && <AgentStepsTrace steps={params.steps} />}
        {params.content ? (
          <CustomMarkdown content={params.content} />
        ) : (
          <p className="text-sm text-text-muted">{t(K.agent.noResponse)}</p>
        )}
        <AgentRunMetricsBar metrics={params.metrics ?? null} />
        {params.actions.length > 0 && (
          <AgentActionList
            actions={params.actions}
            onActionUpdated={() => {
              void loadMissions();
            }}
          />
        )}
        {params.referencedDocs && params.referencedDocs.length > 0 && (
          <div className="mt-3 border-t border-border-subtle pt-2.5">
            <p className="mb-1.5 font-mono text-[11px] font-medium text-text-muted">
              {t(K.agent.sources, { n: params.referencedDocs.length })}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {params.referencedDocs.map((doc) => (
                <Link
                  key={doc.id}
                  href={`/my-vault/documents/${doc.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 rounded-md border border-border-subtle bg-surface-muted px-2 py-1 text-[11px] text-text-secondary transition-colors hover:border-brand/40 hover:text-brand"
                >
                  <FileText className="h-3 w-3 shrink-0" />
                  <span className="truncate">{doc.name}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  const renderSidebarBody = (isMobile = false) => (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-2.5 px-3 pt-3">
        <p className="section-eyebrow px-1">{t(K.agent.runs)}</p>
        {runs.length > 0 && (
          <AgentStatsBar
            runCount={runs.length}
            toolCalls={runs.reduce((sum, r) => sum + (r.metrics?.toolsUsed ?? 0), 0)}
            actionsProposed={runs.reduce(
              (sum, r) => sum + (r.metrics?.writeActionsProposed ?? 0),
              0,
            )}
            actionsExecuted={runs.reduce(
              (sum, r) => sum + (r.metrics?.writeActionsExecuted ?? 0),
              0,
            )}
            avgDurationMs={runs.reduce((sum, r) => sum + (r.durationMs ?? 0), 0) / runs.length}
          />
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        <div className="space-y-1">
          {loading && (
            <div className="space-y-2 py-2">
              <Skeleton className="h-9 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-md" />
              <Skeleton className="h-9 w-full rounded-md" />
            </div>
          )}
          {!loading && runs.length === 0 && (
            <p className="py-6 text-center text-[12px] text-text-muted">{t(K.agent.noRuns)}</p>
          )}
          {runs.map((run) => (
            <button
              key={run.id}
              type="button"
              onClick={() => {
                setError(null);
                setActiveResult(null);
                setSelectedRunId(run.id);
                if (isMobile) setMobileDrawerOpen(false);
              }}
              className={cn(
                "w-full rounded-md px-2.5 py-2 text-left transition-colors",
                selectedRunId === run.id ? "bg-brand-subtle" : "hover:bg-surface-muted",
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    "truncate text-[12.5px]",
                    selectedRunId === run.id ? "font-semibold text-brand" : "text-text-secondary",
                  )}
                >
                  {missionShortTitle(t, run.missionType)}
                </span>
                <Badge
                  variant={
                    run.status === "COMPLETED"
                      ? "success"
                      : run.status === "AWAITING_APPROVAL"
                        ? "warning"
                        : "default"
                  }
                  className="shrink-0"
                >
                  {run.status}
                </Badge>
              </span>
              <span className="mt-0.5 flex items-center gap-1 text-[10.5px] text-text-muted">
                <Clock className="h-2.5 w-2.5" />
                {formatDateTime(run.createdAt)}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="flex h-[calc(100dvh-11rem)] md:h-[calc(100dvh-7rem)] flex-col">
        <div className="shrink-0 mb-3 space-y-2">
          <PageHeader
            title={t(K.agent.title)}
            icon={<Bot className="h-5 w-5" strokeWidth={1.5} />}
          />
          <CommandBar
            mobileVisibleCount={2}
            farItems={<div className="hidden sm:block">{renderExecutionToggle(false)}</div>}
          >
            <CommandBarButton
              icon={<History className="h-3.5 w-3.5" />}
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden"
            >
              {t(K.agent.runs)}
            </CommandBarButton>
            <CommandBarButton
              icon={
                sidebarOpen ? (
                  <PanelLeftClose className="h-3.5 w-3.5" />
                ) : (
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                )
              }
              onClick={() => setSidebarOpen(!sidebarOpen)}
              title={sidebarOpen ? t(K.agent.hidePanel) : t(K.agent.showPanel)}
              className="hidden md:inline-flex"
            >
              {sidebarOpen ? t(K.agent.hidePanel) : t(K.agent.showPanel)}
            </CommandBarButton>
            <CommandBarDivider />
            <CommandBarButton
              item={{
                key: "ai-chat",
                label: t(K.nav.aiChat),
                href: "/ai-assistant/chat",
                icon: <Sparkles className="h-3.5 w-3.5" />,
              }}
            />
          </CommandBar>
          <div className="sm:hidden">{renderExecutionToggle(true)}</div>
          <Tabs value={activeTab}>
            <Tab
              value="missions"
              active={activeTab === "missions"}
              onClick={() => setActiveTab("missions")}
              icon={<Bot className="h-3.5 w-3.5" />}
            >
              {t(K.agent.rules.tabMissions)}
            </Tab>
            <Tab
              value="rules"
              active={activeTab === "rules"}
              onClick={() => setActiveTab("rules")}
              icon={<Sparkles className="h-3.5 w-3.5" />}
            >
              {t(K.agent.rules.tabRules)}
            </Tab>
          </Tabs>
        </div>

        {activeTab === "rules" ? (
          <div className="flex-1 min-h-0 overflow-y-auto pb-4">
            <AgentRulesPanel />
          </div>
        ) : (
          <ResizableSplitPane
            storageKey="vaulty-agent-split"
            defaultWidthLg={25}
            defaultWidthMd={35}
            minPanePercent={20}
            leftVisible={sidebarOpen}
            ariaLabel="Resize agent runs and mission thread"
            className="overflow-hidden"
            leftClassName="hidden md:flex h-full"
            left={<Card className="h-full overflow-hidden p-0">{renderSidebarBody(false)}</Card>}
            right={
              <>
                {error && (
                  <Alert
                    variant="danger"
                    className="mb-3 shrink-0"
                    onDismiss={() => setError(null)}
                  >
                    {error}
                  </Alert>
                )}

                <Card className="flex-1 min-h-0 flex flex-col overflow-hidden p-0">
                  <div
                    ref={messagesContainerRef}
                    className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-4"
                  >
                    {loading && <AgentThreadSkeleton />}

                    {!loading && pendingActions.length > 0 && (
                      <div className="flex justify-start">
                        <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl rounded-bl-sm border border-warning/40 bg-warning-subtle/40 px-3.5 py-2.5 shadow-2xs sm:px-4 sm:py-3">
                          <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-text-primary">
                            <Sparkles className="h-3.5 w-3.5 text-brand" />
                            {t(K.agent.pendingApprovals, {
                              n: pendingActions.length,
                            })}
                          </p>
                          <AgentActionList
                            actions={pendingActions}
                            onActionUpdated={() => {
                              void loadMissions();
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {!loading && !viewingRun && !runningMission && (
                      <div className="flex h-full flex-col items-center justify-center px-3 py-6 text-center">
                        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-brand/20 bg-brand-subtle text-brand">
                          <Bot className="h-6 w-6" strokeWidth={1.5} />
                        </div>
                        <h3 className="mb-1.5 text-[18px] font-semibold tracking-tight text-text-primary">
                          {t(K.agent.emptyTitle)}
                        </h3>
                        <p className="max-w-lg text-[13px] leading-relaxed text-text-muted">
                          {t(K.agent.emptyDesc)}
                        </p>
                        <div className="mt-5 flex max-w-2xl flex-wrap justify-center gap-2">
                          {AGENT_MISSIONS.map((mission) => (
                            <button
                              key={mission.id}
                              type="button"
                              onClick={() => void handleRunMission(mission.id)}
                              className="rounded-full border border-border-subtle bg-surface px-3.5 py-1.5 text-[11.5px] font-medium text-text-secondary shadow-2xs transition-colors hover:border-brand/40 hover:bg-brand-subtle hover:text-brand"
                            >
                              {missionShortTitle(t, mission.id)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {runningMission && (
                      <>
                        <div className="flex justify-end">
                          <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl rounded-br-sm bg-brand px-3.5 py-2.5 text-sm text-white shadow-xs sm:px-4 sm:py-3">
                            {missionTitle(t, runningMission)}
                          </div>
                        </div>
                        <div className="flex justify-start">
                          <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl rounded-bl-sm border border-border-subtle bg-surface px-4 py-3 shadow-2xs">
                            <div className="flex items-center gap-2 text-xs text-text-muted">
                              <LoadingSpinner className="h-4 w-4 text-brand" />
                              <span>{t(K.agent.running)}</span>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {viewingRun && !runningMission && (
                      <>
                        <div className="flex justify-end">
                          <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl rounded-br-sm bg-brand px-3.5 py-2.5 text-sm text-white shadow-xs sm:px-4 sm:py-3">
                            <p className="font-medium">{missionTitle(t, viewingRun.missionType)}</p>
                            {viewingRun.status !== "COMPLETED" && (
                              <p className="mt-1 flex items-center gap-1.5 text-[11px] font-normal text-white/80">
                                <Badge
                                  variant={
                                    viewingRun.status === "AWAITING_APPROVAL"
                                      ? "warning"
                                      : "default"
                                  }
                                >
                                  {viewingRun.status}
                                </Badge>
                              </p>
                            )}
                          </div>
                        </div>
                        {renderAssistantBubble({
                          plan: viewingRun.plan ?? null,
                          steps: viewingRun.steps ?? [],
                          content: activeResult
                            ? activeResult.response
                            : (selectedRun?.finalResponse ?? ""),
                          metrics: viewingRun.metrics ?? null,
                          actions: viewingRun.actions ?? [],
                          referencedDocs: activeResult?.referencedDocs,
                        })}
                      </>
                    )}

                    <div ref={messagesEndRef} />
                  </div>

                  <div className="border-t border-border-subtle bg-surface px-3 py-3 sm:px-4">
                    <p className="section-eyebrow mb-2">{t(K.agent.launchWorkflow)}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {AGENT_MISSIONS.map((mission) => {
                        const isRunning = runningMission === mission.id;
                        return (
                          <button
                            key={mission.id}
                            type="button"
                            disabled={Boolean(runningMission)}
                            onClick={() => void handleRunMission(mission.id)}
                            title={missionDescription(t, mission)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-surface px-3 py-1.5 text-[11.5px] font-medium text-text-secondary shadow-2xs transition-colors hover:border-brand/40 hover:bg-brand-subtle hover:text-brand disabled:cursor-not-allowed disabled:opacity-50",
                              isRunning && "border-brand/40 bg-brand-subtle text-brand",
                            )}
                          >
                            {isRunning && <LoadingSpinner className="h-3 w-3 text-brand" />}
                            {missionShortTitle(t, mission.id)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Card>
              </>
            }
          />
        )}
      </div>

      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-background/70 backdrop-blur-md"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 flex w-[min(20rem,88vw)] flex-col border-r border-border-subtle bg-surface-elevated shadow-fluent-64">
            <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
              <div>
                <p className="section-eyebrow">{t(K.agent.title)}</p>
                <h2 className="text-[14px] font-semibold text-text-primary">{t(K.agent.runs)}</h2>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="rounded p-1.5 text-text-secondary transition-colors hover:bg-surface-muted"
                aria-label={t(K.agent.closeRuns)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">{renderSidebarBody(true)}</div>
          </div>
        </div>
      )}
    </>
  );
}
