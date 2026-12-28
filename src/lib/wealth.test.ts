import { describe, expect, it } from "vitest";

import {
  calculateAccountInterestAmount,
  calculateInterestAmount,
  calculateWealthSummary,
  formatAccountDuration,
  formatWealthAccountType,
  getBalanceDelta,
  getEffectiveAccountExpiryDate,
  getUpcomingReminders,
  isLiabilityType,
  isPhysicalAssetType,
  isValidAccountNumber,
  isValidCurrency,
  isValidInterestRate,
  isValidPin,
  isValidTenureMonths,
  isValidVoucherPin,
  normalizeCurrency,
  normalizeStringArray,
  normalizeWealthAccountType,
  parseNotifyDays,
  validateDueDate,
} from "./wealth";

describe("calculateWealthSummary currency grouping", () => {
  it("keeps each currency separate and does not produce a mixed-currency net worth", () => {
    const result = calculateWealthSummary([
      { type: "SAVINGS_ACCOUNT", currentBalance: 100000, currency: "INR" },
      { type: "CREDIT_CARD", currentBalance: 10000, currency: "INR" },
      { type: "SAVINGS_ACCOUNT", currentBalance: 2500, currency: "USD" },
    ]);

    expect(result.currency).toBeNull();
    expect(result.summary.totalAssets).toBe(0);
    expect(result.summary.totalLiabilities).toBe(0);
    expect(result.summary.netWorth).toBe(0);
    expect(result.summary.currencyTotals).toEqual([
      expect.objectContaining({
        currency: "INR",
        totalAssets: 100000,
        totalLiabilities: 10000,
        netWorth: 90000,
      }),
      expect.objectContaining({
        currency: "USD",
        totalAssets: 2500,
        totalLiabilities: 0,
        netWorth: 2500,
      }),
    ]);
  });

  it("retains a simple top-level summary for a single currency", () => {
    const result = calculateWealthSummary([
      { type: "SAVINGS_ACCOUNT", currentBalance: 1200, currency: "EUR" },
    ]);
    expect(result.currency).toBe("EUR");
    expect(result.summary.netWorth).toBe(1200);
  });
});

describe("validateDueDate", () => {
  it("accepts null due date", () => {
    expect(validateDueDate(null)).toEqual({ valid: true });
  });

  it("rejects days outside 1-31", () => {
    expect(validateDueDate(0)).toEqual({
      valid: false,
      error: "Due date must be a day between 1 and 31.",
    });
    expect(validateDueDate(32)).toEqual({
      valid: false,
      error: "Due date must be a day between 1 and 31.",
    });
    expect(validateDueDate(-5)).toEqual({
      valid: false,
      error: "Due date must be a day between 1 and 31.",
    });
  });

  it("accepts valid days within 1-31 when no context date is provided", () => {
    expect(validateDueDate(1)).toEqual({ valid: true });
    expect(validateDueDate(15)).toEqual({ valid: true });
    expect(validateDueDate(31)).toEqual({ valid: true });
  });

  it("context-aware validation rejects days exceeding month days", () => {
    // Non-leap year February (28 days)
    const feb2025 = new Date("2025-02-10");
    expect(validateDueDate(28, feb2025)).toEqual({ valid: true });
    expect(validateDueDate(29, feb2025)).toEqual({
      valid: false,
      error: "Due date 29 is invalid for February (has 28 days).",
    });
    expect(validateDueDate(30, feb2025)).toEqual({
      valid: false,
      error: "Due date 30 is invalid for February (has 28 days).",
    });

    // Leap year February (29 days)
    const feb2024 = new Date("2024-02-15");
    expect(validateDueDate(29, feb2024)).toEqual({ valid: true });
    expect(validateDueDate(30, feb2024)).toEqual({
      valid: false,
      error: "Due date 30 is invalid for February (has 29 days).",
    });

    // 30-day month (April)
    const apr2026 = new Date("2026-04-01");
    expect(validateDueDate(30, apr2026)).toEqual({ valid: true });
    expect(validateDueDate(31, apr2026)).toEqual({
      valid: false,
      error: "Due date 31 is invalid for April (has 30 days).",
    });
  });
});

