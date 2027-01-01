"use client";

import {
  AlertTriangle,
  Bot,
  FileText,
  History,
  Mic,
  MicOff,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  AgentActionList,
  AgentPlanCard,
  AgentRunMetricsBar,
  AgentStepsTrace,
} from "@/components/ai-assistant/agent/AgentActionCards";
import { useFeedback } from "@/components/providers/FeedbackProvider";
import { PageHeader } from "@/components/shell/PageHeader";
import { Alert } from "@/components/ui/Alert";
import { Button, IconButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CommandBar, CommandBarButton, CommandBarDivider } from "@/components/ui/CommandBar";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { ResizableSplitPane } from "@/components/ui/ResizableSplitPane";
import { Skeleton } from "@/components/ui/Skeleton";
import { Switch } from "@/components/ui/Switch";
import { K, useTranslation } from "@/i18n";
import {
  type AgentActionCard,
  type AgentPlanItem,
  type AgentReferencedDoc,
  type AgentRunMetrics,
  type AgentStreamEvent,
  type AgentToolStep,
} from "@/lib/agent/types";
import { csrfHeaders } from "@/lib/csrf-client";
import { cn } from "@/lib/utils";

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
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t(K.agent.chat.loadingHistory)} className="space-y-4 py-1">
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
  plan?: AgentPlanItem[] | null;
  metrics?: AgentRunMetrics | null;
}

