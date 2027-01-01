import { getGeminiApiKeys } from "@/lib/gemini";
import { prisma } from "@/lib/prisma";

import { runVaultyAgent } from "./runner";
import { executeReadTool, stageOrExecuteWriteTool } from "./tools";
import type {
  AgentActionCard,
  AgentMissionId,
  AgentPlanItem,
  AgentReferencedDoc,
  AgentRunResult,
  AgentRunStatus,
  AgentToolStep,
} from "./types";
import { buildPlanItems, computeRunMetrics, MISSION_PLAN_STEPS } from "./types";

const MISSION_PROMPTS: Record<AgentMissionId, string> = {
  life_admin_audit:
    "Run a 30-day Life-Admin Audit: call get_expiring_items, list_reminders, and get_pending_email_imports. Summarize urgent expiries, overdue items, and pending email imports, and propose concrete reminders or checklist notes to resolve them.",
  cashflow_guardian:
    "Run a Bill & Cashflow Guardian check: call get_wealth_summary, get_expiring_items, and query_transactions. Compare upcoming credit card/loan dues and payment reminders against liquid savings/current balances per currency (never mix currencies). Propose reminders for any upcoming due or shortfall risk.",
  renewal_orchestrator:
    "Run the Document Renewal Orchestrator: call get_expiring_items and search_documents for passports, national IDs, visas, tenancy agreements, or insurance policies expiring soon. Draft a step-by-step renewal checklist note and propose staggered reminders.",
  subscription_detective:
    "Run Subscription & Spend Detective: call query_transactions and get_pending_email_imports. Identify recurring subscriptions, duplicate charges, or high spend spikes and propose review/cancellation reminders if needed.",
  identity_travel_compliance:
    "Run Identity & Travel Compliance Check: call search_documents for passport, national ID, visa, or travel records and get_expiring_items. Verify validity windows ahead of visa/travel and propose a compliance checklist note or renewal reminder.",
  tax_readiness_pack:
    "Run Tax & Audit Readiness Pack: call search_documents for tax, ITR, Form 16, PPF, or insurance proofs, plus get_wealth_summary and query_transactions. Summarize tax-relevant proofs and propose a filing preparation checklist note.",
  family_emergency_readiness:
    "Run Family Emergency Readiness: call get_family_sharing_status, search_documents, and search_notes. Identify whether essential health, identity, and property documents are covered for family members and propose a family emergency checklist note.",
  investment_portfolio_pulse:
    "Run Investment & Broker Pulse: call get_broker_holdings, get_wealth_summary, and get_expiring_items. Summarize equity/MF holdings, P&L, and FD/PPF maturity dates per currency and propose maturity/rebalance review reminders.",
};

/**
 * Deterministic cross-module fallback for proactive missions when running offline,
 * in unit tests, or without live Gemini API keys.
 */
