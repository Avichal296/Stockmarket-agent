export interface BacktestCandle { date: string; open: number; high: number; low: number; close: number; volume: number }
export interface BacktestConfig { startingCapital: number; fastPeriod: number; slowPeriod: number; positionPercent: number; transactionCostBps: number; slippageBps: number }
export interface BacktestTrade { entryDate: string; exitDate: string; entryPrice: number; exitPrice: number; quantity: number; pnl: number; returnPercent: number }
export interface BacktestResult {
  metrics: { totalReturnPercent: number; cagrPercent: number | null; benchmarkReturnPercent: number; maxDrawdownPercent: number; sharpeRatio: number | null; winRatePercent: number; profitFactor: number | null; tradeCount: number; endingCapital: number; feesPaid: number };
  trades: BacktestTrade[];
  equityCurve: Array<{ date: string; value: number }>;
  assumptions: string[];
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const sma = (values: number[], endIndex: number, period: number) => mean(values.slice(endIndex - period + 1, endIndex + 1));

export function runSmaBacktest(candles: BacktestCandle[], config: BacktestConfig): BacktestResult {
  if (!Number.isFinite(config.startingCapital) || config.startingCapital <= 0) throw new Error("Starting capital must be positive.");
  if (!Number.isInteger(config.fastPeriod) || !Number.isInteger(config.slowPeriod) || config.fastPeriod < 2 || config.fastPeriod >= config.slowPeriod) throw new Error("Fast period must be an integer greater than 1 and smaller than the slow period.");
  if (candles.length < config.slowPeriod + 2) throw new Error(`At least ${config.slowPeriod + 2} dated candles are required.`);
  const ordered = [...candles].sort((a, b) => a.date.localeCompare(b.date));
  const seen = new Set<string>();
  for (const candle of ordered) {
    if (seen.has(candle.date)) throw new Error(`Duplicate candle date: ${candle.date}`);
    seen.add(candle.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(candle.date) || ![candle.open, candle.high, candle.low, candle.close].every((price) => Number.isFinite(price) && price > 0) || candle.high < candle.low) throw new Error(`Invalid OHLC candle at ${candle.date}.`);
  }
  const close = ordered.map((candle) => candle.close);
  const costRate = Math.max(0, config.transactionCostBps) / 10_000;
  const slipRate = Math.max(0, config.slippageBps) / 10_000;
  let cash = config.startingCapital;
  let position: { quantity: number; entryDate: string; entryPrice: number; entryCost: number } | null = null;
  let feesPaid = 0;
  const trades: BacktestTrade[] = [];
  const equityCurve: Array<{ date: string; value: number }> = [];

  // Signals use the close on day t; fills are at day t+1 open to avoid look-ahead bias.
  for (let i = config.slowPeriod; i < ordered.length - 1; i++) {
    const prevFast = sma(close, i - 1, config.fastPeriod);
    const prevSlow = sma(close, i - 1, config.slowPeriod);
    const currentFast = sma(close, i, config.fastPeriod);
    const currentSlow = sma(close, i, config.slowPeriod);
    const next = ordered[i + 1]!;
    if (!position && prevFast <= prevSlow && currentFast > currentSlow) {
      const fill = next.open * (1 + slipRate);
      const budget = cash * Math.min(100, Math.max(0, config.positionPercent)) / 100;
      const quantity = Math.floor(budget / (fill * (1 + costRate)));
      if (quantity > 0) {
        const notional = quantity * fill;
        const fee = notional * costRate;
        position = { quantity, entryDate: next.date, entryPrice: fill, entryCost: notional + fee };
        cash -= notional + fee;
        feesPaid += fee;
      }
    } else if (position && prevFast >= prevSlow && currentFast < currentSlow) {
      const fill = next.open * (1 - slipRate);
      const notional = position.quantity * fill;
      const fee = notional * costRate;
      cash += notional - fee;
      feesPaid += fee;
      trades.push({ entryDate: position.entryDate, exitDate: next.date, entryPrice: position.entryPrice, exitPrice: fill, quantity: position.quantity, pnl: notional - fee - position.entryCost, returnPercent: ((notional - fee - position.entryCost) / position.entryCost) * 100 });
      position = null;
    }
    const markedClose = ordered[i + 1]!.close;
    equityCurve.push({ date: next.date, value: cash + (position ? position.quantity * markedClose : 0) });
  }
  const last = ordered.at(-1)!;
  const endingCapital = cash + (position ? position.quantity * last.close : 0);
  if (equityCurve.at(-1)?.date !== last.date) equityCurve.push({ date: last.date, value: endingCapital });
  const returns = equityCurve.slice(1).map((point, index) => point.value / equityCurve[index]!.value - 1).filter(Number.isFinite);
  const meanReturn = returns.length ? mean(returns) : 0;
  const variance = returns.length ? mean(returns.map((value) => (value - meanReturn) ** 2)) : 0;
  const drawdown = equityCurve.reduce((state, point) => { state.peak = Math.max(state.peak, point.value); state.max = Math.max(state.max, (state.peak - point.value) / state.peak); return state; }, { peak: 0, max: 0 }).max;
  const grossProfit = trades.reduce((sum, trade) => sum + Math.max(0, trade.pnl), 0);
  const grossLoss = -trades.reduce((sum, trade) => sum + Math.min(0, trade.pnl), 0);
  const days = Math.max(1, (new Date(last.date).valueOf() - new Date(ordered[0]!.date).valueOf()) / 86_400_000);
  return {
    metrics: {
      totalReturnPercent: ((endingCapital - config.startingCapital) / config.startingCapital) * 100,
      cagrPercent: days >= 30 && endingCapital > 0 ? ((endingCapital / config.startingCapital) ** (365.25 / days) - 1) * 100 : null,
      benchmarkReturnPercent: ((last.close / ordered[0]!.close) - 1) * 100,
      maxDrawdownPercent: drawdown * 100,
      sharpeRatio: variance > 0 ? (meanReturn / Math.sqrt(variance)) * Math.sqrt(252) : null,
      winRatePercent: trades.length ? (trades.filter((trade) => trade.pnl > 0).length / trades.length) * 100 : 0,
      profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? null : 0,
      tradeCount: trades.length,
      endingCapital,
      feesPaid
    },
    trades,
    equityCurve,
    assumptions: ["Signals use daily closes; orders fill at the next session open.", "Transaction costs and slippage are applied on both entry and exit.", "Open positions are marked to the final close and remain open.", "This is a single-symbol long-only SMA crossover simulation; historical results do not predict future returns."]
  };
}
