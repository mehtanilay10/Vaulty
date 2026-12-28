import { describe, expect, it } from "vitest";

import {
  type AnalyticsAccount,
  type AnalyticsTransaction,
  balanceAtTime,
  computeNetWorthSeries,
  computeSpendingByCategory,
  computeXirr,
  detectRecurringTransactions,
} from "./wealth-analytics";

const account = (overrides: Partial<AnalyticsAccount> = {}): AnalyticsAccount => ({
  id: "acc-1",
  name: "HDFC Savings",
  type: "SAVINGS_ACCOUNT",
  currency: "INR",
  currentBalance: 10000,
  status: "ACTIVE",
  ...overrides,
});

const tx = (overrides: Partial<AnalyticsTransaction> = {}): AnalyticsTransaction => ({
  id: Math.random().toString(36).slice(2),
  accountId: "acc-1",
  type: "DEPOSIT",
  amount: 1000,
  date: new Date("2025-06-01"),
  description: "Test transaction",
  category: null,
  accountType: "SAVINGS_ACCOUNT",
  accountCurrency: "INR",
  accountName: "HDFC Savings",
  ...overrides,
});

describe("balanceAtTime", () => {
  it("reconstructs balance by undoing later deltas", () => {
    const acc = account({ currentBalance: 15000 });
    const txs = [
      tx({ type: "DEPOSIT", amount: 10000, date: new Date("2025-01-01") }),
      tx({ type: "WITHDRAWAL", amount: 2000, date: new Date("2025-03-01") }),
      tx({ type: "DEPOSIT", amount: 5000, date: new Date("2025-06-01") }),
    ];
    // currentBalance 15000; before June tx balance = 15000 - 5000 = 10000
    expect(balanceAtTime(acc, txs, new Date("2025-05-15"))).toBe(10000);
    // before March tx: 10000 + 2000 = 12000
    expect(balanceAtTime(acc, txs, new Date("2025-02-15"))).toBe(12000);
    // after all txs: current
    expect(balanceAtTime(acc, txs, new Date("2025-12-31"))).toBe(15000);
  });
});

describe("computeNetWorthSeries", () => {
  it("aggregates assets minus liabilities per currency", () => {
    const now = new Date("2025-12-15");
    const accounts = [
      account({ id: "a1", currentBalance: 100000 }),
      account({
        id: "a2",
        name: "Credit Card",
        type: "CREDIT_CARD",
        currentBalance: -5000,
      }),
      account({ id: "a3", name: "Gold", type: "GOLD", currentBalance: 999999 }),
    ];
    const series = computeNetWorthSeries(accounts, [], 3, now);
    expect(series).toHaveLength(1);
    expect(series[0].currency).toBe("INR");
    const last = series[0].points[series[0].points.length - 1];
    // 100000 asset - 5000 liability; physical asset excluded
    expect(last.netWorth).toBe(95000);
  });
});

describe("computeSpendingByCategory", () => {
  it("counts outflows by category and ignores transfers/inflows", () => {
    const now = new Date("2025-12-01");
    const accounts = [account()];
    const txs = [
      tx({ type: "WITHDRAWAL", amount: 500, category: "Food", date: new Date("2025-11-10") }),
      tx({ type: "WITHDRAWAL", amount: 300, category: "Food", date: new Date("2025-11-12") }),
      tx({ type: "WITHDRAWAL", amount: 1200, category: "Rent", date: new Date("2025-11-15") }),
      tx({ type: "DEPOSIT", amount: 9000, category: "Salary", date: new Date("2025-11-01") }),
      tx({
        type: "TRANSFER_OUT",
        amount: 4000,
        category: "Move",
        date: new Date("2025-11-05"),
      }),
      tx({ type: "WITHDRAWAL", amount: 100, category: "Old", date: new Date("2024-01-01") }),
    ];
    const { categories, total } = computeSpendingByCategory(accounts, txs, "INR", 6, now);
    expect(total).toBe(2000);
    expect(categories[0]).toMatchObject({ category: "Rent", amount: 1200 });
    expect(categories.find((c) => c.category === "Food")?.amount).toBe(800);
  });
});

describe("detectRecurringTransactions", () => {
  it("detects monthly subscriptions", () => {
    const accounts = [account()];
    const txs = [1, 2, 3, 4].map((i) =>
      tx({
        type: "PAYMENT",
        amount: 499,
        description: "Netflix subscription payment",
        date: new Date(Date.UTC(2025, 8 + i, 5)),
      }),
    );
    const recurring = detectRecurringTransactions(accounts, txs, 8);
    // pin "now" isn't used by detect; dates are fixed monthly-ish
    expect(recurring.length).toBeGreaterThan(0);
    expect(recurring[0].frequency).toBe("MONTHLY");
    expect(recurring[0].averageAmount).toBe(499);
  });

  it("ignores one-off transactions", () => {
    const accounts = [account()];
    const txs = [tx({ type: "WITHDRAWAL", amount: 100, description: "Random" })];
    expect(detectRecurringTransactions(accounts, txs)).toHaveLength(0);
  });
});

describe("computeXirr", () => {
  it("computes a positive annualized return", () => {
    const now = new Date("2025-12-01");
    const mf = account({
      id: "mf-1",
      name: "Index Fund",
      type: "MUTUAL_FUND",
      currentBalance: 121000,
    });
    const txs = [
      // Invested 100k a year ago, gained 21k
      tx({
        accountId: "mf-1",
        accountType: "MUTUAL_FUND",
        type: "DEPOSIT",
        amount: 100000,
        date: new Date("2024-12-01"),
      }),
    ];
    const rate = computeXirr(mf, txs, now);
    expect(rate).not.toBeNull();
    // ~21% over 1 year
    expect(rate!).toBeGreaterThan(15);
    expect(rate!).toBeLessThan(30);
  });

  it("returns null without mixed flows", () => {
    const now = new Date("2025-12-01");
    const txs = [
      tx({
        accountId: "mf-2",
        accountType: "MUTUAL_FUND",
        type: "DEPOSIT",
        amount: 50000,
        date: new Date("2025-01-01"),
      }),
    ];
    // only one real flow + terminal => flows.length >= 2 but all same sign?
    // deposit => negative flow, terminal positive => mixed, actually computable.
    // A truly uncomputable case: zero balance.
    const empty = account({ id: "mf-3", type: "MUTUAL_FUND", currentBalance: 0 });
    expect(computeXirr(empty, txs, now)).toBeNull();
  });
});
