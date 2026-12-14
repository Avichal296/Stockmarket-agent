import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const testAccountPath = resolve(tmpdir(), `northstar-test-account-${randomUUID()}.json`);
const testAuditPath = resolve(tmpdir(), `northstar-test-audit-${randomUUID()}.json`);
vi.stubEnv("PAPER_ACCOUNT_PATH", testAccountPath);
vi.stubEnv("AUDIT_LOG_PATH", testAuditPath);
const { fixtureQuotes, setCurrentQuotes } = await import("../../services/quotes.js");
const { getPaperPortfolioSummary, getPaperRiskStatus, initializePaperPortfolio, listPaperOrders, placePaperOrder, setPaperKillSwitch } = await import("./paper-broker.js");

describe("paper broker account and risk gates", () => {
  beforeAll(() => { initializePaperPortfolio(100_000); });
  afterAll(() => { rmSync(testAccountPath, { force: true }); rmSync(testAuditPath, { force: true }); });
  it("fills valid orders and updates paper cash and positions", () => {
    const order = placePaperOrder({ symbol: "TCS", side: "BUY", quantity: 1 });
    expect(order.status).toBe("FILLED");
    expect(listPaperOrders()[0]?.id).toBe(order.id);
    expect(getPaperPortfolioSummary().holdings).toBe(1);
  });
  it("returns the original result for a repeated idempotency key", () => {
    const first = placePaperOrder({ symbol: "INFY", side: "BUY", quantity: 1 }, "test:retry-key");
    const retry = placePaperOrder({ symbol: "INFY", side: "BUY", quantity: 5 }, "test:retry-key");
    expect(retry.id).toBe(first.id);
    expect(getPaperPortfolioSummary().positions?.find((position) => position.symbol === "INFY")?.quantity).toBe(1);
  });
  it("rejects unknown symbols", () => {
    expect(placePaperOrder({ symbol: "NOPE", side: "BUY", quantity: 1 }).status).toBe("REJECTED");
  });
  it("rejects orders above the configured value limit", () => {
    expect(placePaperOrder({ symbol: "RELIANCE", side: "BUY", quantity: 100 }).status).toBe("REJECTED");
  });
  it("rejects sales beyond the paper position", () => {
    expect(placePaperOrder({ symbol: "TCS", side: "SELL", quantity: 2 }).status).toBe("REJECTED");
  });
  it("blocks paper buys while the emergency stop is enabled and leaves exits available", () => {
    setPaperKillSwitch(true);
    expect(getPaperRiskStatus().killSwitchEnabled).toBe(true);
    expect(placePaperOrder({ symbol: "INFY", side: "BUY", quantity: 1 }).status).toBe("REJECTED");
    expect(placePaperOrder({ symbol: "TCS", side: "SELL", quantity: 1 }).status).toBe("FILLED");
    setPaperKillSwitch(false);
  });
  it("blocks new buys after the 2% daily loss threshold is reached", () => {
    const quotes = fixtureQuotes().map((quote) => quote.symbol === "RELIANCE" ? { ...quote, price: 700, changePercent: -50 } : quote);
    setCurrentQuotes(quotes);
    placePaperOrder({ symbol: "RELIANCE", side: "BUY", quantity: 3 });
    expect(getPaperRiskStatus().dailyLossLimitReached).toBe(true);
    expect(placePaperOrder({ symbol: "ICICIBANK", side: "BUY", quantity: 1 }).status).toBe("REJECTED");
  });
});