describe("isValidCurrency", () => {
  it("validates 3-letter currency codes", () => {
    expect(isValidCurrency("INR")).toBe(true);
    expect(isValidCurrency("USD")).toBe(true);
    expect(isValidCurrency("eur")).toBe(true);
    expect(isValidCurrency("  GBP  ")).toBe(true);
  });

  it("rejects invalid currencies", () => {
    expect(isValidCurrency("")).toBe(false);
    expect(isValidCurrency("US")).toBe(false);
    expect(isValidCurrency("USDD")).toBe(false);
    expect(isValidCurrency("123")).toBe(false);
    expect(isValidCurrency(null)).toBe(false);
    expect(isValidCurrency(undefined)).toBe(false);
  });
});

describe("getBalanceDelta", () => {
  it("calculates balance delta correctly for asset accounts", () => {
    expect(getBalanceDelta("SAVINGS_ACCOUNT", "DEPOSIT", 500)).toBe(500);
    expect(getBalanceDelta("SAVINGS_ACCOUNT", "WITHDRAWAL", 500)).toBe(-500);
  });

  it("calculates balance delta correctly for liability accounts", () => {
    expect(getBalanceDelta("CREDIT_CARD", "PURCHASE", 500)).toBe(500);
    expect(getBalanceDelta("CREDIT_CARD", "PAYMENT", 500)).toBe(-500);
  });
});

describe("isValidPin", () => {
  it("accepts 4 to 6 numeric digits", () => {
    expect(isValidPin("1234")).toBe(true);
    expect(isValidPin("12345")).toBe(true);
    expect(isValidPin("123456")).toBe(true);
  });

  it("rejects non-numeric characters or invalid lengths", () => {
    expect(isValidPin("123")).toBe(false);
    expect(isValidPin("1234567")).toBe(false);
    expect(isValidPin("12a4")).toBe(false);
    expect(isValidPin("abcd")).toBe(false);
    expect(isValidPin("")).toBe(false);
  });
});

describe("isValidAccountNumber", () => {
  it("accepts alphanumeric strings between 4 and 34 characters", () => {
    expect(isValidAccountNumber("1234567890")).toBe(true);
    expect(isValidAccountNumber("GB82WEST12345698765432")).toBe(true);
    expect(isValidAccountNumber("ACC-1234 5678")).toBe(true);
  });

  it("rejects invalid lengths or characters", () => {
    expect(isValidAccountNumber("123")).toBe(false);
    expect(isValidAccountNumber("A".repeat(35))).toBe(false);
    expect(isValidAccountNumber("1234<script>")).toBe(false);
  });
});

describe("isValidInterestRate", () => {
  it("accepts rates between 0 and 100", () => {
    expect(isValidInterestRate(0)).toBe(true);
    expect(isValidInterestRate(7.5)).toBe(true);
    expect(isValidInterestRate(100)).toBe(true);
  });

  it("rejects rates outside 0-100 or non-finite numbers", () => {
    expect(isValidInterestRate(-0.1)).toBe(false);
    expect(isValidInterestRate(100.1)).toBe(false);
    expect(isValidInterestRate(NaN)).toBe(false);
    expect(isValidInterestRate(Infinity)).toBe(false);
  });
});

describe("isValidTenureMonths", () => {
  it("accepts positive integers within 1-1200", () => {
    expect(isValidTenureMonths(1)).toBe(true);
    expect(isValidTenureMonths(12)).toBe(true);
    expect(isValidTenureMonths(360)).toBe(true);
    expect(isValidTenureMonths(1200)).toBe(true);
  });

  it("rejects zero, negative, out-of-bounds, or non-integer numbers", () => {
    expect(isValidTenureMonths(0)).toBe(false);
    expect(isValidTenureMonths(-12)).toBe(false);
    expect(isValidTenureMonths(1201)).toBe(false);
    expect(isValidTenureMonths(12.5)).toBe(false);
    expect(isValidTenureMonths("12")).toBe(false);
  });
});

describe("normalizeStringArray", () => {
  it("preserves strings and converts numbers/booleans without losing data", () => {
    expect(normalizeStringArray(["tag1", 123, true, "  tag2  "])).toEqual([
      "tag1",
      "123",
      "true",
      "tag2",
    ]);
  });

  it("handles single string or number values", () => {
    expect(normalizeStringArray("tag1, tag2")).toEqual(["tag1", "tag2"]);
    expect(normalizeStringArray(42)).toEqual(["42"]);
  });

  it("drops null and empty values cleanly", () => {
    expect(normalizeStringArray([null, undefined, "", "   "])).toEqual([]);
    expect(normalizeStringArray(null)).toEqual([]);
  });
});