export function ChatClient({
  sessions = [],
}: {
  sessions?: { id: string; title: string; updatedAt: string }[];
}) {
  const router = useRouter();
  const { toast } = useFeedback();
  const { t } = useTranslation();
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(() => sessions[0]?.id ?? null);
  const [loadingMessages, setLoadingMessages] = useState(() => sessions.length > 0);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [autoApproveLowRisk, setAutoApproveLowRisk] = useState(false);
  const [togglingAutoApprove, setTogglingAutoApprove] = useState(false);
  const [liveSteps, setLiveSteps] = useState<AgentToolStep[]>([]);
  const [liveActions, setLiveActions] = useState<AgentActionCard[]>([]);
  const [livePlan, setLivePlan] = useState<AgentPlanItem[]>([]);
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

  const loadMessages = useCallback(
    async (sid: string) => {
      messagesAbortRef.current?.abort();
      const controller = new AbortController();
      messagesAbortRef.current = controller;
      const seq = ++loadSeqRef.current;

      try {
        const res = await fetch(`/api/chat/${sid}/messages`, { signal: controller.signal });
        if (controller.signal.aborted || !mountedRef.current || loadSeqRef.current !== seq) return;
        if (res.ok) {
          const data = await res.json();
          if (controller.signal.aborted || !mountedRef.current || loadSeqRef.current !== seq)
            return;
          setMessages(data.messages || []);
        } else {
          const errData = await res.json().catch(() => ({}));
          if (controller.signal.aborted || !mountedRef.current || loadSeqRef.current !== seq)
            return;
          setError(errData.error || t(K.agent.chat.failedLoad));
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        if (!mountedRef.current || loadSeqRef.current !== seq) return;
        console.error("Failed to load messages:", err);
        setError(t(K.agent.chat.failedLoadRetry));
      } finally {
        if (mountedRef.current && loadSeqRef.current === seq) {
          setLoadingMessages(false);
        }
      }
    },
    [t],
  );

  useEffect(() => {
    if (sessions.length > 0 && !initialLoadedRef.current) {
      initialLoadedRef.current = true;
      void loadMessages(sessions[0].id);
    }
  }, [sessions, loadMessages]);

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
      setError(t(K.agent.chat.voiceNotSupported));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      setError(t(K.agent.chat.micDenied));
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
        setError(t(K.agent.chat.micDeniedRetry));
      } else if (e.error === "no-speech") {
        setError(t(K.agent.chat.noSpeech));
      } else {
        setError(t(K.agent.chat.voiceError, { error: e.error }));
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
      if (!res.ok) throw new Error(t(K.agent.prefSaveFailed));
      toast(next ? t(K.agent.autoRunOn) : t(K.agent.autoRunOff), "info");
    } catch {
      setAutoApproveLowRisk(!next);
      toast(t(K.agent.modeUpdateFailed), "error");
    } finally {
      setTogglingAutoApprove(false);
    }
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    setLoading(true);
    setError(null);
    setLiveSteps([]);
    setLiveActions([]);
    setLivePlan([]);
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
        throw new Error(errData.error || t(K.agent.chat.failedSend));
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
          plan?: AgentPlanItem[] | null;
          metrics?: AgentRunMetrics | null;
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
            } else if (event.type === "plan") {
              setLivePlan(event.plan);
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
              plan: resolvedResult.plan ?? livePlan,
              metrics: resolvedResult.metrics ?? null,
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
            plan: data.plan ?? null,
            metrics: data.metrics ?? null,
          },
        ]);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t(K.agent.chat.failedSend);
      setError(message);
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setLoading(false);
      setLiveSteps([]);
      setLiveActions([]);
      setLivePlan([]);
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
    t(K.agent.chat.suggestion1),
    t(K.agent.chat.suggestion2),
    t(K.agent.chat.suggestion3),
    t(K.agent.chat.suggestion4),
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

  const renderSidebarBody = (isMobile = false) => (
    <div className="flex h-full min-h-0 flex-col">
      {isMobile && (
        <div className="shrink-0 space-y-2.5 px-3 pt-3">
          <Button
            onClick={() => {
              handleNewChat();
              setMobileDrawerOpen(false);
            }}
            className="w-full"
          >
            <Plus className="h-4 w-4" />
            {t(K.agent.chat.newChat)}
          </Button>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto p-3">
        <p className="section-eyebrow px-1 pb-1">{t(K.agent.chat.chats)}</p>
        <div className="space-y-1">
          {sessions.length === 0 && (
            <p className="py-6 text-center text-[12px] text-text-muted">
              {t(K.agent.chat.noChats)}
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
      </div>
    </div>
  );

  return (
    <>
      <div className="flex h-[calc(100dvh-11rem)] md:h-[calc(100dvh-7rem)] flex-col">
        <div className="shrink-0 mb-3 space-y-2">
          <PageHeader
            title={t(K.agent.chat.title)}
            icon={<Sparkles className="h-5 w-5" strokeWidth={1.5} />}
          />
          <CommandBar
            mobileVisibleCount={2}
            farItems={<div className="hidden sm:block">{renderExecutionToggle(false)}</div>}
          >
            <CommandBarButton icon={<Plus className="h-3.5 w-3.5" />} onClick={handleNewChat}>
              {t(K.agent.chat.newChat)}
            </CommandBarButton>
            <CommandBarDivider className="md:hidden" />
            <CommandBarButton
              icon={<History className="h-3.5 w-3.5" />}
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden"
            >
              {t(K.agent.chat.chats)}
            </CommandBarButton>
            <CommandBarDivider className="hidden md:block" />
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
          </CommandBar>
          <div className="sm:hidden">{renderExecutionToggle(true)}</div>
        </div>

        <ResizableSplitPane
          storageKey="vaulty-chat-split"
          defaultWidthLg={25}
          defaultWidthMd={35}
          minPanePercent={20}
          leftVisible={sidebarOpen}
          ariaLabel="Resize chat history and conversation"
          className="overflow-hidden"
          leftClassName="hidden md:flex h-full"
          left={<Card className="h-full overflow-hidden p-0">{renderSidebarBody(false)}</Card>}
          right={
            <>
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

                  {!loadingMessages && messages.length === 0 && !loading && (
                    <div className="flex h-full flex-col items-center justify-center px-3 py-6 text-center">
                      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-brand/20 bg-brand-subtle text-brand">
                        <Bot className="h-6 w-6" strokeWidth={1.5} />
                      </div>
                      <h3 className="mb-1.5 text-[18px] font-semibold tracking-tight text-text-primary">
                        {t(K.agent.chat.emptyTitle)}
                      </h3>
                      <p className="max-w-lg text-[13px] leading-relaxed text-text-muted">
                        {t(K.agent.chat.emptyDesc)}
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
                              <AgentPlanCard plan={msg.plan} />
                              {msg.steps && msg.steps.length > 0 && (
                                <AgentStepsTrace steps={msg.steps} />
                              )}
                              <CustomMarkdown content={msg.content} />
                              <AgentRunMetricsBar metrics={msg.metrics} />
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
                                  {t(K.agent.sources, {
                                    n: msg.referencedDocs.length,
                                  })}
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {msg.referencedDocs.map((doc) => (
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
                    ))}

                  {loading && (
                    <div className="flex justify-start">
                      <div className="max-w-[92%] sm:max-w-[85%] rounded-2xl rounded-bl-sm border border-border-subtle bg-surface px-4 py-3 shadow-2xs">
                        {livePlan.length > 0 && <AgentPlanCard plan={livePlan} />}
                        {liveSteps.length > 0 && (
                          <AgentStepsTrace steps={liveSteps} defaultExpanded />
                        )}
                        {liveStreamText ? (
                          <CustomMarkdown content={liveStreamText} />
                        ) : (
                          <div className="flex items-center gap-2 text-xs text-text-muted">
                            <LoadingSpinner className="h-4 w-4 text-brand" />
                            <span>{t(K.agent.chat.reasoning)}</span>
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
                      placeholder={t(K.agent.chat.placeholder)}
                      className="input min-h-[76px] flex-1 resize-none px-3 py-2.5 text-sm leading-relaxed"
                      rows={3}
                      disabled={loading || loadingMessages}
                    />
                    <div className="flex flex-col gap-2 shrink-0">
                      <IconButton
                        type="button"
                        variant={isListening ? "danger" : "primary"}
                        size="md"
                        onClick={toggleListening}
                        disabled={isMicDisabled}
                        title={
                          !micSupported
                            ? t(K.agent.chat.voiceUnsupportedTitle)
                            : isListening
                              ? t(K.agent.chat.stopVoice)
                              : t(K.agent.chat.startVoice)
                        }
                        aria-label={
                          isListening
                            ? t(K.agent.chat.voiceStopAria)
                            : t(K.agent.chat.voiceStartAria)
                        }
                      >
                        {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                      </IconButton>
                      <Button
                        onClick={() => void handleSend()}
                        disabled={loading || loadingMessages || !input.trim()}
                        className="h-9 w-9 px-0"
                        aria-label={t(K.agent.chat.sendAria)}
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
                      {t(K.agent.chat.listening)}
                    </p>
                  )}
                </div>
              </Card>
            </>
          }
        />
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
                <p className="section-eyebrow">{t(K.agent.chat.title)}</p>
                <h2 className="text-[14px] font-semibold text-text-primary">
                  {t(K.agent.chat.chats)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="rounded p-1.5 text-text-secondary transition-colors hover:bg-surface-muted"
                aria-label={t(K.agent.chat.closePanel)}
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
