import { describe, expect, it } from "vitest";
import { calculateTechnicals } from "./indicators.js";

describe("calculateTechnicals", () => {
  it("computes dated indicators and leaves unavailable lookbacks null", () => {
    const candles = Array.from({ length: 35 }, (_, index) => {
      const close = 100 + index;
      return { date: new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10), high: close + 2, low: close - 1, close, volume: 1_000 + index };
    });
    const result = calculateTechnicals(candles);
    expect(result.asOf).toBe("2026-02-04");
    expect(result.sma20).toBe(124.5);
    expect(result.rsi14).toBe(100);
    expect(result.ema26).not.toBeNull();
    expect(result.macdSignal).not.toBeNull();
    expect(result.atr14).toBe(3);
    expect(calculateTechnicals(candles.slice(0, 10)).sma20).toBeNull();
  });

  it("reports unavailable metrics for empty data", () => {
    expect(calculateTechnicals([]).rsi14).toBeNull();
    expect(calculateTechnicals([]).candleCount).toBe(0);
  });
});