describe("normalizeCurrency", () => {
  it("returns uppercase 3-letter currency code", () => {
    expect(normalizeCurrency("usd")).toBe("USD");
    expect(normalizeCurrency("eur")).toBe("EUR");
  });

  it("falls back to INR or custom fallback when invalid", () => {
    expect(normalizeCurrency("INVALID")).toBe("INR");
    expect(normalizeCurrency("INVALID", "USD")).toBe("USD");
  });
});

describe("parseNotifyDays", () => {
  it("allows setting an empty array to disable notifications", () => {
    expect(parseNotifyDays([])).toEqual([]);
    expect(parseNotifyDays("")).toEqual([]);
  });

  it("parses valid notification day numbers from array or string", () => {
    expect(parseNotifyDays([7, 3, 1, 0])).toEqual([7, 3, 1, 0]);
    expect(parseNotifyDays("30, 7, 1")).toEqual([30, 7, 1]);
  });

  it("filters out invalid or out-of-range days", () => {
    expect(parseNotifyDays([7, -1, 500, "abc", 2])).toEqual([7, 2]);
  });

  it("falls back to default days when null or undefined", () => {
    expect(parseNotifyDays(null)).toEqual([7, 3, 1, 0]);
    expect(parseNotifyDays(undefined, [30, 7, 1, 0])).toEqual([30, 7, 1, 0]);
  });
});

describe("formatAccountDuration", () => {
  it("formats full years, months, and days with total day count", () => {
    expect(formatAccountDuration("2025-01-15", "2026-01-15")).toBe("1 year (365 days)");
    expect(formatAccountDuration("2025-01-15", "2026-07-15")).toBe("1 year, 6 months (546 days)");
    expect(formatAccountDuration("2025-01-01", "2025-03-16")).toBe("2 months, 15 days (74 days)");
  });

  it("formats sub-month durations in days", () => {
    expect(formatAccountDuration("2025-01-01", "2025-01-21")).toBe("20 days");
    expect(formatAccountDuration("2025-01-01", "2025-01-01")).toBe("0 days");
  });

  it("returns null when dates are missing, invalid, or endDate precedes startDate", () => {
    expect(formatAccountDuration(null, "2026-01-01")).toBeNull();
    expect(formatAccountDuration("2025-01-01", null)).toBeNull();
    expect(formatAccountDuration("2026-01-01", "2025-01-01")).toBeNull();
    expect(formatAccountDuration("invalid", "2025-01-01")).toBeNull();
  });
});

describe("isValidVoucherPin", () => {
  it("accepts 4 to 32 alphanumeric, hyphen, or underscore characters", () => {
    expect(isValidVoucherPin("1234")).toBe(true);
    expect(isValidVoucherPin("123456")).toBe(true);
    expect(isValidVoucherPin("AB12-CD34_EF")).toBe(true);
  });

  it("rejects empty, too-short, or invalid characters", () => {
    expect(isValidVoucherPin("123")).toBe(false);
    expect(isValidVoucherPin("1234 5678")).toBe(false);
    expect(isValidVoucherPin("A".repeat(33))).toBe(false);
    expect(isValidVoucherPin("")).toBe(false);
  });
});

describe("calculateInterestAmount", () => {
  it("computes maturity minus principal rounded to 2 decimals", () => {
    expect(calculateInterestAmount(100000, 107500)).toBe(7500);
    expect(calculateInterestAmount("50000.25", "54125.80")).toBe(4125.55);
  });

  it("returns null if either value is missing or invalid", () => {
    expect(calculateInterestAmount(100000, null)).toBeNull();
    expect(calculateInterestAmount(null, 107500)).toBeNull();
    expect(calculateInterestAmount(100000, "")).toBeNull();
  });
});

describe("calculateAccountInterestAmount", () => {
  it("uses installment * tenure for recurring deposits when both are provided", () => {
    expect(
      calculateAccountInterestAmount({
        type: "RECURRING_DEPOSIT",
        currentBalance: 10000,
        emiAmount: 5000,
        tenureMonths: 12,
        maturityAmount: 62500,
      }),
    ).toBe(2500);
  });

  it("falls back to maturityAmount - currentBalance when installment or tenure is absent", () => {
    expect(
      calculateAccountInterestAmount({
        type: "RECURRING_DEPOSIT",
        currentBalance: 60000,
        maturityAmount: 62500,
      }),
    ).toBe(2500);
    expect(
      calculateAccountInterestAmount({
        type: "FIXED_DEPOSIT",
        currentBalance: 100000,
        maturityAmount: 107500,
      }),
    ).toBe(7500);
  });
});

