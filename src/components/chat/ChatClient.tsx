"use client";

import { useState, useEffect, useRef } from "react";
import { csrfHeaders } from "@/lib/csrf-client";
import Link from "next/link";
import { PageHeader } from "@/components/shell/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Switch } from "@/components/ui/Switch";
import { Tabs, Tab } from "@/components/ui/Tabs";
import dynamic from "next/dynamic";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import {
  Send,
  Sparkles,
  FileText,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  Mic,
  MicOff,
  AlertTriangle,
  X,
  History,
  Bot,
} from "lucide-react";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Skeleton } from "@/components/ui/Skeleton";
import { useRouter } from "next/navigation";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import {
  AGENT_MISSIONS,
  type AgentActionCard,
  type AgentMissionId,
  type AgentReferencedDoc,
  type AgentStreamEvent,
  type AgentToolStep,
} from "@/lib/agent/types";
import { AgentActionList, AgentStepsTrace } from "@/components/agent/AgentActionCards";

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

function ChatMessagesSkeleton() {
  return (
    <div role="status" aria-label="Loading conversation history" className="space-y-4 py-1">
      {/* Simulated user prompt */}
      <div className="flex justify-end">
        <Skeleton className="h-10 w-56 rounded-2xl rounded-br-sm sm:w-72" />
      </div>

      {/* Simulated assistant reply with tool trace + sources */}
      <div className="flex justify-start">
        <div className="w-[88%] max-w-xl space-y-3 rounded-2xl rounded-bl-sm border border-border-subtle bg-surface p-4 shadow-2xs sm:w-[78%]">
          <Skeleton className="h-7 w-44 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-3.5 w-full rounded" />
            <Skeleton className="h-3.5 w-[92%] rounded" />
            <Skeleton className="h-3.5 w-[74%] rounded" />
          </div>
          <div className="flex flex-wrap gap-1.5 border-t border-border-subtle pt-2.5">
            <Skeleton className="h-6 w-28 rounded-md" />
            <Skeleton className="h-6 w-32 rounded-md" />
          </div>
        </div>
      </div>

      {/* Second simulated exchange */}
      <div className="flex justify-end">
        <Skeleton className="h-10 w-44 rounded-2xl rounded-br-sm sm:w-60" />
      </div>
      <div className="flex justify-start">
        <div className="w-[82%] max-w-lg space-y-2.5 rounded-2xl rounded-bl-sm border border-border-subtle bg-surface p-4 shadow-2xs sm:w-[68%]">
          <Skeleton className="h-3.5 w-full rounded" />
          <Skeleton className="h-3.5 w-[85%] rounded" />
        </div>
      </div>
    </div>
  );
}

interface ChatMessageItem {
  id?: string;
  role: string;
  content: string;
  referencedDocs?: AgentReferencedDoc[];
  steps?: AgentToolStep[];
  actions?: AgentActionCard[];
}

type SidebarTab = "missions" | "history";

