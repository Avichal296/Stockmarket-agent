import { describe, expect, it } from "vitest";
import { runSmaBacktest, type BacktestCandle } from "./engine.js";

function bars(closes: number[]): BacktestCandle[] {
  return closes.map((close, index) => ({ date: `2026-01-${String(index + 1).padStart(2, "0")}`, open: close, high: close + 1, low: close - 1, close, volume: 10_000 }));
}

describe("runSmaBacktest", () => {
  it("does not trade before a crossover and returns benchmark/equity data", () => {
    const result = runSmaBacktest(bars([10, 10, 10, 10, 10, 10, 10, 10]), { startingCapital: 10_000, fastPeriod: 2, slowPeriod: 3, positionPercent: 20, transactionCostBps: 10, slippageBps: 5 });
    expect(result.metrics.tradeCount).toBe(0);
    expect(result.metrics.endingCapital).toBe(10_000);
    expect(result.equityCurve).toHaveLength(4);
  });

  it("rejects duplicate dates and invalid period ordering", () => {
    expect(() => runSmaBacktest([...bars([10, 11, 12, 13, 14]), bars([15])[0]!], { startingCapital: 10_000, fastPeriod: 2, slowPeriod: 3, positionPercent: 20, transactionCostBps: 0, slippageBps: 0 })).toThrow("Duplicate candle date");
    expect(() => runSmaBacktest(bars([10, 11, 12, 13]), { startingCapital: 10_000, fastPeriod: 3, slowPeriod: 2, positionPercent: 20, transactionCostBps: 0, slippageBps: 0 })).toThrow("Fast period");
  });

  it("fills on the next open and applies costs", () => {
    const result = runSmaBacktest(bars([10, 9, 8, 7, 8, 9, 10, 11, 10, 9, 8]), { startingCapital: 10_000, fastPeriod: 2, slowPeriod: 3, positionPercent: 50, transactionCostBps: 10, slippageBps: 5 });
    expect(result.metrics.tradeCount).toBeGreaterThan(0);
    expect(result.metrics.feesPaid).toBeGreaterThan(0);
    expect(result.trades[0]?.entryDate).toBe("2026-01-07");
    expect(result.assumptions[0]).toContain("next session open");
  });
});
