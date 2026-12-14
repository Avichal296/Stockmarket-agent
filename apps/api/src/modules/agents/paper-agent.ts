import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { getNseHistory } from "../../services/research-data.js";
import type { Candle } from "../../services/research-data.js";
import { listQuotes } from "../../services/quotes.js";
import { appendAuditEvent } from "../../services/local-audit.js";
import { getActiveStrategy } from "../strategies/store.js";
import { persistLocalRecord } from "../../services/persistence.js";
import { getPaperPortfolioSummary, placePaperOrder } from "../trading/paper-broker.js";

type Decision = { symbol: string; signal: "BUY" | "SELL" | "HOLD"; reason: string; asOf: string | null; orderId?: string };
type CycleSummary = { completedAt: string; dataAsOf: string | null; symbolsScanned: number; decisionsMade: number; skippedUnchanged: number; buys: number; sells: number; holds: number; summary: string };
let running = false;
let busy = false;
let timer: NodeJS.Timeout | null = null;
let lastRunAt: string | null = null;
let decisions: Decision[] = [];
let lastCycle: CycleSummary | null = null;
const tradedDates = new Map<string, string>();
let onAgentUpdate: (() => void) | null = null;
const stateFile = resolve(process.cwd(), "../../.local/paper-agent.json");
function saveAgentState() {
  mkdirSync(resolve(stateFile, ".."), { recursive: true, mode: 0o700 });
  writeFileSync(stateFile, JSON.stringify({ running, lastRunAt, decisions, lastCycle, tradedDates: [...tradedDates] }), { mode: 0o600 });
  void persistLocalRecord("paper-agent", "paper-agent", { running, lastRunAt, decisions, lastCycle, tradedDates: [...tradedDates] });
}
try {
  const saved = JSON.parse(readFileSync(stateFile, "utf8")) as { running?: boolean; lastRunAt?: string | null; decisions?: Decision[]; lastCycle?: CycleSummary | null; tradedDates?: Array<[string, string]> };
  running = saved.running === true;
  lastRunAt = saved.lastRunAt ?? null;
  decisions = saved.decisions ?? [];
  lastCycle = saved.lastCycle ?? null;
  for (const [symbol, date] of saved.tradedDates ?? []) tradedDates.set(symbol, date);
} catch { /* First run starts with a stopped agent and an empty decision log. */ }

