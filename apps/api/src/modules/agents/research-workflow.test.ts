import { describe, expect, it } from "vitest";
import type { StockResearchData } from "../../services/research-data.js";
import { runResearchWorkflow } from "./research-workflow.js";

function data(source: StockResearchData["quote"]["source"] = "NSE_EOD"): StockResearchData {
  return {
    symbol: "RELIANCE", company: "Reliance Industries",
    quote: { symbol: "RELIANCE", name: "Reliance Industries", exchange: "NSE", currency: "INR", price: 100, changePercent: 1, source, asOf: "2026-12-14" },
    marketSource: source, candles: Array.from({ length: 30 }, (_, index) => ({ date: `2026-11-${String(index + 1).padStart(2, "0")}`, open: 90 + index, high: 92 + index, low: 89 + index, close: 90 + index, volume: 1000, previousClose: 89 + index })),
    technicals: { asOf: "2026-12-14", candleCount: 30, sma20: 95, ema12: 98, ema26: 95, rsi14: 55, macd: 3, macdSignal: 2, bollingerUpper20: 105, bollingerLower20: 85, atr14: 2, averageVolume20: 1000, dailyReturnPercent: 1, annualizedVolatility20Percent: 20 },
    fundamentals: { period: "2026-Q2", revenue: 1000, profit: 100, unit: "INR crore", source: "NSE filing", sourceUrl: "https://example.com/filing", lastUpdated: "2026-12-01", ratios: {}, quarterlyResults: [] },
    news: [{ title: "Company results announced", source: "Publisher", publishedAt: "2026-12-12", url: "https://example.com/news" }], fetchedAt: "2026-12-14T12:00:00.000Z", coverage: { history: true, fundamentals: true, news: true }
  };
}
const fundedPortfolio = { initialized: true, availableCapital: 50_000, portfolioValue: 100_000, totalPnl: 0, positions: [] };

describe("multi-specialist local research workflow", () => {
  it("returns NO_TRADE when the displayed price is a demo fixture", () => {
    const result = runResearchWorkflow(data("DEMO_FIXTURE"), fundedPortfolio);
    expect(result.decision).toBe("NO_TRADE");
    expect(result.stages).toHaveLength(8);
  });
  it("requires fundamentals and linked news before a directional proposal", () => {
    const input = data(); input.fundamentals = null; input.news = [];
    expect(runResearchWorkflow(input, fundedPortfolio).decision).toBe("NO_TRADE");
  });
  it("passes eligible evidence through the paper risk gate only", () => {
    const result = runResearchWorkflow(data(), fundedPortfolio);
    expect(result.decision).toBe("BUY");
    expect(result.risk.approved).toBe(true);
    expect(result.risk.suggestedOrderValue).toBeLessThanOrEqual(5_000);
  });
  it("blocks the proposal when no initialized paper account exists", () => {
    const result = runResearchWorkflow(data(), { ...fundedPortfolio, initialized: false, availableCapital: null, portfolioValue: null });
    expect(result.decision).toBe("NO_TRADE");
    expect(result.risk.approved).toBe(false);
  });
});
