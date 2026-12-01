import {
  getBalanceDelta,
  isLiabilityType,
  isPhysicalAssetType,
  normalizeCurrency,
} from "@/lib/wealth";

export interface AnalyticsAccount {
  id: string;
  name: string;
  type: string;
  currency?: string | null;
  currentBalance: number;
  status: string;
}

export interface AnalyticsTransaction {
  id: string;
  accountId: string;
  type: string;
  amount: number;
  date: Date | string;
  description: string;
  category: string | null;
  accountType: string;
  accountCurrency: string;
  accountName: string;
}

export interface NetWorthPoint {
  month: string; // YYYY-MM
  label: string; // e.g. "Dec 2025"
  netWorth: number;
}

export interface CurrencyNetWorthSeries {
  currency: string;
  points: NetWorthPoint[];
}

const DAY_MS = 86_400_000;

function toTime(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/**
 * Balance of an account at a point in time, reconstructed by walking backwards
 * from the stored currentBalance and undoing every later transaction delta.
 */
export function balanceAtTime(
  account: AnalyticsAccount,
  transactions: AnalyticsTransaction[],
  at: Date,
): number {
  const atTime = at.getTime();
  let balance = account.currentBalance;
  for (const tx of transactions) {
    if (tx.accountId !== account.id) continue;
    if (toTime(tx.date) <= atTime) continue;
    balance -= getBalanceDelta(account.type, tx.type, tx.amount);
  }
  return balance;
}

/**
 * Monthly net-worth series per currency over the last `months` months.
 * Physical assets are excluded (they are estimated valuations, not net worth),
 * matching calculateWealthSummary semantics: assets positive, liabilities negative.
 */
export function computeNetWorthSeries(
  accounts: AnalyticsAccount[],
  transactions: AnalyticsTransaction[],
  months = 12,
  now = new Date(),
): CurrencyNetWorthSeries[] {
  const financial = accounts.filter((a) => a.status === "ACTIVE" && !isPhysicalAssetType(a.type));
  if (financial.length === 0) return [];

  // Month-end checkpoints: oldest first.
  const checkpoints: Date[] = [];
  for (let i = months - 1; i >= 0; i--) {
    checkpoints.push(endOfMonth(new Date(now.getFullYear(), now.getMonth() - i, 1)));
  }

  const byCurrency = new Map<string, CurrencyNetWorthSeries>();
  for (const account of financial) {
    const currency = normalizeCurrency(account.currency);
    const series = byCurrency.get(currency) ?? { currency, points: [] };
    byCurrency.set(currency, series);
    if (series.points.length === 0) {
      for (const cp of checkpoints) {
        series.points.push({ month: monthKey(cp), label: monthLabel(cp), netWorth: 0 });
      }
    }
  }

  // Group transactions per account once.
  const txsByAccount = new Map<string, AnalyticsTransaction[]>();
  for (const tx of transactions) {
    const list = txsByAccount.get(tx.accountId) ?? [];
    list.push(tx);
    txsByAccount.set(tx.accountId, list);
  }

  for (const account of financial) {
    const currency = normalizeCurrency(account.currency);
    const series = byCurrency.get(currency);
    if (!series) continue;
    const accountTxs = txsByAccount.get(account.id) ?? [];
    const isLiability = isLiabilityType(account.type);

    series.points.forEach((point, index) => {
      const balance = balanceAtTime(account, accountTxs, checkpoints[index]);
      const contribution = isLiability ? -Math.abs(balance) : balance;
      point.netWorth += contribution;
    });
  }

  return [...byCurrency.values()].map((series) => ({
    ...series,
    points: series.points.map((p) => ({ ...p, netWorth: Number(p.netWorth.toFixed(2)) })),
  }));
}

const SPENDING_EXCLUDED_TYPES = new Set(["TRANSFER_IN", "TRANSFER_OUT", "ADJUSTMENT"]);

export interface SpendingCategory {
  category: string;
  amount: number;
  count: number;
}

/**
 * Money-out totals by category over the last `months` months, across asset
 * (non-liability, non-physical) accounts in the given currency. Transfers and
 * adjustments are excluded since they are not real spending.
 */
export function computeSpendingByCategory(
  accounts: AnalyticsAccount[],
  transactions: AnalyticsTransaction[],
  currency: string,
  months = 6,
  now = new Date(),
): { categories: SpendingCategory[]; total: number } {
  const cutoff = now.getTime() - months * 30.44 * DAY_MS;
  const assetAccounts = new Map(
    accounts
      .filter(
        (a) =>
          a.status === "ACTIVE" &&
          !isLiabilityType(a.type) &&
          !isPhysicalAssetType(a.type) &&
          normalizeCurrency(a.currency) === currency,
      )
      .map((a) => [a.id, a.type]),
  );

  const totals = new Map<string, SpendingCategory>();
  let total = 0;

  for (const tx of transactions) {
    if (toTime(tx.date) < cutoff) continue;
    const accountType = assetAccounts.get(tx.accountId);
    if (!accountType) continue;
    if (SPENDING_EXCLUDED_TYPES.has(tx.type)) continue;

    const delta = getBalanceDelta(accountType, tx.type, tx.amount);
    if (delta >= 0) continue; // inflow, not spending

    const spent = Math.abs(delta);
    const category = tx.category?.trim() || "Uncategorized";
    const entry = totals.get(category) ?? { category, amount: 0, count: 0 };
    entry.amount += spent;
    entry.count += 1;
    totals.set(category, entry);
    total += spent;
  }

  const categories = [...totals.values()]
    .map((c) => ({ ...c, amount: Number(c.amount.toFixed(2)) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);

  return { categories, total: Number(total.toFixed(2)) };
}

export interface RecurringTransaction {
  key: string;
  description: string;
  accountName: string;
  currency: string;
  averageAmount: number;
  occurrences: number;
  intervalDays: number;
  frequency: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
  lastDate: string;
  nextExpectedDate: string;
}

function normalizeRecurringKey(description: string): string {
  return description
    .toLowerCase()
    .replace(/\b(ref|txn|transaction|utr|cheque|chq|neft|imps|rtgs)\b[:\-#]?\s*[a-z0-9]+/g, " ")
    .replace(/[#]?\b\d{4,}\b/g, " ") // long reference numbers
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function classifyFrequency(intervalDays: number): RecurringTransaction["frequency"] | null {
  if (intervalDays >= 5 && intervalDays <= 9) return "WEEKLY";
  if (intervalDays >= 25 && intervalDays <= 35) return "MONTHLY";
  if (intervalDays >= 80 && intervalDays <= 100) return "QUARTERLY";
  if (intervalDays >= 350 && intervalDays <= 380) return "YEARLY";
  return null;
}

/**
 * Detect repeating transactions (subscriptions, EMIs, rent, SIPs) by grouping
 * on a normalized description + amount bucket and checking interval regularity.
 */
export function detectRecurringTransactions(
  accounts: AnalyticsAccount[],
  transactions: AnalyticsTransaction[],
  limit = 8,
): RecurringTransaction[] {
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const groups = new Map<string, { txs: AnalyticsTransaction[]; account: AnalyticsAccount }>();

  for (const tx of transactions) {
    if (SPENDING_EXCLUDED_TYPES.has(tx.type)) continue;
    const account = accountById.get(tx.accountId);
    if (!account || isLiabilityType(account.type) || isPhysicalAssetType(account.type)) continue;
    if (account.status !== "ACTIVE") continue;

    const key = `${account.id}|${normalizeRecurringKey(tx.description)}|${Math.round(Math.abs(tx.amount))}`;
    if (key.split("|")[1].length < 3) continue; // too-generic descriptions
    const group = groups.get(key) ?? { txs: [], account };
    group.txs.push(tx);
    groups.set(key, group);
  }

  const results: RecurringTransaction[] = [];
  for (const [key, group] of groups) {
    if (group.txs.length < 3) continue;
    const sorted = [...group.txs].sort((a, b) => toTime(a.date) - toTime(b.date));
    const intervals = sorted
      .slice(1)
      .map((tx, i) => (toTime(tx.date) - toTime(sorted[i].date)) / DAY_MS);
    const intervalDays = Math.round(median(intervals));
    const frequency = classifyFrequency(intervalDays);
    if (!frequency) continue;

    // Regularity check: most intervals should be within ±40% of the median.
    const consistent = intervals.filter(
      (d) => Math.abs(d - intervalDays) <= Math.max(3, intervalDays * 0.4),
    ).length;
    if (consistent < intervals.length * 0.6) continue;

    const amounts = sorted.map((t) => Math.abs(t.amount));
    const last = sorted[sorted.length - 1];
    const nextDate = new Date(toTime(last.date) + intervalDays * DAY_MS);

    results.push({
      key,
      description: last.description || "Recurring transaction",
      accountName: group.account.name,
      currency: normalizeCurrency(group.account.currency),
      averageAmount: Number((amounts.reduce((s, a) => s + a, 0) / amounts.length).toFixed(2)),
      occurrences: sorted.length,
      intervalDays,
      frequency,
      lastDate: last.date instanceof Date ? last.date.toISOString() : String(last.date),
      nextExpectedDate: nextDate.toISOString(),
    });
  }

  return results
    .sort((a, b) => b.occurrences - a.occurrences || b.averageAmount - a.averageAmount)
    .slice(0, limit);
}

export const INVESTMENT_ACCOUNT_TYPES = [
  "MUTUAL_FUND",
  "STOCK_PORTFOLIO",
  "FIXED_DEPOSIT",
  "RECURRING_DEPOSIT",
  "PPF",
  "PF",
] as const;

/**
 * XIRR (extended internal rate of return) via bisection on the annualized
 * rate. Cashflows use the investor's perspective: balance-decreasing
 * transactions are money invested (negative), balance-increasing ones are
 * money returned (positive), and the current balance is the terminal inflow.
 * Returns annualized return as a percentage, or null when not computable.
 */
export function computeXirr(
  account: AnalyticsAccount,
  transactions: AnalyticsTransaction[],
  now = new Date(),
): number | null {
  if (account.currentBalance <= 0) return null;

  const flows: Array<{ amount: number; time: number }> = [];
  for (const tx of transactions) {
    if (tx.accountId !== account.id) continue;
    // INTEREST/DIVIDEND are earnings, not cashflows — they remain inside the
    // terminal balance. TRANSFERs/ADJUSTMENTs are internal and skipped too.
    if (
      tx.type === "ADJUSTMENT" ||
      tx.type === "TRANSFER_IN" ||
      tx.type === "TRANSFER_OUT" ||
      tx.type === "INTEREST" ||
      tx.type === "DIVIDEND"
    )
      continue;
    const delta = getBalanceDelta(account.type, tx.type, tx.amount);
    if (delta === 0) continue;
    // Investor perspective: paying money in is negative, receiving is positive.
    flows.push({ amount: -delta, time: toTime(tx.date) });
  }

  const terminalValue = account.currentBalance;
  flows.push({ amount: terminalValue, time: now.getTime() });
  if (flows.length < 2) return null;

  const hasNegative = flows.some((f) => f.amount < 0);
  const hasPositive = flows.some((f) => f.amount > 0);
  if (!hasNegative || !hasPositive) return null;

  const t0 = Math.min(...flows.map((f) => f.time));
  const npv = (rate: number) =>
    flows.reduce((sum, f) => {
      const years = (f.time - t0) / (365 * DAY_MS);
      return sum + f.amount / Math.pow(1 + rate, years);
    }, 0);

  // Bisection: NPV is monotonically decreasing in rate for conventional flows.
  let lo = -0.9999;
  let hi = 10; // 1000% annualized upper bound
  let fLo = npv(lo);
  let fHi = npv(hi);
  if (fLo * fHi > 0) return null;

  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-7) break;
    if (fLo * fMid <= 0) {
      hi = mid;
      fHi = fMid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }

  const rate = (lo + hi) / 2;
  if (!Number.isFinite(rate)) return null;
  return Number((rate * 100).toFixed(2));
}