export function ChatClient({
  sessions = [],
}: {
  sessions?: { id: string; title: string; updatedAt: string }[];
}) {
  const router = useRouter();
  const { toast } = useFeedback();
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(() => sessions[0]?.id ?? null);
  const [loadingMessages, setLoadingMessages] = useState(() => sessions.length > 0);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("missions");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [autoApproveLowRisk, setAutoApproveLowRisk] = useState(false);
  const [togglingAutoApprove, setTogglingAutoApprove] = useState(false);
  const [runningMission, setRunningMission] = useState<AgentMissionId | null>(null);
  const [liveSteps, setLiveSteps] = useState<AgentToolStep[]>([]);
  const [liveActions, setLiveActions] = useState<AgentActionCard[]>([]);
  const [liveStreamText, setLiveStreamText] = useState("");
  const [liveSources, setLiveSources] = useState<AgentReferencedDoc[]>([]);

  const [micSupported] = useState(() => {
    if (typeof window === "undefined") return true;
    const w = window as unknown as {
      webkitSpeechRecognition?: unknown;
      SpeechRecognition?: unknown;
    };
    return !!(w.webkitSpeechRecognition || w.SpeechRecognition);
  });
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const messagesAbortRef = useRef<AbortController | null>(null);
  const loadSeqRef = useRef(0);
  const mountedRef = useRef(true);
  const initialLoadedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      messagesAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    fetch("/api/agent/missions")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.autoApproveLowRisk === "boolean") {
          setAutoApproveLowRisk(data.autoApproveLowRisk);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (sessions.length > 0 && !initialLoadedRef.current) {
      initialLoadedRef.current = true;
      void loadMessages(sessions[0].id);
    }
  }, [sessions]);

  useEffect(() => {
    if (messages.length === 0 && !liveStreamText) return;
    const container = messagesContainerRef.current;
    if (!container) return;
    const isNearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < 140;
    if (isNearBottom) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, liveStreamText, liveSteps]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
    };
  }, []);

  async function loadMessages(sid: string) {
    messagesAbortRef.current?.abort();
    const controller = new AbortController();
    messagesAbortRef.current = controller;
    const seq = ++loadSeqRef.current;

    try {
      const res = await fetch(`/api/chat/${sid}/messages`, { signal: controller.signal });
      if (controller.signal.aborted || !mountedRef.current || loadSeqRef.current !== seq) return;
      if (res.ok) {
        const data = await res.json();
        if (controller.signal.aborted || !mountedRef.current || loadSeqRef.current !== seq) return;
        setMessages(data.messages || []);
      } else {
        const errData = await res.json().catch(() => ({}));
        if (controller.signal.aborted || !mountedRef.current || loadSeqRef.current !== seq) return;
        setError(errData.error || "Failed to load messages for this conversation.");
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (!mountedRef.current || loadSeqRef.current !== seq) return;
      console.error("Failed to load messages:", err);
      setError("Failed to load messages. Please try again.");
    } finally {
      if (mountedRef.current && loadSeqRef.current === seq) {
        setLoadingMessages(false);
      }
    }
  }

  const autoResize = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(Math.max(el.scrollHeight, 76), 240) + "px";
  };

  const startListening = async () => {
    if (typeof window === "undefined") return;

    const SpeechRecognition =
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => unknown;
          SpeechRecognition?: new () => unknown;
        }
      ).webkitSpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => unknown;
          SpeechRecognition?: new () => unknown;
        }
      ).SpeechRecognition;
    if (!SpeechRecognition) {
      setError("Voice input is not supported in this browser. Please use Chrome or Edge.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      setError(
        "Microphone permission denied. Please allow microphone access in your browser settings and reload the page.",
      );
      return;
    }

    const recognition = new (SpeechRecognition as new () => unknown)() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((event: unknown) => void) | null;
      onerror: ((event: unknown) => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onresult = (event: unknown) => {
      const e = event as { results: { [key: number]: { [key: number]: { transcript: string } } } };
      const transcript = e.results[0][0].transcript;
      setInput((prev) => prev + (prev ? " " : "") + transcript);
      setIsListening(false);
    };

    recognition.onerror = (event: unknown) => {
      const e = event as { error: string };
      if (e.error === "not-allowed") {
        setError("Microphone access was denied. Please allow microphone permission and try again.");
      } else if (e.error === "no-speech") {
        setError("No speech detected. Please try again.");
      } else {
        setError(`Voice input error: ${e.error}`);
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
    recognitionRef.current = recognition;
    setIsListening(true);
    setError(null);
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const toggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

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
      if (!res.ok) throw new Error("Failed to save preference.");
      toast(
        next
          ? "Low-risk auto-run enabled for notes, reminders, and tags."
          : "Confirm-to-execute enabled for all agent write actions.",
        "info",
      );
    } catch {
      setAutoApproveLowRisk(!next);
      toast("Could not update execution mode.", "error");
    } finally {
      setTogglingAutoApprove(false);
    }
  };

  const handleRunMission = async (missionId: AgentMissionId) => {
    if (loading || runningMission) return;
    setRunningMission(missionId);
    setMobileDrawerOpen(false);
    setError(null);

    try {
      const res = await fetch("/api/agent/missions", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ missionId, sessionId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Mission execution failed.");
      }
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.response,
          referencedDocs: data.referencedDocs,
          steps: data.steps,
          actions: data.actions,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run mission.");
    } finally {
      setRunningMission(null);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    setLoading(true);
    setError(null);
    setLiveSteps([]);
    setLiveActions([]);
    setLiveStreamText("");
    setLiveSources([]);

    const userText = input.trim();
    const userMessage: ChatMessageItem = { role: "user", content: userText };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: csrfHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ message: userText, sessionId, stream: true }),
      });

      const contentType = res.headers.get("content-type") || "";

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to send message.");
      }

      if (contentType.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let resolvedResult: {
          sessionId?: string;
          response: string;
          referencedDocs?: AgentReferencedDoc[];
          steps?: AgentToolStep[];
          actions?: AgentActionCard[];
        } | null = null;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            const line = frame.split("\n").find((l) => l.startsWith("data: "));
            if (!line) continue;
            const rawJson = line.slice(6).trim();
            if (!rawJson) continue;
            const event = JSON.parse(rawJson) as AgentStreamEvent;

            if (event.type === "run_started" && !sessionId && event.sessionId) {
              setSessionId(event.sessionId);
              router.refresh();
            } else if (event.type === "step") {
              setLiveSteps((prev) => [...prev, event.step]);
            } else if (event.type === "action") {
              setLiveActions((prev) => [...prev, event.action]);
            } else if (event.type === "sources") {
              setLiveSources(event.referencedDocs);
            } else if (event.type === "token") {
              setLiveStreamText((prev) => prev + event.text);
            } else if (event.type === "done") {
              resolvedResult = event.result;
            } else if (event.type === "error") {
              throw new Error(event.error);
            }
          }
        }

        if (resolvedResult) {
          if (!sessionId && resolvedResult.sessionId) {
            setSessionId(resolvedResult.sessionId);
          }
          setMessages((prev) => [
            ...prev,
            {
              role: "assistant",
              content: resolvedResult.response,
              referencedDocs: resolvedResult.referencedDocs,
              steps: resolvedResult.steps,
              actions: resolvedResult.actions,
            },
          ]);
        }
      } else {
        const data = await res.json();
        if (!sessionId && data.sessionId) {
          setSessionId(data.sessionId);
          router.refresh();
        }
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.response,
            referencedDocs: data.referencedDocs,
            steps: data.steps,
            actions: data.actions,
          },
        ]);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to send message.";
      setError(message);
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setLoading(false);
      setLiveSteps([]);
      setLiveActions([]);
      setLiveStreamText("");
      setLiveSources([]);
      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      void handleSend();
    }
  };

  const handleNewChat = () => {
    messagesAbortRef.current?.abort();
    loadSeqRef.current += 1;
    setLoadingMessages(false);
    setError(null);
    setSessionId(null);
    setMessages([]);
  };

  const handleSessionClick = (sid: string) => {
    setError(null);
    setMessages([]);
    setLoadingMessages(true);
    setSessionId(sid);
    void loadMessages(sid);
  };

  const isMicDisabled = loading || loadingMessages || !micSupported;

  const suggestions = [
    "Audit my expiring UAE visas, passports & dues for 30 days",
    "Compare my upcoming card dues against liquid cash",
    "Create a renewal checklist for my soonest expiring document",
    "Summarize my medical & insurance policies",
  ];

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
        {autoApproveLowRisk ? "Low-risk auto-run" : "Confirm-to-execute"}
      </label>
      <Switch
        id={compact ? "agent-mode-switch-mobile" : "agent-mode-switch"}
        checked={autoApproveLowRisk}
        onChange={(checked) => void handleToggleAutoApprove(checked)}
        disabled={togglingAutoApprove}
        aria-label="Toggle between Confirm-to-execute and Low-risk auto-run"
      />
    </div>
  );

  const renderSidebarBody = (isMobile = false) => (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-2.5 px-3 pt-3">
        <Button
          onClick={() => {
            handleNewChat();
            if (isMobile) setMobileDrawerOpen(false);
          }}
          className="w-full"
        >
          <Plus className="h-4 w-4" />
          New mission
        </Button>

        <Tabs>
          <Tab
            value="missions"
            active={sidebarTab === "missions"}
            onClick={() => setSidebarTab("missions")}
            icon={<Sparkles className="h-3.5 w-3.5" />}
          >
            Missions
          </Tab>
          <Tab
            value="history"
            active={sidebarTab === "history"}
            onClick={() => setSidebarTab("history")}
            icon={<History className="h-3.5 w-3.5" />}
          >
            History ({sessions.length})
          </Tab>
        </Tabs>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        {sidebarTab === "missions" ? (
          <div className="space-y-2">
            {AGENT_MISSIONS.map((mission) => {
              const isBusy = runningMission === mission.id;
              return (
                <button
                  key={mission.id}
                  type="button"
                  disabled={loading || loadingMessages || Boolean(runningMission)}
                  onClick={() => void handleRunMission(mission.id)}
                  className="group w-full rounded-lg border border-border-subtle bg-surface-muted/35 p-2.5 text-left transition-colors hover:border-brand/40 hover:bg-brand-subtle/25 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-brand">
                      {mission.badge}
                    </span>
                    {isBusy ? (
                      <LoadingSpinner className="h-3.5 w-3.5 shrink-0 text-brand" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand/70 group-hover:text-brand" />
                    )}
                  </div>
                  <p className="mt-1 text-[12.5px] font-semibold text-text-primary group-hover:text-brand">
                    {mission.shortTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-text-muted">
                    {mission.description}
                  </p>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1">
            {sessions.length === 0 && (
              <p className="py-6 text-center text-[12px] text-text-muted">
                No past missions yet. Start one above!
              </p>
            )}
            {sessions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  handleSessionClick(s.id);
                  if (isMobile) setMobileDrawerOpen(false);
                }}
                className={cn(
                  "w-full truncate rounded-md px-2.5 py-2 text-left text-[12.5px] transition-colors",
                  sessionId === s.id
                    ? "bg-brand-subtle font-semibold text-brand"
                    : "text-text-secondary hover:bg-surface-muted hover:text-text-primary",
                )}
              >
                {s.title}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div className="flex h-[calc(100dvh-11rem)] md:h-[calc(100dvh-7rem)] flex-col overflow-hidden">
        <div className="shrink-0 mb-3 space-y-2">
          <PageHeader
            title="AI Chat"
            subtitle="Conversational cross-module assistant · Passwords & PINs stay encrypted client-side"
            icon={<Sparkles className="h-5 w-5" strokeWidth={1.5} />}
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <div className="hidden sm:block">{renderExecutionToggle(false)}</div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="md:hidden"
                >
                  <Sparkles className="h-3.5 w-3.5 text-brand" />
                  <span>Missions &amp; History</span>
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleNewChat}
                  className="hidden sm:flex"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New mission
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                  className="hidden md:flex"
                  title={sidebarOpen ? "Hide panel" : "Show panel"}
                  aria-label={sidebarOpen ? "Hide panel" : "Show panel"}
                >
                  {sidebarOpen ? (
                    <PanelLeftClose className="h-3.5 w-3.5" />
                  ) : (
                    <PanelLeftOpen className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            }
          />
          <div className="sm:hidden">{renderExecutionToggle(true)}</div>
        </div>

        <div className="flex flex-1 min-h-0 gap-4 overflow-hidden">
          {sidebarOpen && (
            <div className="hidden w-72 shrink-0 md:block h-full">
              <Card className="h-full overflow-hidden p-0">{renderSidebarBody(false)}</Card>
            </div>
          )}

          <div className="flex-1 flex flex-col min-h-0 min-w-0">
            {error && (
              <Alert variant="danger" className="mb-3 shrink-0" onDismiss={() => setError(null)}>
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{error}</span>
              </Alert>
            )}

            <Card className="flex-1 min-h-0 flex flex-col overflow-hidden p-0">
              <div
                ref={messagesContainerRef}
                className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-4"
              >
                {loadingMessages && <ChatMessagesSkeleton />}

                {!loadingMessages && messages.length === 0 && !loading && !runningMission && (
                  <div className="flex h-full flex-col items-center justify-center px-3 py-6 text-center">
                    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-brand/20 bg-brand-subtle text-brand">
                      <Bot className="h-6 w-6" strokeWidth={1.5} />
                    </div>
                    <h3 className="mb-1.5 text-[18px] font-semibold tracking-tight text-text-primary">
                      Your autonomous Life-Ops AI Agent
                    </h3>
                    <p className="max-w-lg text-[13px] leading-relaxed text-text-muted">
                      Ask across Documents (English &amp; Arabic), multi-currency Wealth, Reminders,
                      Notes, and Email Sync — or launch a One-Click Mission from the Missions tab.
                    </p>
                    <div className="mt-5 flex max-w-2xl flex-wrap justify-center gap-2">
                      {suggestions.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => {
                            setInput(suggestion);
                            textareaRef.current?.focus();
                          }}
                          className="rounded-full border border-border-subtle bg-surface px-3.5 py-1.5 text-[11.5px] font-medium text-text-secondary shadow-2xs transition-colors hover:border-brand/40 hover:bg-brand-subtle hover:text-brand"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!loadingMessages &&
                  messages.map((msg, idx) => (
                    <div
                      key={msg.id || `msg-${idx}-${msg.role}-${msg.content.slice(0, 16)}`}
                      className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[92%] sm:max-w-[85%] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 ${
                          msg.role === "user"
                            ? "rounded-br-sm bg-brand text-white shadow-xs"
                            : "rounded-bl-sm border border-border-subtle bg-surface shadow-2xs"
                        }`}
                      >
                        {msg.role === "user" ? (
                          <p className="whitespace-pre-wrap text-sm text-white">{msg.content}</p>
                        ) : (
                          <>
                            {msg.steps && msg.steps.length > 0 && (
                              <AgentStepsTrace steps={msg.steps} />
                            )}
                            <CustomMarkdown content={msg.content} />
                            {msg.actions && msg.actions.length > 0 && (
                              <AgentActionList actions={msg.actions} />
                            )}
                          </>
                        )}
                        {msg.role === "assistant" &&
                          msg.referencedDocs &&
                          msg.referencedDocs.length > 0 && (
                            <div className="mt-3 border-t border-border-subtle pt-2.5">
                              <p className="mb-1.5 font-mono text-[11px] font-medium text-text-muted">
                                Sources ({msg.referencedDocs.length})
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {msg.referencedDocs.map((doc) => (
                                  <Link
                                    key={doc.id}
                                    href={`/documents/${doc.id}`}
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
                  ))}

                {(loading || runningMission) && (
                  <div className="flex justify-start">
                    <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl rounded-bl-sm border border-border-subtle bg-surface px-4 py-3 shadow-2xs">
                      {liveSteps.length > 0 && (
                        <AgentStepsTrace steps={liveSteps} defaultExpanded />
                      )}
                      {liveStreamText ? (
                        <CustomMarkdown content={liveStreamText} />
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-text-muted">
                          <LoadingSpinner className="h-4 w-4 text-brand" />
                          <span>
                            {runningMission
                              ? "Executing autonomous mission across your vault..."
                              : "Reasoning and querying vault tools..."}
                          </span>
                        </div>
                      )}
                      {liveActions.length > 0 && <AgentActionList actions={liveActions} />}
                      {liveSources.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {liveSources.map((doc) => (
                            <span
                              key={doc.id}
                              className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface-muted px-2 py-0.5 text-[10.5px] text-text-muted"
                            >
                              <FileText className="h-3 w-3" />
                              {doc.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              <div className="border-t border-border-subtle bg-surface px-3 py-3 sm:px-4">
                <div className="flex items-end gap-2">
                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      autoResize();
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask Vaulty Agent to audit expiries, analyze cashflow, or draft a plan..."
                    className="input min-h-[76px] flex-1 resize-none px-3 py-2.5 text-sm leading-relaxed"
                    rows={3}
                    disabled={loading || loadingMessages}
                  />
                  <div className="flex flex-col gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={toggleListening}
                      disabled={isMicDisabled}
                      className={cn(
                        "inline-flex h-9 w-9 items-center justify-center rounded-md font-medium shadow-fluent-2 transition-colors",
                        isListening
                          ? "bg-danger text-white"
                          : "bg-brand text-white hover:bg-brand-hover",
                        "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-brand",
                      )}
                      title={
                        !micSupported
                          ? "Voice input not supported in this browser"
                          : isListening
                            ? "Stop listening"
                            : "Voice input"
                      }
                      aria-label={isListening ? "Stop voice input" : "Start voice input"}
                    >
                      {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    </button>
                    <Button
                      onClick={() => void handleSend()}
                      disabled={loading || loadingMessages || !input.trim()}
                      className="h-9 w-9 px-0"
                      aria-label="Send message"
                    >
                      {loading ? (
                        <LoadingSpinner className="w-4 h-4" />
                      ) : (
                        <Send className="h-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>
                {isListening && (
                  <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-danger">
                    <span className="h-1.5 w-1.5 rounded-full bg-danger" />
                    Listening... speak now
                  </p>
                )}
              </div>
            </Card>
          </div>
        </div>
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
                <p className="section-eyebrow">Vaulty Agent</p>
                <h2 className="text-[14px] font-semibold text-text-primary">
                  Missions &amp; History
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="rounded p-1.5 text-text-secondary transition-colors hover:bg-surface-muted"
                aria-label="Close agent panel"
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
