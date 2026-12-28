import type { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import { recalculateAccountRunningBalances } from "./wealth-balance";

describe("recalculateAccountRunningBalances", () => {
  it("computes chronological running balances and executes a single batched SQL update", async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: "tx-1",
        type: "DEPOSIT",
        amount: "1000.00",
        balanceAfter: "1000.00",
      },
      {
        id: "tx-2",
        type: "WITHDRAWAL",
        amount: "250.00",
        balanceAfter: "0.00", // stale
      },
      {
        id: "tx-3",
        type: "INTEREST",
        amount: "50.00",
        balanceAfter: "0.00", // stale
      },
    ]);
    const executeRaw = vi.fn().mockResolvedValue(2);

    const mockTx = {
      wealthTransaction: { findMany },
      $executeRaw: executeRaw,
    } as unknown as Prisma.TransactionClient;

    const result = await recalculateAccountRunningBalances(mockTx, "acc-1", "SAVINGS_ACCOUNT", 500);

    expect(result.finalBalance).toBe(1300);
    expect(result.recalculated.map((item) => item.balanceAfter)).toEqual([
      "1500.00",
      "1250.00",
      "1300.00",
    ]);
    expect(executeRaw).toHaveBeenCalledTimes(1);
  });

  it("skips SQL update when all running balances already match", async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: "tx-1",
        type: "DEPOSIT",
        amount: "500.00",
        balanceAfter: "500.00",
      },
    ]);
    const executeRaw = vi.fn();

    const mockTx = {
      wealthTransaction: { findMany },
      $executeRaw: executeRaw,
    } as unknown as Prisma.TransactionClient;

    const result = await recalculateAccountRunningBalances(mockTx, "acc-1", "SAVINGS_ACCOUNT", 0);

    expect(result.finalBalance).toBe(500);
    expect(executeRaw).not.toHaveBeenCalled();
  });
});