export function agentStatus() {
  const latestBySymbol = new Map<string, Decision>();
  for (const decision of decisions) {
    if (/already checked/i.test(decision.reason)) continue;
    if (!latestBySymbol.has(decision.symbol)) latestBySymbol.set(decision.symbol, decision);
  }
  return { mode: "paper-only", running, busy, intervalMinutes: 60, lastRunAt, strategy: getActiveStrategy()?.name ?? "Default SMA 10/20", lastCycle, decisions: [...latestBySymbol.values()].slice(0, 25), liveOrdersEnabled: false };
}
export function setAgentUpdateHandler(handler: () => void) { onAgentUpdate = handler; }
export async function runAgentCycle() {
  if (busy) return agentStatus();
  busy = true;
  try {
    const account = getPaperPortfolioSummary();
    if (!account.initialized) {
      const blockedDecision: Decision = { symbol: "—", signal: "HOLD", reason: "Create a local paper portfolio before running the agent.", asOf: null };
      decisions = [blockedDecision, ...decisions].slice(0, 25);
      lastRunAt = new Date().toISOString();
      lastCycle = { completedAt: lastRunAt, dataAsOf: null, symbolsScanned: 0, decisionsMade: 0, skippedUnchanged: 0, buys: 0, sells: 0, holds: 1, summary: blockedDecision.reason };
      saveAgentState();
      appendAuditEvent({ type: "PAPER_AGENT_DECISION", symbol: null, summary: blockedDecision.reason, details: blockedDecision });
      return { ...agentStatus(), busy: false };
    }
    const positions = new Map((account.positions ?? []).map((p) => [p.symbol, p.quantity]));
    const activeStrategy = getActiveStrategy();
    const quotes = listQuotes().filter((q) => (q.source === "NSE_EOD" || q.source === "UPSTOX") && (!activeStrategy || q.symbol === activeStrategy.symbol));
    const next: Decision[] = [];
    let skippedUnchanged = 0;
    let dataAsOf: string | null = null;
    for (const quote of quotes) {
      const fastPeriod = activeStrategy?.fastPeriod ?? 10;
      const slowPeriod = activeStrategy?.slowPeriod ?? 20;
      let candles: Candle[];
      try { candles = await getNseHistory(quote.symbol, slowPeriod + 2); }
      catch { next.push({ symbol: quote.symbol, signal: "HOLD", reason: "History provider failed for this symbol; no order considered.", asOf: null }); continue; }
      const latest = candles.at(-1);
      if (latest && (!dataAsOf || latest.date > dataAsOf)) dataAsOf = latest.date;
      if (candles.length < slowPeriod + 1 || !latest) { next.push({ symbol: quote.symbol, signal: "HOLD", reason: `Not enough dated NSE history for SMA ${fastPeriod}/${slowPeriod}`, asOf: latest?.date ?? null }); continue; }
      const ageDays = (Date.now() - new Date(`${latest.date}T23:59:59+05:30`).getTime()) / 86_400_000;
      if (ageDays > 5) { next.push({ symbol: quote.symbol, signal: "HOLD", reason: "Market data is stale; no order considered", asOf: latest.date }); continue; }
      const closes = candles.map((c) => c.close);
      const average = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
      const fastAverage = average(closes.slice(-fastPeriod));
      const slowAverage = average(closes.slice(-slowPeriod));
      const priorFastAverage = average(closes.slice(-fastPeriod - 1, -1));
      const priorSlowAverage = average(closes.slice(-slowPeriod - 1, -1));
      const holding = positions.get(quote.symbol) ?? 0;
      let signal: Decision["signal"] = "HOLD";
      const holdingAveragePrice = account.positions?.find((position) => position.symbol === quote.symbol)?.averagePrice ?? latest.close;
      const stopLossHit = Boolean(activeStrategy && holding > 0 && latest.close <= holdingAveragePrice * (1 - activeStrategy.stopLossPercent / 100));
      let reason = `SMA ${fastPeriod}/${slowPeriod}: fast ${fastAverage >= slowAverage ? "above" : "below"} slow average; no crossover.`;
      const crossedUp = priorFastAverage <= priorSlowAverage && fastAverage > slowAverage;
      const crossedDown = priorFastAverage >= priorSlowAverage && fastAverage < slowAverage;
      if (tradedDates.get(quote.symbol) === latest.date) { skippedUnchanged += 1; continue; }
      else if (crossedUp && holding === 0) {
        signal = "BUY";
        const budget = Math.min(100_000, Math.floor((account.startingCapital ?? 0) * Math.min(5, activeStrategy?.allocationPercent ?? 5) / 100), account.availableCapital ?? 0);
        const quantity = Math.floor(budget / latest.close);
        if (quantity > 0) { const order = placePaperOrder({ symbol: quote.symbol, side: "BUY", quantity }, `agent:${quote.symbol}:${latest.date}:BUY`); reason = `Bullish SMA ${fastPeriod}/${slowPeriod} crossover; risk-capped paper order ${order.status.toLowerCase()} (${quantity} share${quantity === 1 ? "" : "s"}).`; next.push({ symbol: quote.symbol, signal, reason, asOf: latest.date, orderId: order.id }); tradedDates.set(quote.symbol, latest.date); positions.set(quote.symbol, holding + (order.status === "FILLED" ? quantity : 0)); continue; }
        signal = "HOLD"; reason = "Bullish crossover, but the 5% risk budget cannot buy one share.";
      } else if ((crossedDown || stopLossHit) && holding > 0) {
        signal = "SELL";
        const order = placePaperOrder({ symbol: quote.symbol, side: "SELL", quantity: holding }, `agent:${quote.symbol}:${latest.date}:SELL`);
        reason = stopLossHit ? `Configured ${activeStrategy?.stopLossPercent}% stop loss triggered; paper exit ${order.status.toLowerCase()}.` : `Bearish SMA ${fastPeriod}/${slowPeriod} crossover; paper exit ${order.status.toLowerCase()}.`;
        next.push({ symbol: quote.symbol, signal, reason, asOf: latest.date, orderId: order.id }); tradedDates.set(quote.symbol, latest.date); positions.delete(quote.symbol); continue;
      }
      next.push({ symbol: quote.symbol, signal, reason, asOf: latest.date });
      tradedDates.set(quote.symbol, latest.date);
    }
    lastRunAt = new Date().toISOString();
    decisions = [...next, ...decisions].slice(0, 100);
    const unchangedDecisions = [...new Map(decisions.filter((item) => item.asOf === dataAsOf && item.symbol !== "—").map((item) => [item.symbol, item])).values()];
    const cycleSignals = next.length ? next : unchangedDecisions;
    const buys = cycleSignals.filter((item) => item.signal === "BUY").length;
    const sells = cycleSignals.filter((item) => item.signal === "SELL").length;
    const holds = cycleSignals.filter((item) => item.signal === "HOLD").length;
    const summary = quotes.length === 0
      ? "No eligible dated market quotes were available; no symbols were evaluated."
      : next.length === 0
        ? `${skippedUnchanged} symbol(s) were unchanged against the ${dataAsOf ?? "latest"} EOD candle. Showing their saved decisions; waiting for fresh market data.`
        : `Evaluated ${next.length} symbol(s) against ${dataAsOf ?? "dated"} candles: ${buys} paper buy signal(s), ${sells} paper sell signal(s), and ${holds} HOLD(s).`;
    lastCycle = { completedAt: lastRunAt, dataAsOf, symbolsScanned: quotes.length, decisionsMade: next.length, skippedUnchanged, buys, sells, holds, summary };
    saveAgentState();
    for (const item of next) appendAuditEvent({ type: "PAPER_AGENT_DECISION", symbol: item.symbol === "—" ? null : item.symbol, summary: `${item.signal}: ${item.reason}`, details: item });
    appendAuditEvent({ type: "PAPER_AGENT_CYCLE", symbol: null, summary, details: lastCycle });
    return { ...agentStatus(), busy: false };
  } finally { busy = false; onAgentUpdate?.(); }
}
export async function startPaperAgent() {
  if (!running) {
    running = true;
    saveAgentState();
    timer = setInterval(() => { void runAgentCycle(); }, 60 * 60_000);
    timer.unref();
    return runAgentCycle();
  }
  return agentStatus();
}
export function stopPaperAgent() { running = false; if (timer) clearInterval(timer); timer = null; saveAgentState(); return agentStatus(); }

if (running) {
  running = false;
  void startPaperAgent();
}
