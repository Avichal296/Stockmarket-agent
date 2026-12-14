import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import type { PaperOrder, OrderSide } from "@investment-os/shared-types";
import { listQuotes } from "../../services/quotes.js";
import { appendAuditEvent } from "../../services/local-audit.js";
import { persistLocalRecord } from "../../services/persistence.js";

export interface OrderInput { symbol: string; side: OrderSide; quantity: number }
interface Holding { quantity: number; averagePricePaise: number }
const MAX_ORDER_VALUE_PAISE = 10_000_000;
const MAX_OPEN_POSITIONS = 10;
const MAX_PORTFOLIO_DRAWDOWN_BPS = 500;
const MAX_DAILY_LOSS_BPS = 200;
const orders: PaperOrder[] = [];
const idempotentOrders = new Map<string, PaperOrder>();
const holdings = new Map<string, Holding>();
let startingCapitalPaise: number | null = null;
let cashPaise = 0;
let realizedPnlPaise = 0;
let killSwitchEnabled = false;
let dailyRiskDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
let realizedPnlAtDayStartPaise = 0;
const accountFile = process.env.PAPER_ACCOUNT_PATH ? resolve(process.env.PAPER_ACCOUNT_PATH) : resolve(process.cwd(), "../../.local/paper-account.json");
function saveAccount() {
  mkdirSync(resolve(accountFile, ".."), { recursive: true, mode: 0o700 });
  const temp = `${accountFile}.tmp`;
  const snapshot = { startingCapitalPaise, cashPaise, realizedPnlPaise, killSwitchEnabled, dailyRiskDate, realizedPnlAtDayStartPaise, holdings: [...holdings.entries()], orders: orders.slice(0, 50), idempotentOrders: [...idempotentOrders.entries()] };
  writeFileSync(temp, JSON.stringify(snapshot), { mode: 0o600 });
  renameSync(temp, accountFile);
  void persistLocalRecord("paper-account", "paper-account", snapshot);
}
try {
  const stored = JSON.parse(readFileSync(accountFile, "utf8")) as { startingCapitalPaise?: number | null; cashPaise?: number; realizedPnlPaise?: number; killSwitchEnabled?: boolean; dailyRiskDate?: string; realizedPnlAtDayStartPaise?: number; holdings?: Array<[string, Holding]>; orders?: PaperOrder[]; idempotentOrders?: Array<[string, PaperOrder]> };
  if (typeof stored.startingCapitalPaise === "number" && typeof stored.cashPaise === "number") {
    startingCapitalPaise = stored.startingCapitalPaise;
    cashPaise = stored.cashPaise;
    realizedPnlPaise = stored.realizedPnlPaise ?? 0;
    killSwitchEnabled = stored.killSwitchEnabled ?? false;
    dailyRiskDate = stored.dailyRiskDate ?? dailyRiskDate;
    realizedPnlAtDayStartPaise = stored.realizedPnlAtDayStartPaise ?? realizedPnlPaise;
    for (const [symbol, holding] of stored.holdings ?? []) holdings.set(symbol, holding);
    orders.push(...(stored.orders ?? []).slice(0, 50));
    for (const [key, order] of stored.idempotentOrders ?? []) idempotentOrders.set(key, order);
  }
} catch { /* First run starts with an empty paper account. */ }

function rollDailyRiskBaseline() {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  if (dailyRiskDate !== today) { dailyRiskDate = today; realizedPnlAtDayStartPaise = realizedPnlPaise; saveAccount(); }
}
function getDailyPnlPaise() {
  rollDailyRiskBaseline();
  const closedTradePnl = realizedPnlPaise - realizedPnlAtDayStartPaise;
  const openPositionPnl = [...holdings.entries()].reduce((sum, [symbol, holding]) => {
    const quote = listQuotes(symbol)[0];
    if (!quote) return sum;
    const previousClose = quote.price / (1 + quote.changePercent / 100);
    return sum + Math.round((quote.price - previousClose) * 100) * holding.quantity;
  }, 0);
  return closedTradePnl + openPositionPnl;
}
function dailyLossLimitReached() { return startingCapitalPaise !== null && getDailyPnlPaise() <= -(startingCapitalPaise * MAX_DAILY_LOSS_BPS / 10_000); }

export function initializePaperPortfolio(startingCapitalRupees: number) {
  if (startingCapitalPaise !== null) return { initialized: false, error: "Paper account is already initialized for this server session." };
  startingCapitalPaise = startingCapitalRupees * 100;
  cashPaise = startingCapitalPaise;
  saveAccount();
  return { initialized: true };
}