async function runDeterministicMission(
  userId: string,
  missionId: AgentMissionId,
  sessionId?: string | null,
): Promise<AgentRunResult> {
  const startedAt = Date.now();
  const userRecord = await prisma.user.findUnique({
    where: { id: userId },
    select: { agentAutoApproveLowRisk: true },
  });
  const autoApproveLowRisk = userRecord?.agentAutoApproveLowRisk ?? false;

  const run = await prisma.agentRun.create({
    data: {
      userId,
      sessionId: sessionId || null,
      missionType: missionId,
      goal: `Autonomous Mission: ${missionId}`,
      status: "RUNNING",
    },
  });

  const steps: AgentToolStep[] = [];
  const actions: AgentActionCard[] = [];
  const refDocs = new Map<string, AgentReferencedDoc>();
  let response = "";

  const runRead = async (toolName: string, label: string, args: Record<string, unknown>) => {
    const t0 = Date.now();
    const out = await executeReadTool(toolName, args, userId);
    out.referencedDocs?.forEach((d) => refDocs.set(d.id, d));
    steps.push({
      id: `step-${Date.now()}-${toolName}`,
      toolName,
      label,
      kind: "read",
      status: "completed",
      summary: out.summary,
      durationMs: Date.now() - t0,
    });
    return out;
  };

  const proposeWrite = async (
    toolName: "create_reminder" | "create_note_checklist",
    args: Record<string, unknown>,
  ) => {
    const t0 = Date.now();
    const card = await stageOrExecuteWriteTool({
      runId: run.id,
      userId,
      toolName,
      rawArgs: args,
      autoApproveLowRisk,
    });
    actions.push(card);
    steps.push({
      id: `step-${Date.now()}-${toolName}`,
      toolName,
      label: toolName === "create_reminder" ? "Create Reminder" : "Create Checklist Note",
      kind: card.status === "EXECUTED" ? "write_executed" : "write_proposal",
      status: card.status === "FAILED" ? "failed" : "completed",
      summary: card.title,
      durationMs: Date.now() - t0,
    });
  };

  if (missionId === "life_admin_audit") {
    const exp = await runRead("get_expiring_items", "Scan Expiring Documents & Dues", {
      daysAhead: 45,
    });
    const emails = await runRead("get_pending_email_imports", "Inspect Pending Email Imports", {});

    const expData = exp.data as {
      expiringDocuments: Array<{ id: string; name: string; expiryDate: string | null }>;
      upcomingReminders: Array<{ title: string; dueAt: string; overdue: boolean }>;
      accountPaymentDues: Array<{ name: string; monthlyDueDay: number | null; currency: string }>;
    };
    const emailData = emails.data as {
      pendingTransactions: unknown[];
      pendingDocuments: unknown[];
      pendingReminders: unknown[];
    };

    const totalPendingEmails =
      emailData.pendingTransactions.length +
      emailData.pendingDocuments.length +
      emailData.pendingReminders.length;

    response = [
      "## 30-Day Life-Admin Audit",
      `- **Expiring Documents (next 45 days):** ${expData.expiringDocuments.length}`,
      `- **Active / Overdue Reminders:** ${expData.upcomingReminders.length}`,
      `- **Pending Email Sync Detections:** ${totalPendingEmails}`,
      "",
      expData.expiringDocuments.length > 0
        ? "### Priority Expiries\n" +
          expData.expiringDocuments
            .map((d) => `- **${d.name}** — expires \`${d.expiryDate || "soon"}\``)
            .join("\n")
        : "No expiring documents detected in the next 45 days.",
    ].join("\n");

    if (expData.expiringDocuments.length > 0) {
      await proposeWrite("create_note_checklist", {
        title: "30-Day Life-Admin Action Plan",
        content: response,
        todos: [
          ...expData.expiringDocuments.slice(0, 4).map((d) => `Renew ${d.name} (${d.expiryDate})`),
          ...(totalPendingEmails > 0
            ? [`Review ${totalPendingEmails} pending Email Sync discoveries`]
            : []),
        ],
      });
    }
  } else if (missionId === "cashflow_guardian") {
    const wealth = await runRead("get_wealth_summary", "Analyze Multi-Currency Liquidity", {});
    const exp = await runRead("get_expiring_items", "Check Upcoming Payment Dues", {
      daysAhead: 21,
    });

    const wealthData = wealth.data as {
      summary: {
        currencyTotals: Array<{
          currency: string;
          totalAssets: number;
          totalLiabilities: number;
          netWorth: number;
        }>;
      };
      activeAccounts: Array<{
        id: string;
        name: string;
        type: string;
        currency: string;
        balance: number;
        dueDate: number | null;
      }>;
    };
    const expData = exp.data as {
      upcomingReminders: Array<{ title: string; category: string; dueAt: string }>;
    };

    const liquidByCurrency = new Map<string, number>();
    for (const acc of wealthData.activeAccounts) {
      if (acc.type === "SAVINGS_ACCOUNT" || acc.type === "CURRENT_ACCOUNT" || acc.type === "CASH") {
        liquidByCurrency.set(acc.currency, (liquidByCurrency.get(acc.currency) || 0) + acc.balance);
      }
    }

    const cardsAndLoans = wealthData.activeAccounts.filter(
      (a) => a.type === "CREDIT_CARD" || a.type === "LOAN",
    );
    const warnings: string[] = [];

    for (const liability of cardsAndLoans) {
      const liquid = liquidByCurrency.get(liability.currency) || 0;
      const absDebt = Math.abs(liability.balance);
      if (absDebt > liquid && absDebt > 0) {
        warnings.push(
          `**${liability.name}** (${liability.currency} ${absDebt.toLocaleString()}) exceeds liquid ${liability.currency} cash (${liquid.toLocaleString()}).`,
        );
      }
    }

    response = [
      "## Bill & Cashflow Guardian Report",
      "### Liquid Reserves by Currency",
      ...(liquidByCurrency.size > 0
        ? Array.from(liquidByCurrency.entries()).map(
            ([cur, amt]) =>
              `- **${cur}**: ${amt.toLocaleString()} available across checking/savings`,
          )
        : ["- No active liquid savings/checking accounts found."]),
      "",
      "### Liability & Due-Date Risks",
      ...(warnings.length > 0
        ? warnings.map((w) => `- ⚠️ ${w}`)
        : ["- All tracked liabilities are covered by liquid reserves in matching currencies."]),
      expData.upcomingReminders.length > 0
        ? `\n### Upcoming Payment/Due Reminders (${expData.upcomingReminders.length})\n` +
          expData.upcomingReminders
            .slice(0, 5)
            .map((r) => `- **${r.title}** on \`${r.dueAt}\``)
            .join("\n")
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    const topCard = cardsAndLoans[0];
    if (topCard && topCard.dueDate) {
      const due = new Date();
      due.setDate(topCard.dueDate);
      if (due.getTime() < Date.now()) due.setMonth(due.getMonth() + 1);
      await proposeWrite("create_reminder", {
        title: `Pay ${topCard.name} (${topCard.currency})`,
        description: `Cashflow Guardian check for ${topCard.name} due on day ${topCard.dueDate}.`,
        category: "PAYMENT",
        dueAt: due.toISOString().slice(0, 10),
        wealthAccountId: topCard.id,
      });
    }
  } else if (missionId === "renewal_orchestrator") {
    const exp = await runRead("get_expiring_items", "Find Priority Expiring Document", {
      daysAhead: 180,
    });
    const expData = exp.data as {
      expiringDocuments: Array<{
        id: string;
        name: string;
        folder: string;
        expiryDate: string | null;
      }>;
    };
    const topDoc = expData.expiringDocuments[0];

    if (topDoc) {
      response = [
        `## Renewal Plan: ${topDoc.name}`,
        `- **Folder:** ${topDoc.folder}`,
        `- **Printed Expiry:** \`${topDoc.expiryDate || "Upcoming"}\``,
        "",
        "### Orchestrated Next Steps",
        "1. Verify supporting ID & address proofs inside Vaulty.",
        "2. Book renewal appointment / submit portal renewal before the 30-day window.",
        "3. Scan & append the updated document into Vaulty so expiry alerts roll forward.",
      ].join("\n");

      await proposeWrite("create_note_checklist", {
        title: `Renewal Checklist: ${topDoc.name}`,
        content: response,
        todos: [
          `Verify supporting documents for ${topDoc.name}`,
          `Submit renewal application before ${topDoc.expiryDate || "deadline"}`,
          `Scan and upload renewed copy to ${topDoc.folder}`,
        ],
      });
      await proposeWrite("create_reminder", {
        title: `Submit renewal for ${topDoc.name}`,
        description: `Target expiry date: ${topDoc.expiryDate || "soon"}`,
        category: "DOCUMENT",
        dueAt: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
        documentId: topDoc.id,
      });
    } else {
      response =
        "## Renewal Orchestrator\nNo documents with expiry dates within the next 180 days were found.";
    }
  } else if (missionId === "subscription_detective") {
    const txsOut = await runRead("query_transactions", "Scan Recent Transactions", { limit: 40 });
    const emails = await runRead("get_pending_email_imports", "Check Email Receipts", {});
    const txs = txsOut.data as Array<{
      description: string;
      amount: number;
      currency: string;
      type: string;
      category: string | null;
    }>;

    const counts = new Map<string, { count: number; total: number; currency: string }>();
    for (const tx of txs) {
      const key = (tx.description || "Transaction").trim().toLowerCase();
      const entry = counts.get(key) || { count: 0, total: 0, currency: tx.currency };
      entry.count += 1;
      entry.total += Math.abs(tx.amount);
      counts.set(key, entry);
    }

    const recurring = Array.from(counts.entries())
      .filter(([, v]) => v.count >= 2)
      .slice(0, 5);

    const emailData = emails.data as { pendingTransactions: unknown[] };

    response = [
      "## Subscription & Spend Detective",
      `- Analyzed **${txs.length}** ledger transaction(s) and **${emailData.pendingTransactions.length}** pending email transaction(s).`,
      recurring.length > 0
        ? "### Repeated Merchants / Subscriptions\n" +
          recurring
            .map(
              ([name, info]) =>
                `- **${name}** — ${info.count}x totaling ${info.currency} ${info.total.toLocaleString()}`,
            )
            .join("\n")
        : "No duplicate or recurring charges flagged across recent ledger entries.",
    ].join("\n");

    if (recurring.length > 0) {
      const [merchant, info] = recurring[0];
      await proposeWrite("create_reminder", {
        title: `Review recurring spend: ${merchant}`,
        description: `Detected ${info.count} charges (${info.currency} ${info.total.toLocaleString()}).`,
        category: "SUBSCRIPTION",
        dueAt: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
      });
    }
  } else if (missionId === "identity_travel_compliance") {
    const docsOut = await runRead("search_documents", "Scan Identity & Travel Documents", {
      query: "passport id visa travel insurance",
      limit: 12,
    });
    const exp = await runRead("get_expiring_items", "Check 180-Day Expiry Window", {
      daysAhead: 180,
    });
    const docs = Array.isArray(docsOut.data)
      ? (docsOut.data as Array<{ id: string; name: string; expiryDate: string | null }>)
      : [];
    const expData = exp.data as {
      expiringDocuments: Array<{ id: string; name: string; expiryDate: string | null }>;
    };

    response = [
      "## Identity & Travel Compliance Check",
      `- **Matched Identity / Travel Docs:** ${docs.length}`,
      `- **Expiring within 180 days:** ${expData.expiringDocuments.length}`,
      docs.length > 0
        ? "### Key Compliance Records\n" +
          docs
            .slice(0, 8)
            .map((d) => `- **${d.name}**${d.expiryDate ? ` — expires \`${d.expiryDate}\`` : ""}`)
            .join("\n")
        : "No passport, ID, or visa documents found yet.",
    ].join("\n");

    await proposeWrite("create_note_checklist", {
      title: "Identity & Travel Compliance Checklist",
      content: response,
      todos: [
        "Verify passport validity window before upcoming travel or visa applications",
        "Confirm tenancy agreement and utility account details are up to date",
        "Ensure ID and health insurance copies are backed up",
      ],
    });
  } else if (missionId === "tax_readiness_pack") {
    const docsOut = await runRead("search_documents", "Search Tax & Deduction Proofs", {
      query: "tax itr form 16 ppf insurance receipt",
      limit: 12,
    });
    const wealth = await runRead("get_wealth_summary", "Inspect Tax-Advantaged Accounts", {});
    const docs = Array.isArray(docsOut.data)
      ? (docsOut.data as Array<{ name: string; folderName: string }>)
      : [];
    const wealthData = wealth.data as {
      activeAccounts: Array<{ name: string; type: string; currency: string; balance: number }>;
    };
    const taxAccounts = wealthData.activeAccounts.filter(
      (a) => a.type === "PPF" || a.type === "PF" || a.type === "FIXED_DEPOSIT",
    );

    response = [
      "## Tax & Audit Readiness Pack",
      `- **Tax & Deduction Documents Found:** ${docs.length}`,
      `- **Tracked Tax-Advantaged / Deposit Accounts:** ${taxAccounts.length}`,
      docs.length > 0
        ? "### Collected Proofs\n" +
          docs
            .slice(0, 8)
            .map((d) => `- **${d.name}** (${d.folderName})`)
            .join("\n")
        : "Upload Form 16, ITR acknowledgements, or deduction proofs to populate your tax pack.",
    ].join("\n");

    await proposeWrite("create_note_checklist", {
      title: "Tax Filing Readiness Checklist",
      content: response,
      todos: [
        "Verify latest ITR / Form 16 and salary certificates",
        "Confirm interest/dividend statements across bank & broker accounts",
        "Attach insurance & PPF/PF deduction receipts",
      ],
    });
  } else if (missionId === "family_emergency_readiness") {
    const fam = await runRead("get_family_sharing_status", "Audit Family Sharing Coverage", {});
    const docsOut = await runRead("search_documents", "Check Essential Policies & IDs", {
      query: "health insurance passport emergency deed",
      limit: 12,
    });
    const famData = fam.data as {
      sharedWithMembers: Array<{
        memberName: string;
        modules: { documents: boolean; wealth: boolean; reminders: boolean; notes: boolean };
      }>;
    };
    const docs = Array.isArray(docsOut.data) ? (docsOut.data as Array<{ name: string }>) : [];

    response = [
      "## Family Emergency Readiness",
      `- **Trusted Household Members Configured:** ${famData.sharedWithMembers.length}`,
      `- **Core Emergency Documents Indexed:** ${docs.length}`,
      famData.sharedWithMembers.length > 0
        ? famData.sharedWithMembers
            .map(
              (m) =>
                `- **${m.memberName}** — Docs: ${m.modules.documents ? "Yes" : "No"}, Wealth: ${m.modules.wealth ? "Yes" : "No"}, Notes: ${m.modules.notes ? "Yes" : "No"}`,
            )
            .join("\n")
        : "No outgoing family members configured yet under `/planning-sharing/family`.",
    ].join("\n");

    await proposeWrite("create_note_checklist", {
      title: "Family Emergency Continuity Plan",
      content: response,
      todos: [
        "Verify at least 1 family member has read-only Documents & Notes access",
        "Confirm health insurance TPA & emergency contacts are pinned",
        "Verify offline vault recovery key is stored safely",
      ],
    });
  } else {
    const holdingsOut = await runRead("get_broker_holdings", "Load Synced Broker Holdings", {});
    const wealth = await runRead("get_wealth_summary", "Inspect Investment & FD Accounts", {});
    const holdings = Array.isArray(holdingsOut.data)
      ? (holdingsOut.data as Array<{
          symbol: string;
          broker: string;
          currentValue: number;
          pnl: number;
          currency: string;
        }>)
      : [];
    const wealthData = wealth.data as {
      activeAccounts: Array<{
        id: string;
        name: string;
        type: string;
        currency: string;
        balance: number;
      }>;
    };
    const invAccounts = wealthData.activeAccounts.filter(
      (a) =>
        a.type === "STOCK_PORTFOLIO" ||
        a.type === "MUTUAL_FUND" ||
        a.type === "FIXED_DEPOSIT" ||
        a.type === "PPF",
    );

    response = [
      "## Investment & Broker Pulse",
      `- **Synced Broker Holdings:** ${holdings.length}`,
      `- **Active Investment / Deposit Accounts:** ${invAccounts.length}`,
      holdings.length > 0
        ? "### Top Holdings\n" +
          holdings
            .slice(0, 6)
            .map(
              (h) =>
                `- **${h.symbol}** (${h.broker}) — ${h.currency} ${h.currentValue.toLocaleString()} (P&L ${h.pnl >= 0 ? "+" : ""}${h.pnl.toLocaleString()})`,
            )
            .join("\n")
        : invAccounts.length > 0
          ? "### Investment Accounts\n" +
            invAccounts
              .map(
                (a) => `- **${a.name}** (${a.type}) — ${a.currency} ${a.balance.toLocaleString()}`,
              )
              .join("\n")
          : "Connect Zerodha/Upstox or add an investment account to track portfolio pulse.",
    ].join("\n");

    if (invAccounts[0]) {
      await proposeWrite("create_reminder", {
        title: `Quarterly review: ${invAccounts[0].name}`,
        description: "Review asset allocation, broker sync status, and upcoming maturity dates.",
        category: "PERSONAL",
        dueAt: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
        wealthAccountId: invAccounts[0].id,
      });
    }
  }

  const refList = Array.from(refDocs.values());
  const status: AgentRunStatus = actions.some((a) => a.status === "PENDING_APPROVAL")
    ? "AWAITING_APPROVAL"
    : "COMPLETED";
  const durationMs = Date.now() - startedAt;
  const planItems: AgentPlanItem[] = buildPlanItems(MISSION_PLAN_STEPS[missionId]);
  const metrics = computeRunMetrics({
    steps,
    actions,
    referencedDocsCount: refList.length,
    memoriesRecalled: 0,
    planSubmitted: planItems.length > 0,
    durationMs,
  });

  await prisma.agentRun.update({
    where: { id: run.id },
    data: {
      status,
      planJson: planItems as unknown as object,
      planSummary: planItems.map((i) => i.text).join(" → "),
      stepsJson: steps as unknown as object,
      metricsJson: metrics as unknown as object,
      finalResponse: response,
      durationMs,
    },
  });

  if (sessionId) {
    await prisma.chatMessage.create({
      data: {
        sessionId,
        role: "assistant",
        content: response,
        referencedDocs: JSON.stringify(refList),
        agentRunId: run.id,
      },
    });
  }

  return {
    runId: run.id,
    sessionId: sessionId || undefined,
    missionType: missionId,
    status,
    response,
    referencedDocs: refList,
    steps,
    actions,
    plan: planItems.length > 0 ? planItems : undefined,
    metrics,
    durationMs,
  };
}

export async function executeAgentMission(params: {
  userId: string;
  missionId: AgentMissionId;
  sessionId?: string | null;
}): Promise<AgentRunResult> {
  if (getGeminiApiKeys().length === 0) {
    return runDeterministicMission(params.userId, params.missionId, params.sessionId);
  }

  try {
    return await runVaultyAgent({
      userId: params.userId,
      message: MISSION_PROMPTS[params.missionId],
      sessionId: params.sessionId,
      missionType: params.missionId,
    });
  } catch (err) {
    console.warn(`[Agent Mission ${params.missionId}] Falling back to deterministic runner:`, err);
    return runDeterministicMission(params.userId, params.missionId, params.sessionId);
  }
}
