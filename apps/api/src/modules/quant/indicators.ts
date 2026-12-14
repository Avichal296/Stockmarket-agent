export interface IndicatorCandle { date: string; high: number; low: number; close: number; volume: number }
export interface TechnicalSnapshot {
  asOf: string | null; candleCount: number; sma20: number | null; ema12: number | null; ema26: number | null;
  rsi14: number | null; macd: number | null; macdSignal: number | null; bollingerUpper20: number | null;
  bollingerLower20: number | null; atr14: number | null; averageVolume20: number | null;
  dailyReturnPercent: number | null; annualizedVolatility20Percent: number | null;
}

function average(values: number[]) { return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null; }
function emaSeries(values: number[], period: number): Array<number | null> {
  const output: Array<number | null> = Array(values.length).fill(null);
  if (values.length < period) return output;
  const alpha = 2 / (period + 1);
  let previous = average(values.slice(0, period))!;
  output[period - 1] = previous;
  for (let index = period; index < values.length; index++) { previous = values[index]! * alpha + previous * (1 - alpha); output[index] = previous; }
  return output;
}

export function calculateTechnicals(input: IndicatorCandle[]): TechnicalSnapshot {
  const candles = [...input].sort((a, b) => a.date.localeCompare(b.date));
  if (!candles.length) return { asOf: null, candleCount: 0, sma20: null, ema12: null, ema26: null, rsi14: null, macd: null, macdSignal: null, bollingerUpper20: null, bollingerLower20: null, atr14: null, averageVolume20: null, dailyReturnPercent: null, annualizedVolatility20Percent: null };
  const close = candles.map((candle) => candle.close);
  const ema12 = emaSeries(close, 12), ema26 = emaSeries(close, 26);
  const macdSeries: number[] = [];
  for (let index = 0; index < candles.length; index++) if (ema12[index] !== null && ema26[index] !== null) macdSeries.push(ema12[index]! - ema26[index]!);
  const macdSignalSeries = emaSeries(macdSeries, 9);
  const returns = close.slice(1).map((price, index) => price / close[index]! - 1).filter(Number.isFinite);
  const recentReturns = returns.slice(-20);
  const meanReturn = average(recentReturns) ?? 0;
  const variance = average(recentReturns.map((value) => (value - meanReturn) ** 2)) ?? 0;
  const last20 = close.slice(-20);
  const standardDeviation = last20.length === 20 ? Math.sqrt(average(last20.map((value) => (value - average(last20)!) ** 2))!) : null;
  const trueRanges = candles.slice(1).map((candle, index) => Math.max(candle.high - candle.low, Math.abs(candle.high - candles[index]!.close), Math.abs(candle.low - candles[index]!.close)));
  const last14Ranges = trueRanges.slice(-14);
  const changes = close.slice(-15).slice(1).map((value, index) => value - close.slice(-15)[index]!);
  const gains = changes.map((value) => Math.max(value, 0));
  const losses = changes.map((value) => Math.max(-value, 0));
  const avgGain = average(gains), avgLoss = average(losses);
  const rsi14 = changes.length === 14 ? (avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain! / avgLoss!)) : null;
  return {
    asOf: candles.at(-1)!.date, candleCount: candles.length,
    sma20: candles.length >= 20 ? average(close.slice(-20)) : null,
    ema12: ema12.at(-1) ?? null, ema26: ema26.at(-1) ?? null,
    rsi14,
    macd: macdSeries.at(-1) ?? null, macdSignal: macdSignalSeries.at(-1) ?? null,
    bollingerUpper20: standardDeviation !== null ? average(last20)! + 2 * standardDeviation : null,
    bollingerLower20: standardDeviation !== null ? average(last20)! - 2 * standardDeviation : null,
    atr14: last14Ranges.length === 14 ? average(last14Ranges) : null,
    averageVolume20: candles.length >= 20 ? average(candles.slice(-20).map((candle) => candle.volume)) : null,
    dailyReturnPercent: close.length >= 2 ? ((close.at(-1)! / close.at(-2)! - 1) * 100) : null,
    annualizedVolatility20Percent: recentReturns.length >= 2 ? Math.sqrt(variance * 252) * 100 : null
  };
}