export function getPaperPortfolioSummary() {
  if (startingCapitalPaise === null) return { mode: "paper", currency: "INR", initialized: false, availableCapital: null, portfolioValue: null, dailyPnl: null, totalPnl: null, holdings: null };
  const positions = [...holdings.entries()].map(([symbol, holding]) => {
    const quote = listQuotes(symbol)[0];
    const marketValuePaise = quote ? Math.round(quote.price * 100) * holding.quantity : 0;
    return { symbol, quantity: holding.quantity, averagePrice: holding.averagePricePaise / 100, marketValue: marketValuePaise / 100, unrealizedPnl: (marketValuePaise - holding.averagePricePaise * holding.quantity) / 100 };
  });
  const investedValuePaise = positions.reduce((total, position) => total + Math.round(position.marketValue * 100), 0);
  const totalValuePaise = cashPaise + investedValuePaise;
  const unrealizedPnlPaise = positions.reduce((sum, position) => sum + Math.round(position.unrealizedPnl * 100), 0);
  return { mode: "paper", currency: "INR", initialized: true, startingCapital: startingCapitalPaise / 100, availableCapital: cashPaise / 100, portfolioValue: totalValuePaise / 100, dailyPnl: getDailyPnlPaise() / 100, realizedPnl: realizedPnlPaise / 100, unrealizedPnl: unrealizedPnlPaise / 100, totalPnl: (totalValuePaise - startingCapitalPaise) / 100, holdings: positions.length, positions };
}

export function getPaperRiskStatus() { return { mode: "paper", killSwitchEnabled, maxOrderValue: MAX_ORDER_VALUE_PAISE / 100, maxOpenPositions: MAX_OPEN_POSITIONS, maxPortfolioDrawdownPercent: MAX_PORTFOLIO_DRAWDOWN_BPS / 100, maxDailyLossPercent: MAX_DAILY_LOSS_BPS / 100, dailyLossLimitReached: dailyLossLimitReached(), liveOrdersEnabled: false }; }
export function setPaperKillSwitch(enabled: boolean) { killSwitchEnabled = enabled; saveAccount(); return getPaperRiskStatus(); }

export function placePaperOrder(input: OrderInput, idempotencyKey?: string): PaperOrder {
  if (idempotencyKey && idempotentOrders.has(idempotencyKey)) return idempotentOrders.get(idempotencyKey)!;
  const quote = listQuotes(input.symbol)[0];
  const pricePaise = quote ? Math.round(quote.price * 100) : 0;
  const orderValuePaise = pricePaise * input.quantity;
  const holding = holdings.get(input.symbol);
  let reason = "Paper order filled at current labeled market quote";
  if (startingCapitalPaise === null) reason = "Initialize your paper account before placing an order";
  else if (!quote) reason = "Unknown symbol";
  else if (orderValuePaise > MAX_ORDER_VALUE_PAISE) reason = "Order exceeds ₹1,00,000 paper risk limit";
  else if (input.side === "BUY" && killSwitchEnabled) reason = "Paper kill switch is active; new buys are disabled";
  else if (input.side === "BUY" && !holding && holdings.size >= MAX_OPEN_POSITIONS) reason = `Maximum ${MAX_OPEN_POSITIONS} open paper positions reached`;
  else if (input.side === "BUY" && dailyLossLimitReached()) reason = "Paper daily loss limit reached; new buys are disabled";
  else if (input.side === "BUY" && startingCapitalPaise - (cashPaise + [...holdings.entries()].reduce((sum, [symbol, item]) => sum + (listQuotes(symbol)[0] ? Math.round(listQuotes(symbol)[0]!.price * 100) * item.quantity : 0), 0)) >= startingCapitalPaise * MAX_PORTFOLIO_DRAWDOWN_BPS / 10_000) reason = "Paper portfolio loss limit reached; new buys are disabled";
  else if (input.side === "BUY" && orderValuePaise > cashPaise) reason = "Insufficient paper buying power";
  else if (input.side === "SELL" && (!holding || holding.quantity < input.quantity)) reason = "Paper position does not have enough shares to sell";
  const accepted = reason === "Paper order filled at current labeled market quote";
  if (accepted) {
    if (input.side === "BUY") {
      const oldQuantity = holding?.quantity ?? 0;
      const nextQuantity = oldQuantity + input.quantity;
      const nextCost = (holding?.averagePricePaise ?? 0) * oldQuantity + pricePaise * input.quantity;
      holdings.set(input.symbol, { quantity: nextQuantity, averagePricePaise: Math.round(nextCost / nextQuantity) });
      cashPaise -= orderValuePaise;
    } else if (holding) {
      realizedPnlPaise += (pricePaise - holding.averagePricePaise) * input.quantity;
      const remaining = holding.quantity - input.quantity;
      if (remaining === 0) holdings.delete(input.symbol);
      else holdings.set(input.symbol, { ...holding, quantity: remaining });
      cashPaise += orderValuePaise;
    }
  }
  const order: PaperOrder = {
    id: randomUUID(), symbol: input.symbol, side: input.side, quantity: input.quantity,
    status: accepted ? "FILLED" : "REJECTED", reason,
    createdAt: new Date().toISOString()
  };
  orders.unshift(order);
  if (idempotencyKey) {
    idempotentOrders.set(idempotencyKey, order);
    if (idempotentOrders.size > 1_000) idempotentOrders.delete(idempotentOrders.keys().next().value!);
  }
  saveAccount();
  appendAuditEvent({ type: "PAPER_ORDER", symbol: order.symbol, summary: `${order.status}: ${order.side} ${order.quantity} ${order.symbol}`, details: order });
  return order;
}
export function listPaperOrders(): PaperOrder[] { return [...orders]; }
