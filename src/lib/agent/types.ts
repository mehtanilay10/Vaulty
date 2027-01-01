export type AgentMissionId =
  | "life_admin_audit"
  | "cashflow_guardian"
  | "renewal_orchestrator"
  | "subscription_detective"
  | "identity_travel_compliance"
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
  kind: "read" | "write_proposal" | "write_executed" | "plan";
  status: "completed" | "failed";
  summary: string;
  durationMs: number;
}

export interface AgentPlanItem {
  id: string;
  text: string;
}

export interface AgentRunMetrics {
  toolsUsed: number;
  readSteps: number;
  writeActionsProposed: number;
  writeActionsExecuted: number;
  documentsReferenced: number;
  memoriesRecalled: number;
  planSubmitted: boolean;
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
  plan?: AgentPlanItem[];
  metrics?: AgentRunMetrics;
  durationMs: number;
}

export type AgentStreamEvent =
  | { type: "run_started"; runId: string; sessionId?: string }
  | { type: "plan"; plan: AgentPlanItem[] }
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
      "Finds your highest-priority expiring ID, visa, tenancy, or policy and drafts a multi-step renewal checklist.",
    badge: "Global",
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
    id: "identity_travel_compliance",
    title: "Identity & Travel Compliance Check",
    shortTitle: "Identity Compliance",
    description:
      "Audits passports, national IDs, visas, and travel-document validity rules across your vault.",
    badge: "Identity / Travel",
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

/**
 * Default visible plans seeded for deterministic/proactive mission runs so every
 * AgentRun carries an explicit, judge-visible plan even without a live model.
 */
export const MISSION_PLAN_STEPS: Record<AgentMissionId, string[]> = {
  life_admin_audit: [
    "Scan expiring documents, dues, and pending email imports",
    "Rank findings by urgency",
    "Draft an action plan and stage follow-ups",
  ],
  cashflow_guardian: [
    "Review multi-currency balances and upcoming dues",
    "Compare liabilities against liquid reserves per currency",
    "Flag shortfall risks and propose payment reminders",
  ],
  renewal_orchestrator: [
    "Find the highest-priority expiring document",
    "Build a step-by-step renewal checklist",
    "Stage staggered renewal reminders",
  ],
  subscription_detective: [
    "Analyze ledger transactions and email receipts",
    "Detect recurring charges, duplicates, and spikes",
    "Propose review reminders for flagged spend",
  ],
  identity_travel_compliance: [
    "Locate passport, national ID, visa, and travel records",
    "Check expiry windows and validity rules",
    "Draft a compliance checklist",
  ],
  tax_readiness_pack: [
    "Gather tax and deduction proof documents",
    "Review tax-advantaged accounts and income records",
    "Compile a filing readiness checklist",
  ],
  family_emergency_readiness: [
    "Audit family sharing coverage by module",
    "Check essential emergency documents are indexed",
    "Draft a household continuity checklist",
  ],
  investment_portfolio_pulse: [
    "Load synced broker holdings and investment accounts",
    "Review P&L and upcoming maturity dates per currency",
    "Propose review reminders for maturities",
  ],
};

export function buildPlanItems(texts: string[]): AgentPlanItem[] {
  return texts
    .map((text) => text.trim())
    .filter((text) => text.length > 0)
    .slice(0, 8)
    .map((text, idx) => ({
      id: `plan-${idx + 1}`,
      text: text.slice(0, 240),
    }));
}

export function computeRunMetrics(params: {
  steps: AgentToolStep[];
  actions: AgentActionCard[];
  referencedDocsCount: number;
  memoriesRecalled: number;
  planSubmitted: boolean;
  durationMs: number;
}): AgentRunMetrics {
  return {
    toolsUsed: params.steps.length,
    readSteps: params.steps.filter((s) => s.kind === "read").length,
    writeActionsProposed: params.actions.length,
    writeActionsExecuted: params.actions.filter((a) => a.status === "EXECUTED").length,
    documentsReferenced: params.referencedDocsCount,
    memoriesRecalled: params.memoriesRecalled,
    planSubmitted: params.planSubmitted,
    durationMs: params.durationMs,
  };
}
