import type { StockResearchData } from "../../services/research-data.js";

export type ResearchStage = {
  name: string;
  status: "complete" | "limited" | "blocked";
  summary: string;
  evidence: string[];
};

export interface ResearchPortfolio {
  initialized: boolean;
  availableCapital: number | null;
  portfolioValue: number | null;
  totalPnl: number | null;
  positions: Array<{ symbol: string; quantity: number; marketValue: number }>;
}

function price(value: number | null | undefined) {
  return value == null || !Number.isFinite(value) ? null : Math.round(value * 100) / 100;
}

export function runResearchWorkflow(data: StockResearchData, portfolio: ResearchPortfolio) {
  const { technicals, fundamentals, news, quote, candles } = data;
  const latest = candles.at(-1);
  const trendScore = technicals.sma20 == null || !latest ? 0 : latest.close > technicals.sma20 ? 1 : -1;
  const momentumScore = technicals.macd == null || technicals.macdSignal == null ? 0 : technicals.macd > technicals.macdSignal ? 1 : -1;
  const rsiScore = technicals.rsi14 == null ? 0 : technicals.rsi14 < 35 ? 1 : technicals.rsi14 > 70 ? -1 : 0;
  const technicalScore = trendScore + momentumScore + rsiScore;
  const recent = candles.slice(-20);
  const twentyDayReturn = recent.length > 1 ? ((recent.at(-1)!.close / recent[0]!.close) - 1) * 100 : null;
  const volatility = technicals.annualizedVolatility20Percent;
  const regime = volatility == null ? "unknown" : volatility >= 45 ? "high_volatility" : (twentyDayReturn ?? 0) > 3 ? "bullish_trend" : (twentyDayReturn ?? 0) < -3 ? "bearish_trend" : "sideways";
  const existing = portfolio.positions.find((position) => position.symbol === data.symbol);
  const concentration = portfolio.portfolioValue && portfolio.portfolioValue > 0 && existing ? existing.marketValue / portfolio.portfolioValue * 100 : 0;

  const stages: ResearchStage[] = [
    { name: "Market research", status: quote.source === "DEMO_FIXTURE" ? "limited" : "complete", summary: `${quote.symbol} is priced from ${quote.source} data${quote.asOf ? ` as of ${quote.asOf}` : ""}. Displayed quote change is ${quote.changePercent >= 0 ? "+" : ""}${quote.changePercent.toFixed(2)}%.`, evidence: [`Price ₹${quote.price.toFixed(2)}`, `Source ${quote.source}`, `Provider timestamp ${quote.asOf ?? "unavailable"}`] },
    { name: "Technical analysis", status: candles.length >= 20 ? "complete" : "limited", summary: technicalScore > 0 ? "Available indicators lean positive; this is a historical signal, not a forecast." : technicalScore < 0 ? "Available indicators lean negative; downside and trend risk remain." : "The supplied indicators do not form a consistent directional signal.", evidence: [`${candles.length} dated daily candles`, `Close ₹${price(latest?.close) ?? "unavailable"}; SMA20 ₹${price(technicals.sma20) ?? "unavailable"}`, `RSI14 ${price(technicals.rsi14) ?? "unavailable"}; MACD ${price(technicals.macd) ?? "unavailable"} vs signal ${price(technicals.macdSignal) ?? "unavailable"}`, `Annualized 20-session volatility ${price(volatility) ?? "unavailable"}%`] },
    { name: "Fundamental analysis", status: fundamentals ? "complete" : "limited", summary: fundamentals ? `Filing data is available from ${fundamentals.source}; only reported fields are considered.` : "No structured fundamentals were retrieved. Valuation, debt, margins, and earnings quality cannot be assessed.", evidence: fundamentals ? [`Source ${fundamentals.source}`, `Period ${fundamentals.period ?? "not supplied"}`, `Revenue ${fundamentals.revenue ?? "not reported"}; profit ${fundamentals.profit ?? "not reported"} (${fundamentals.unit})`] : ["No verified financial statements available for this run"] },
    { name: "News and sentiment", status: news.length ? "limited" : "blocked", summary: news.length ? `${news.length} publisher-linked headline(s) were retrieved; headline polarity is not treated as verified sentiment.` : "No publisher-linked headlines are available, so news sentiment is unknown.", evidence: news.slice(0, 4).map((item) => `${item.publishedAt ?? "Date unavailable"} · ${item.source}: ${item.title}`) },
    { name: "Market regime", status: regime === "unknown" ? "limited" : "complete", summary: `Measured symbol-level regime proxy: ${regime.replaceAll("_", " ")}. This is based on the latest 20-session return and annualized volatility, not a broad-index regime model.`, evidence: [`20-session return ${price(twentyDayReturn) ?? "unavailable"}%`, `Annualized volatility ${price(volatility) ?? "unavailable"}%`] },
    { name: "Bull thesis", status: technicalScore > 0 ? "complete" : "limited", summary: technicalScore > 0 ? "Trend or momentum indicators provide a limited positive case, subject to source coverage and risk constraints." : "A positive case is not established by the available quantitative signals.", evidence: [trendScore > 0 ? "Close is above SMA20" : trendScore < 0 ? "Close is below SMA20" : "SMA20 trend is unavailable", momentumScore > 0 ? "MACD is above its signal" : momentumScore < 0 ? "MACD is below its signal" : "MACD comparison is unavailable", rsiScore > 0 ? "RSI is below 35 and may indicate a rebound condition, not a buy by itself" : rsiScore < 0 ? "RSI is above 70 and may indicate an extended move" : "RSI is neutral or unavailable"] },
    { name: "Bear thesis", status: "complete", summary: "A price trend can reverse; missing fundamentals and incomplete news verification can hide material business or event risks.", evidence: ["Historical daily candles do not establish future returns", fundamentals ? "Fundamental fields are partial and may omit important balance-sheet details" : "Financial statements are unavailable", news.length ? "Headlines have not been independently verified" : "News coverage is unavailable"] },
    { name: "Portfolio analysis", status: portfolio.initialized ? "complete" : "limited", summary: portfolio.initialized ? existing ? `The account already holds ${existing.quantity} ${data.symbol} share(s), about ${concentration.toFixed(1)}% of the current portfolio value.` : "No existing position in this symbol; account capital and current holdings are considered." : "No paper portfolio is initialized; affordability and concentration cannot be checked.", evidence: [`Available paper capital ₹${price(portfolio.availableCapital) ?? "unavailable"}`, `Portfolio value ₹${price(portfolio.portfolioValue) ?? "unavailable"}`, `Existing symbol exposure ${concentration.toFixed(1)}%`] }
  ];

  const sourceComplete = quote.source !== "DEMO_FIXTURE" && candles.length >= 20;
  const enoughCoverage = sourceComplete && Boolean(fundamentals) && news.length > 0 && technicalScore !== 0;
  const action = !enoughCoverage ? "NO_TRADE" : technicalScore >= 2 ? "BUY" : technicalScore <= -2 ? existing ? "SELL" : "NO_TRADE" : "HOLD";
  const confidence = Math.min(0.9, 0.35 + (sourceComplete ? 0.15 : 0) + (fundamentals ? 0.15 : 0) + (news.length ? 0.1 : 0) + Math.min(Math.abs(technicalScore), 3) * 0.07);
  const riskApproved = portfolio.initialized && !["NO_TRADE", "HOLD"].includes(action) && concentration < 20 && (portfolio.availableCapital ?? 0) >= quote.price;
  const riskReason = !portfolio.initialized ? "Initialize a paper account before evaluating order sizing." : !enoughCoverage ? "Evidence coverage is incomplete; the deterministic gate blocks order proposals." : concentration >= 20 ? "Existing single-symbol exposure is at least 20% of portfolio value." : (portfolio.availableCapital ?? 0) < quote.price ? "Insufficient paper cash for one share." : action === "HOLD" ? "No directional action is proposed." : "Within local paper-account affordability and concentration checks.";
  const finalAction = riskApproved ? action : action === "HOLD" ? "HOLD" : "NO_TRADE";
  const confidenceMethodology = "Heuristic score from source freshness, dated candle coverage, available fundamentals/news, and agreement among trend, MACD, and RSI signals. It is not a calibrated probability.";
  const observedFacts = [
    `${quote.source} quote at ₹${quote.price.toFixed(2)}${quote.asOf ? ` as of ${quote.asOf}` : ""}.`,
    `${candles.length} historical daily candles; SMA20 ${price(technicals.sma20) ?? "not available"}; RSI14 ${price(technicals.rsi14) ?? "not available"}.`,
    fundamentals ? `Filing source ${fundamentals.source}; period ${fundamentals.period ?? "not stated"}.` : "No structured company fundamentals were available.",
    `${news.length} linked headline(s) retrieved; independent verification is unavailable.`
  ];
  const risks = [
    "Indicators use historical daily closes and cannot predict future price movements.",
    fundamentals ? "Available company filing metrics do not include every valuation or balance-sheet measure." : "Fundamentals are missing, so company valuation and leverage risks cannot be assessed.",
    news.length ? "News links are publisher-attributed but their factual accuracy and sentiment are not independently validated." : "No verified, relevant news was available.",
    quote.source === "DEMO_FIXTURE" ? "Displayed quote is a demo fixture and is excluded from directional proposals." : "Market quotes and candles are delayed exchange data, not intraday execution prices."
  ];
  const nextDataNeeded = [!fundamentals ? "A current, verified balance sheet, income statement, and cash-flow statement." : "Complete segment results and valuation history.", !news.length ? "Recent publisher-linked company disclosures and news." : "Independent verification of material headlines.", "Intraday/official broker quotes with a current provider timestamp.", "A calibrated and out-of-sample-tested decision model before any automation beyond paper simulation."];
  return {
    id: `research-${Date.now()}-${data.symbol}`,
    symbol: data.symbol,
    generatedAt: new Date().toISOString(),
    dataAsOf: technicals.asOf ?? quote.asOf,
    provider: "Northstar local analyst ensemble",
    model: "deterministic-specialists-v1",
    inputSource: data.marketSource,
    decision: finalAction,
    confidence: Math.round(confidence * 100) / 100,
    confidenceMethodology,
    summary: finalAction === "NO_TRADE" ? "No trade proposed: source coverage or specialist signals do not meet the minimum evidence gate." : finalAction === "HOLD" ? "Hold: current evidence does not support a risk-approved change." : `${finalAction} signal from the local rule-guided analyst ensemble. Paper-only; execution requires a separate explicit action.`,
    bullThesis: stages.find((stage) => stage.name === "Bull thesis")!,
    bearThesis: stages.find((stage) => stage.name === "Bear thesis")!,
    stages,
    risk: { approved: riskApproved, reason: riskReason, suggestedOrderValue: riskApproved ? Math.floor(Math.min(portfolio.availableCapital ?? 0, (portfolio.portfolioValue ?? 0) * 0.05, 100_000) / quote.price) * quote.price : 0, stopLossPercent: technicals.atr14 && quote.price ? Math.round(Math.min(10, technicals.atr14 * 2 / quote.price * 100) * 100) / 100 : null, maximumDrawdownPercent: 5 },
    report: { summary: finalAction === "NO_TRADE" ? "Insufficient verified evidence for a directional trade proposal." : finalAction === "HOLD" ? "No action is supported by the current signals." : "A rule-guided ensemble found an eligible paper-only signal, gated by deterministic portfolio risk checks.", observedFacts, risks, nextDataNeeded },
    disclaimer: "Rule-guided educational research based on dated, source-labeled inputs. Confidence is a heuristic score, not a probability. No live order is generated or routed.",
    data
  };
}