describe("wealth account type helpers & reminders", () => {
  it("consolidates VOUCHER into GIFT_CARD and formats Gift Card / Voucher label", () => {
    expect(normalizeWealthAccountType("VOUCHER")).toBe("GIFT_CARD");
    expect(normalizeWealthAccountType("FIXED_DEPOSIT")).toBe("FIXED_DEPOSIT");
    expect(formatWealthAccountType("GIFT_CARD")).toBe("Gift Card / Voucher");
    expect(formatWealthAccountType("VOUCHER")).toBe("Gift Card / Voucher");
    expect(formatWealthAccountType("PPF")).toBe("PPF");
    expect(formatWealthAccountType("RECURRING_DEPOSIT")).toBe("Recurring Deposit");
    expect(formatWealthAccountType("REAL_ESTATE")).toBe("Real Estate / Home");
    expect(formatWealthAccountType("GOLD")).toBe("Gold");
    expect(formatWealthAccountType("SILVER")).toBe("Silver");
    expect(formatWealthAccountType("JEWELLERY")).toBe("Jewellery");
    expect(formatWealthAccountType("VEHICLE")).toBe("Vehicle");
    expect(formatWealthAccountType("COLLECTIBLE")).toBe("Collectible");
  });

  it("keeps physical/estimated assets separate from financial account totals and netWorth", () => {
    expect(isPhysicalAssetType("REAL_ESTATE")).toBe(true);
    expect(isPhysicalAssetType("GOLD")).toBe(true);
    expect(isPhysicalAssetType("SILVER")).toBe(true);
    expect(isPhysicalAssetType("JEWELLERY")).toBe(true);
    expect(isPhysicalAssetType("VEHICLE")).toBe(true);
    expect(isPhysicalAssetType("COLLECTIBLE")).toBe(true);
    expect(isPhysicalAssetType("SAVINGS_ACCOUNT")).toBe(false);
    expect(isLiabilityType("REAL_ESTATE")).toBe(false);
    expect(isLiabilityType("GOLD")).toBe(false);

    const result = calculateWealthSummary([
      { type: "SAVINGS_ACCOUNT", currentBalance: 500000, currency: "INR" },
      { type: "LOAN", currentBalance: 200000, currency: "INR" },
      { type: "REAL_ESTATE", currentBalance: 7500000, currency: "INR" },
      { type: "GOLD", currentBalance: 450000, currency: "INR" },
      { type: "SILVER", currentBalance: 85000, currency: "INR" },
      { type: "JEWELLERY", currentBalance: 320000, currency: "INR" },
    ]);
    expect(result.summary.accountCount).toBe(2);
    expect(result.summary.totalAssets).toBe(500000);
    expect(result.summary.totalLiabilities).toBe(200000);
    expect(result.summary.netWorth).toBe(300000);
    expect(result.summary.physicalAssetCount).toBe(4);
    expect(result.summary.totalPhysicalAssets).toBe(8355000);
    expect(result.breakdown.physicalAssetByType).toHaveLength(4);
  });

  it("uses endDate for maturity-based accounts and expiryDate otherwise", () => {
    expect(
      getEffectiveAccountExpiryDate({
        type: "FIXED_DEPOSIT",
        endDate: "2027-01-15",
        expiryDate: "2026-12-01",
      }),
    ).toBe("2027-01-15");
    expect(
      getEffectiveAccountExpiryDate({
        type: "GIFT_CARD",
        endDate: "2027-01-15",
        expiryDate: "2026-12-01",
      }),
    ).toBe("2026-12-01");
  });

  it("includes LOAN payment due and FD/RD/PPF endDate in upcoming reminders", () => {
    const today = new Date("2026-11-30T00:00:00Z");
    const reminders = getUpcomingReminders(
      [
        { id: "loan-1", name: "Home Loan", type: "LOAN", dueDate: 3 },
        { id: "fd-1", name: "HDFC FD", type: "FIXED_DEPOSIT", endDate: "2026-12-10" },
      ],
      today,
    );
    expect(reminders).toEqual([
      {
        accountId: "loan-1",
        accountName: "Home Loan",
        type: "LOAN",
        reminderType: "PAYMENT_DUE",
        dueDate: 3,
      },
      {
        accountId: "fd-1",
        accountName: "HDFC FD",
        type: "FIXED_DEPOSIT",
        reminderType: "EXPIRY",
        dueDate: "2026-12-10",
      },
    ]);
  });
});
