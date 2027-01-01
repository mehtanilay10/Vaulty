export interface RecurringSourceTransaction {
  id: string;
  description: string;
  amount: number;
  currency: string;
  type: string;
  date: string;
  accountId: string;
  accountName: string;
  category?: string | null;
}

export interface RecurringSourceEmailReminder {
  id: string;
  title: string;
  category: string;
  dueAt: string | null;
  recurrence: string;
  sourceFrom?: string | null;
}

export interface DetectedRecurringItem {
  key: string;
  title: string;
  amount: number | null;
  currency: string | null;
  cadence: "MONTHLY" | "YEARLY";
  nextDueAt: string;
  source: "STATEMENT" | "EMAIL";
  accountId?: string;
  accountName?: string;
  occurrences: number;
  category: "SUBSCRIPTION" | "PAYMENT";
}

function normalizeMerchantKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\b(upi|imps|neft|pos|ach|ecs|auto|autopay|mandate|si|ref|txn|id)\b/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 3)
    .join(" ");
}

function titleCase(text: string): string {
  return text
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Detects recurring subscriptions and bill renewals from recent debit
 * transactions and pending email reminder imports.
 */
export function detectRecurringSubscriptions(
  transactions: RecurringSourceTransaction[],
  emailReminders: RecurringSourceEmailReminder[],
  now = new Date(),
): DetectedRecurringItem[] {
  const results: DetectedRecurringItem[] = [];
  const seenKeys = new Set<string>();

  // 1. Group outflow/debit transactions by normalized merchant key
  const outflowTypes = new Set(["WITHDRAWAL", "PURCHASE", "FEE", "PAYMENT", "DEBIT", "EXPENSE"]);
  const groups = new Map<string, RecurringSourceTransaction[]>();
  for (const tx of transactions) {
    if (!outflowTypes.has(tx.type)) continue;
    const key = normalizeMerchantKey(tx.description);
    if (key.length < 3) continue;
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }

  for (const [key, list] of groups.entries()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );

    const intervals: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const days =
        (new Date(sorted[i].date).getTime() - new Date(sorted[i - 1].date).getTime()) / 86_400_000;
      if (days >= 20) intervals.push(days);
    }
    if (intervals.length === 0) continue;

    const avgInterval = intervals.reduce((sum, d) => sum + d, 0) / intervals.length;
    let cadence: "MONTHLY" | "YEARLY" | null = null;
    if (avgInterval >= 25 && avgInterval <= 36) cadence = "MONTHLY";
    else if (avgInterval >= 340 && avgInterval <= 390) cadence = "YEARLY";
    if (!cadence) continue;

    const latest = sorted[sorted.length - 1];
    const avgAmount = Math.round(
      sorted.reduce((sum, tx) => sum + Math.abs(tx.amount), 0) / sorted.length,
    );

    const nextDate = new Date(latest.date);
    while (nextDate.getTime() <= now.getTime()) {
      if (cadence === "MONTHLY") nextDate.setMonth(nextDate.getMonth() + 1);
      else nextDate.setFullYear(nextDate.getFullYear() + 1);
    }

    seenKeys.add(key);
    results.push({
      key: `tx-${key}`,
      title: titleCase(key),
      amount: avgAmount,
      currency: latest.currency,
      cadence,
      nextDueAt: nextDate.toISOString(),
      source: "STATEMENT",
      accountId: latest.accountId,
      accountName: latest.accountName,
      occurrences: sorted.length,
      category:
        latest.category?.toUpperCase().includes("SUBSCRIPTION") || avgAmount < 3000
          ? "SUBSCRIPTION"
          : "PAYMENT",
    });
  }

  // 2. Include pending email-detected recurring subscriptions/bills
  for (const rem of emailReminders) {
    const key = normalizeMerchantKey(rem.title);
    if (!key || seenKeys.has(key)) continue;
    const due = rem.dueAt ? new Date(rem.dueAt) : new Date(now.getTime() + 7 * 86_400_000);
    seenKeys.add(key);
    results.push({
      key: `email-${rem.id}`,
      title: rem.title,
      amount: null,
      currency: null,
      cadence: rem.recurrence === "YEARLY" ? "YEARLY" : "MONTHLY",
      nextDueAt: due.toISOString(),
      source: "EMAIL",
      occurrences: 1,
      category: rem.category === "SUBSCRIPTION" ? "SUBSCRIPTION" : "PAYMENT",
    });
  }

  return results.sort((a, b) => new Date(a.nextDueAt).getTime() - new Date(b.nextDueAt).getTime());
}
