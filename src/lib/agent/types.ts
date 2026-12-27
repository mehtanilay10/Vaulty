export type AgentMissionId =
  | "life_admin_audit"
  | "cashflow_guardian"
  | "renewal_orchestrator"
  | "subscription_detective"
  | "uae_relocation_compliance"
  | "tax_readiness_pack"
  | "family_emergency_readiness"
  | "investment_portfolio_pulse";

export type AgentActionRisk = "LOW" | "MEDIUM" | "HIGH";
export type AgentActionStatus = "PENDING_APPROVAL" | "EXECUTED" | "REJECTED" | "FAILED";
export type AgentRunStatus = "RUNNING" | "AWAITING_APPROVAL" | "COMPLETED" | "FAILED";

export interface AgentToolStep {
  id: string;
  toolName: string;
  label: string;
  kind: "read" | "write_proposal" | "write_executed";
  status: "completed" | "failed";
  summary: string;
  durationMs: number;
}

export interface AgentActionCard {
  id: string;
  runId: string;
  toolName: string;
  title: string;
  description: string;
  args: Record<string, unknown>;
  risk: AgentActionRisk;
  status: AgentActionStatus;
  result?: Record<string, unknown> | null;
  errorMessage?: string | null;
  executedAt?: string | null;
}

export interface AgentReferencedDoc {
  id: string;
  name: string;
  folderName?: string;
}

export interface AgentRunResult {
  runId: string;
  sessionId?: string;
  missionType: string;
  status: AgentRunStatus;
  response: string;
  referencedDocs: AgentReferencedDoc[];
  steps: AgentToolStep[];
  actions: AgentActionCard[];
  durationMs: number;
}

export type AgentStreamEvent =
  | { type: "run_started"; runId: string; sessionId?: string }
  | { type: "step"; step: AgentToolStep }
  | { type: "action"; action: AgentActionCard }
  | { type: "token"; text: string }
  | { type: "sources"; referencedDocs: AgentReferencedDoc[] }
  | { type: "done"; result: AgentRunResult }
  | { type: "error"; error: string };

export interface AgentMissionDefinition {
  id: AgentMissionId;
  title: string;
  shortTitle: string;
  description: string;
  badge: string;
  modules: string[];
}

export const AGENT_MISSIONS: readonly AgentMissionDefinition[] = [
  {
    id: "life_admin_audit",
    title: "30-Day Life-Admin Audit",
    shortTitle: "Life-Admin Audit",
    description:
      "Scans expiring documents, overdue reminders, and pending email imports to build an actionable plan.",
    badge: "Cross-Module",
    modules: ["Documents", "Reminders", "Email Sync", "Notes"],
  },
  {
    id: "cashflow_guardian",
    title: "Bill & Cashflow Guardian",
    shortTitle: "Cashflow Guardian",
    description:
      "Compares upcoming card/loan dues and bills against liquid balances per currency to prevent shortfalls.",
    badge: "Financial Guard",
    modules: ["Wealth", "Reminders", "Notes"],
  },
  {
    id: "renewal_orchestrator",
    title: "Document Renewal Orchestrator",
    shortTitle: "Renewal Plan",
    description:
      "Finds your highest-priority expiring ID, Visa, Ejari, or policy and drafts a multi-step renewal checklist.",
    badge: "UAE + Global",
    modules: ["Documents", "Notes", "Reminders"],
  },
  {
    id: "subscription_detective",
    title: "Subscription & Spend Detective",
    shortTitle: "Spend Detective",
    description:
      "Analyzes ledger transactions and email receipts for recurring subscriptions, duplicates, or spikes.",
    badge: "Anomaly Scan",
    modules: ["Wealth", "Email Sync", "Reminders"],
  },
  {
    id: "uae_relocation_compliance",
    title: "UAE & Visa Compliance Check",
    shortTitle: "UAE Compliance",
    description:
      "Audits Emirates ID, Residence Visa, Ejari, DEWA, and 6-month passport validity rules across your vault.",
    badge: "Dubai / UAE",
    modules: ["Documents", "Reminders", "Notes"],
  },
  {
    id: "tax_readiness_pack",
    title: "Tax & Audit Readiness Pack",
    shortTitle: "Tax Readiness",
    description:
      "Gathers ITR/Form 16 docs, interest/dividend income, and deductible PPF/insurance proofs into a tax checklist.",
    badge: "Tax Prep",
    modules: ["Documents", "Wealth", "Notes"],
  },
  {
    id: "family_emergency_readiness",
    title: "Family Emergency Readiness",
    shortTitle: "Family Readiness",
    description:
      "Checks household sharing coverage across Documents, Wealth, Reminders, and Notes for emergency preparedness.",
    badge: "Household",
    modules: ["Family", "Documents", "Notes"],
  },
  {
    id: "investment_portfolio_pulse",
    title: "Investment & Broker Pulse",
    shortTitle: "Portfolio Pulse",
    description:
      "Reviews synced Zerodha/Upstox holdings, P&L, and FD/PPF maturity dates across currency buckets.",
    badge: "Portfolio",
    modules: ["Wealth", "Brokers", "Reminders"],
  },
] as const;
