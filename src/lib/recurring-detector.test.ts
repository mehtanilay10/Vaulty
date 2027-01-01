import { describe, expect, it } from "vitest";

import { detectRecurringSubscriptions } from "./recurring-detector";

describe("detectRecurringSubscriptions", () => {
  it("detects monthly recurring debit transactions and projects next due date", () => {
    const now = new Date("2026-03-10T00:00:00.000Z");
    const items = detectRecurringSubscriptions(
      [
        {
          id: "1",
          description: "UPI/NETFLIX INDIA/1234",
          amount: 649,
          currency: "INR",
          type: "DEBIT",
          date: "2026-01-15T00:00:00.000Z",
          accountId: "acc-1",
          accountName: "HDFC Savings",
        },
        {
          id: "2",
          description: "UPI/NETFLIX INDIA/5678",
          amount: 649,
          currency: "INR",
          type: "DEBIT",
          date: "2026-02-15T00:00:00.000Z",
          accountId: "acc-1",
          accountName: "HDFC Savings",
        },
      ],
      [],
      now,
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: "Netflix India",
      amount: 649,
      currency: "INR",
      cadence: "MONTHLY",
      source: "STATEMENT",
      occurrences: 2,
      category: "SUBSCRIPTION",
    });
    expect(items[0].nextDueAt.slice(0, 10)).toBe("2026-03-15");
  });

  it("merges email reminder imports without duplicating already-detected merchants", () => {
    const now = new Date("2026-03-10T00:00:00.000Z");
    const items = detectRecurringSubscriptions(
      [],
      [
        {
          id: "er-1",
          title: "Adobe Creative Cloud",
          category: "SUBSCRIPTION",
          dueAt: "2026-03-20T00:00:00.000Z",
          recurrence: "MONTHLY",
        },
      ],
      now,
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      key: "email-er-1",
      title: "Adobe Creative Cloud",
      cadence: "MONTHLY",
      source: "EMAIL",
      category: "SUBSCRIPTION",
    });
  });
});
