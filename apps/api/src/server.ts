import cors from "cors";
import express from "express";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createServer } from "node:http";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { Server as SocketServer } from "socket.io";
import { z } from "zod";
import { listQuotes } from "./services/quotes.js";
import { getNseHistory, getStockResearchData, refreshNseQuotes } from "./services/research-data.js";
import { getPaperPortfolioSummary, getPaperRiskStatus, initializePaperPortfolio, listPaperOrders, placePaperOrder, setPaperKillSwitch } from "./modules/trading/paper-broker.js";
import { exchangeZerodhaRequestToken, zerodhaConfig, zerodhaLoginUrl, zerodhaProfile } from "./services/zerodha.js";
import { agentStatus, runAgentCycle, setAgentUpdateHandler, startPaperAgent, stopPaperAgent } from "./modules/agents/paper-agent.js";
import { runSmaBacktest } from "./modules/backtesting/engine.js";
import { calculateTechnicals } from "./modules/quant/indicators.js";
import { getUpstoxConnectionStatus } from "./services/upstox.js";
import { startUpstoxMarketFeed, upstoxFeedStatus } from "./services/upstox-feed.js";
import { runResearchWorkflow } from "./modules/agents/research-workflow.js";
import { createStrategy, listStrategies, setActiveStrategy } from "./modules/strategies/store.js";
import { appendAuditEvent, listAuditEvents } from "./services/local-audit.js";
import { checkDatabaseConnection } from "./services/persistence.js";

const app = express();
const httpServer = createServer(app);
const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
const io = new SocketServer(httpServer, { cors: { origin: webOrigin }, transports: ["websocket", "polling"] });
startUpstoxMarketFeed((data) => io.emit("market:update", { data, source: "UPSTOX", delayed: false, receivedAt: new Date().toISOString() }));
setAgentUpdateHandler(() => {
  io.emit("agent:update", agentStatus());
  io.emit("portfolio:update", getPaperPortfolioSummary());
  io.emit("orders:update", { data: listPaperOrders() });
});
const aiStatusPath = resolve(process.cwd(), "../../.local/ai-provider-status.json");
function activeAiProvider() { return process.env.GEMINI_API_KEY ? "gemini" : process.env.OPENAI_API_KEY ? "openai" : null; }
function readAiProviderError(): string | null {
  try {
    const status = JSON.parse(readFileSync(aiStatusPath, "utf8")) as { error?: unknown; provider?: unknown };
    return status.provider === activeAiProvider() && typeof status.error === "string" ? status.error : null;
  } catch { return null; }
}
function saveAiProviderError(error: string | null) {
  try {
    mkdirSync(resolve(aiStatusPath, ".."), { recursive: true });
    writeFileSync(aiStatusPath, JSON.stringify({ error, provider: activeAiProvider(), updatedAt: new Date().toISOString() }), { mode: 0o600 });
  } catch (error) { console.error("Could not persist AI provider status", error instanceof Error ? error.name : "unknown_error"); }
}
let lastAiProviderError: string | null = readAiProviderError();
async function emitMarketSnapshot() {
  const data = await refreshNseQuotes();
  const live = data.some((quote) => quote.source === "UPSTOX");
  io.emit("market:update", { data, source: live ? "UPSTOX" : data[0]?.source ?? "DEMO_FIXTURE", delayed: !live, receivedAt: new Date().toISOString() });
}
io.on("connection", (socket) => {
  void refreshNseQuotes().then((data) => { const live = data.some((quote) => quote.source === "UPSTOX"); socket.emit("market:update", { data, source: live ? "UPSTOX" : data[0]?.source ?? "DEMO_FIXTURE", delayed: !live, receivedAt: new Date().toISOString() }); });
  socket.emit("portfolio:update", getPaperPortfolioSummary());
  socket.emit("orders:update", { data: listPaperOrders() });
});
const marketPushTimer = setInterval(() => { void emitMarketSnapshot().catch((error) => console.error("Market refresh failed", error instanceof Error ? error.name : "unknown_error")); }, 5 * 60_000);
marketPushTimer.unref();
void refreshNseQuotes().then(() => {
  const agent = agentStatus();
  if (agent.running && agent.lastCycle?.symbolsScanned === 0) void runAgentCycle();
}).catch((error) => console.error("Initial market refresh failed", error instanceof Error ? error.name : "unknown_error"));
app.use(helmet());
app.use(cors({ origin: webOrigin }));
app.use(express.json({ limit: "32kb" }));
app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));
app.get("/health", async (_req, res) => { const database = await checkDatabaseConnection(); return res.json({ status: "ok", service: "api", mode: "paper-only", database: database ? "connected" : "offline", localFileFallback: true }); });
app.get("/api/broker/zerodha/status", async (_req, res) => res.json({ ...zerodhaConfig(), ...(await zerodhaProfile()), liveOrdersEnabled: false }));
app.get("/api/broker/zerodha/login", (_req, res) => {
  const url = zerodhaLoginUrl();
  if (!url) return res.status(503).type("html").send("<h1>Zerodha setup required</h1><p>Set KITE_API_KEY and KITE_API_SECRET in the API server's local .env. Register the exact redirect URL shown in .env.example, then restart the API.</p>");
  return res.redirect(url);
});
app.get("/api/broker/zerodha/callback", async (req, res) => {
  const requestToken = typeof req.query.request_token === "string" ? req.query.request_token : "";
  if (!requestToken || req.query.status === "error") return res.status(400).type("html").send("<h1>Zerodha login was cancelled or did not return a request token.</h1><p>Return to Northstar and try Connect Zerodha again.</p>");
  try {
    await exchangeZerodhaRequestToken(requestToken);
    return res.redirect("http://localhost:3000/?zerodha=connected");
  } catch (error) {
    console.error("Zerodha login exchange failed", error instanceof Error ? error.message : "unknown_error");
    return res.status(502).type("html").send("<h1>Zerodha connection failed</h1><p>The login token could not be verified. Return to Northstar and try again.</p>");
  }
});
app.get("/api/broker/upstox/sandbox/status", (_req, res) => res.json({ mode: "sandbox", configured: Boolean(process.env.UPSTOX_SANDBOX_ACCESS_TOKEN), liveOrdersEnabled: false, message: process.env.UPSTOX_SANDBOX_ACCESS_TOKEN ? "Sandbox token loaded locally; no live broker access." : "Set UPSTOX_SANDBOX_ACCESS_TOKEN in .env." }));
app.get("/api/broker/upstox/status", async (_req, res) => res.json(await getUpstoxConnectionStatus()));
app.get("/api/market/feed-status", (_req, res) => res.json(upstoxFeedStatus()));
app.get("/api/agents/paper/status", (_req, res) => res.json(agentStatus()));
app.post("/api/agents/paper/run", async (_req, res) => {
  if (!getPaperPortfolioSummary().initialized) return res.status(409).json({ error: "Create a paper portfolio before running the agent." });
  if (agentStatus().busy) return res.status(409).json({ error: "The agent is already scanning market data." });
  const result = await runAgentCycle();
  return res.json(result);
});
app.post("/api/agents/paper/start", async (_req, res) => {
  if (!getPaperPortfolioSummary().initialized) return res.status(409).json({ error: "Create a paper portfolio before starting the agent." });
  return res.json(await startPaperAgent());
});
app.post("/api/agents/paper/stop", (_req, res) => res.json(stopPaperAgent()));
app.get("/api/market/quotes", async (req, res) => {
  const data = await refreshNseQuotes();
  const filtered = data.filter((quote) => !String(req.query.q ?? "") || quote.symbol.includes(String(req.query.q).trim().toUpperCase()) || quote.name.toUpperCase().includes(String(req.query.q).trim().toUpperCase()));
  res.json({ data: filtered, source: filtered.some((quote) => quote.source === "UPSTOX") ? "UPSTOX" : data[0]?.source ?? "DEMO_FIXTURE", delayed: !filtered.some((quote) => quote.source === "UPSTOX") });
});
app.get("/api/market/history", async (req, res) => {
  const symbol = String(req.query.symbol ?? "").trim().toUpperCase();
  if (!listQuotes(symbol).length) return res.status(404).json({ error: "Symbol not found." });
  const requestedLimit = Number(req.query.limit ?? 25);
  if (!Number.isInteger(requestedLimit) || requestedLimit < 5 || requestedLimit > 130) return res.status(400).json({ error: "History limit must be a whole number from 5 to 130." });
  const candles = await getNseHistory(symbol, requestedLimit);
  return res.json({ symbol, candles, technicals: calculateTechnicals(candles), source: candles.length ? "NSE_EOD_ARCHIVE" : "UNAVAILABLE", asOf: candles.at(-1)?.date ?? null, delayed: true });
});
const backtestSchema = z.object({
  symbol: z.string().trim().toUpperCase().min(1).max(20),
  startingCapital: z.number().int().min(1_000).max(100_000_000),
  fastPeriod: z.number().int().min(2).max(20).default(10),
  slowPeriod: z.number().int().min(3).max(60).default(20),
  positionPercent: z.number().min(1).max(100).default(25),
  transactionCostBps: z.number().min(0).max(100).default(10),
  slippageBps: z.number().min(0).max(100).default(5),
  candleCount: z.number().int().min(30).max(130).default(100)
}).refine((input) => input.fastPeriod < input.slowPeriod, { message: "Fast period must be less than slow period.", path: ["fastPeriod"] });
app.post("/api/backtesting/run", async (req, res) => {
  const parsed = backtestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid backtest configuration.", details: parsed.error.flatten() });
  const candles = await getNseHistory(parsed.data.symbol, parsed.data.candleCount);
  if (candles.length < parsed.data.slowPeriod + 2) return res.status(422).json({ error: `Not enough verified NSE history. Need at least ${parsed.data.slowPeriod + 2} candles; received ${candles.length}.`, availableCandles: candles.length, source: candles.length ? "NSE_EOD_ARCHIVE" : "UNAVAILABLE" });
  const result = runSmaBacktest(candles, parsed.data);
  return res.json({ symbol: parsed.data.symbol, source: "NSE_EOD_ARCHIVE", asOf: candles.at(-1)?.date ?? null, candleCount: candles.length, config: parsed.data, ...result });
});
app.get("/api/market/research-data", async (req, res) => {
  const symbol = String(req.query.symbol ?? "").trim().toUpperCase();
  const data = await getStockResearchData(symbol);
  if (!data) return res.status(404).json({ error: "Symbol not found." });
  return res.json(data);
});
app.post("/api/agents/research", async (req, res) => {
  const parsed = researchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A valid symbol is required." });
  const data = await getStockResearchData(parsed.data.symbol);
  if (!data) return res.status(404).json({ error: "Symbol not found." });
  const portfolio = getPaperPortfolioSummary();
  const result = runResearchWorkflow(data, {
    initialized: portfolio.initialized,
    availableCapital: portfolio.availableCapital,
    portfolioValue: portfolio.portfolioValue,
    totalPnl: portfolio.totalPnl,
    positions: portfolio.positions ?? []
  });
  appendAuditEvent({ type: "RESEARCH_DECISION", symbol: result.symbol, summary: `${result.decision}: ${result.summary}`, details: result });
  io.emit("decision:update", { id: result.id, symbol: result.symbol, decision: result.decision, confidence: result.confidence, generatedAt: result.generatedAt });
  return res.json(result);
});
const strategySchema = z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(300).default(""), symbol: z.string().trim().toUpperCase().min(1).max(20), type: z.literal("SMA_CROSSOVER").default("SMA_CROSSOVER"), fastPeriod: z.number().int().min(2).max(20), slowPeriod: z.number().int().min(3).max(60), allocationPercent: z.number().min(1).max(5).default(5), stopLossPercent: z.number().min(0.5).max(20).default(5) }).refine((item) => item.fastPeriod < item.slowPeriod, { message: "Fast period must be less than slow period.", path: ["fastPeriod"] });
app.get("/api/strategies", (_req, res) => res.json({ data: listStrategies() }));
app.post("/api/strategies", (req, res) => {
  const parsed = strategySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid strategy configuration.", details: parsed.error.flatten() });
  if (!listQuotes(parsed.data.symbol).length) return res.status(404).json({ error: "Unknown supported symbol." });
  const strategy = createStrategy(parsed.data);
  appendAuditEvent({ type: "STRATEGY_CREATED", symbol: strategy.symbol, summary: `Created strategy ${strategy.name}`, details: strategy });
  return res.status(201).json(strategy);
});
app.post("/api/strategies/:id/activate", (req, res) => {
  const parsed = z.object({ active: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Provide active: true or false." });
  const strategy = setActiveStrategy(String(req.params.id), parsed.data.active);
  if (!strategy) return res.status(404).json({ error: "Strategy not found." });
  appendAuditEvent({ type: "STRATEGY_UPDATED", symbol: strategy.symbol, summary: `${strategy.active ? "Activated" : "Deactivated"} strategy ${strategy.name}`, details: strategy });
  return res.json(strategy);
});
app.get("/api/portfolio/summary", (_req, res) => res.json(getPaperPortfolioSummary()));
app.get("/api/portfolio/analytics", (_req, res) => {
  const portfolio = getPaperPortfolioSummary();
  const positions = (portfolio.positions ?? []).map((position) => ({ ...position, exposurePercent: portfolio.portfolioValue ? position.marketValue / portfolio.portfolioValue * 100 : 0 }));
  const largest = [...positions].sort((a, b) => b.exposurePercent - a.exposurePercent)[0] ?? null;
  return res.json({ mode: "paper", initialized: portfolio.initialized, portfolioValue: portfolio.portfolioValue, availableCapital: portfolio.availableCapital, realizedPnl: portfolio.realizedPnl ?? null, unrealizedPnl: portfolio.unrealizedPnl ?? null, totalPnl: portfolio.totalPnl, holdings: positions, diversification: { positionCount: positions.length, cashPercent: portfolio.portfolioValue ? (portfolio.availableCapital ?? 0) / portfolio.portfolioValue * 100 : null, largestPosition: largest ? { symbol: largest.symbol, exposurePercent: largest.exposurePercent } : null, concentrationRisk: largest ? largest.exposurePercent >= 20 ? "HIGH" : largest.exposurePercent >= 10 ? "MODERATE" : "LOW" : "NONE" }, dataAsOf: new Date().toISOString(), note: "Local paper portfolio valuation; sector and correlation coverage is unavailable for this limited instrument universe." });
});
app.get("/api/analytics/performance", (_req, res) => {
  const portfolio = getPaperPortfolioSummary();
  const orders = listPaperOrders();
  const events = listAuditEvents(500);
  const filled = orders.filter((order) => order.status === "FILLED");
  const agentEvents = events.filter((event) => event.type === "PAPER_AGENT_DECISION");
  const decisionCounts = agentEvents.reduce<Record<string, number>>((counts, event) => { const signal = (event.details as { signal?: string } | null)?.signal ?? "UNKNOWN"; counts[signal] = (counts[signal] ?? 0) + 1; return counts; }, {});
  return res.json({ mode: "paper", startingCapital: portfolio.startingCapital ?? null, currentValue: portfolio.portfolioValue ?? null, netPnl: portfolio.totalPnl ?? null, realizedPnl: portfolio.realizedPnl ?? null, unrealizedPnl: portfolio.unrealizedPnl ?? null, returnPercent: portfolio.startingCapital && portfolio.totalPnl != null ? portfolio.totalPnl / portfolio.startingCapital * 100 : null, filledPaperOrders: filled.length, rejectedPaperOrders: orders.length - filled.length, auditedDecisions: agentEvents.length, decisionCounts, recentOrders: orders.slice(0, 20), recentDecisions: agentEvents.slice(0, 20) });
});
app.get("/api/audit", (req, res) => {
  const parsed = z.coerce.number().int().min(1).max(500).safeParse(req.query.limit ?? 100);
  if (!parsed.success) return res.status(400).json({ error: "limit must be 1 to 500." });
  return res.json({ data: listAuditEvents(parsed.data) });
});
app.get("/api/trading/risk", (_req, res) => res.json(getPaperRiskStatus()));
app.post("/api/trading/kill-switch", (req, res) => {
  const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Provide enabled: true or false." });
  if (parsed.data.enabled) stopPaperAgent();
  const risk = setPaperKillSwitch(parsed.data.enabled);
  io.emit("risk:update", risk);
  io.emit("agent:update", agentStatus());
  io.emit("portfolio:update", getPaperPortfolioSummary());
  return res.json(risk);
});
const initialCapitalSchema = z.object({ startingCapital: z.number().int().min(1_000).max(100_000_000) });
app.post("/api/portfolio/initialize", (req, res) => {
  const parsed = initialCapitalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter starting capital from ₹1,000 to ₹10 crore in whole rupees." });
  const result = initializePaperPortfolio(parsed.data.startingCapital);
  if (result.initialized) io.emit("portfolio:update", getPaperPortfolioSummary());
  return res.status(result.initialized ? 201 : 409).json(result);
});
app.get("/api/ai/status", (_req, res) => { const provider = activeAiProvider(); const configured = Boolean(provider); const model = provider === "gemini" ? (process.env.GEMINI_MODEL ?? "gemini-3.8-flash") : provider === "openai" ? (process.env.OPENAI_MODEL ?? "gpt-4.1-mini") : null; return res.json({ configured, available: configured && !lastAiProviderError, status: !configured ? "not_configured" : lastAiProviderError ? "blocked" : "ready", providerError: lastAiProviderError, provider, model, inputSource: "labeled-demo-fixture-only" }); });
const researchSchema = z.object({ symbol: z.string().trim().toUpperCase().min(1).max(20) });
const researchOutputSchema = z.object({ summary: z.string().min(1).max(700), observedFacts: z.array(z.string().max(220)).max(4), risks: z.array(z.string().max(220)).max(4), nextDataNeeded: z.array(z.string().max(160)).max(4) });
const geminiFallbackModel = "gemini-3.5-flash-lite";
async function requestGemini(model: string, apiKey: string, instructions: string, input: string) {
  const models = [...new Set([model, geminiFallbackModel])];
  let response: Response | undefined;
  for (const candidate of models) {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidate)}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(60_000),
      headers: { "x-goog-api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: instructions }] }, contents: [{ role: "user", parts: [{ text: input }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.2 } })
    });
    if (response.ok) return { response, model: candidate };
    // A model can be temporarily overloaded or unavailable for a project. Try the
    // smaller current Flash-Lite model once before returning a provider error.
    if (![404, 500, 502, 503, 504].includes(response.status)) return { response, model: candidate };
  }
  return { response: response!, model: models.at(-1)! };
}
app.post("/api/ai/research", async (req, res) => {
  const parsed = researchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "A valid symbol is required." });
  const stockData = await getStockResearchData(parsed.data.symbol);
  const quote = stockData?.quote ?? listQuotes(parsed.data.symbol)[0];
  if (!quote) return res.status(404).json({ error: "Symbol not found." });
  const provider = activeAiProvider();
  const model = provider === "gemini" ? (process.env.GEMINI_MODEL ?? "gemini-3.8-flash") : (process.env.OPENAI_MODEL ?? "gpt-4.1-mini");
  if (!provider) return res.status(503).json({ error: "AI provider is not configured. Add GEMINI_API_KEY or OPENAI_API_KEY to the API environment and restart the API." });
  const instructions = "You are an evidence-bounded equity research assistant. Use only the supplied NSE end-of-day price/history, NSE filed quarterly figures, and linked publisher-attributed news. Treat these sources as reported inputs, not proof of future performance. Never give buy/sell/hold recommendations, price targets, or forecasts. Do not invent missing fundamentals, facts, or news; explicitly state when a source is unavailable or stale. Identify the filing period/date and market-data as-of date. Return only JSON with keys summary (string), observedFacts (string array, max 4), risks (string array, max 4), and nextDataNeeded (string array, max 4).";
  const input = `Research ${quote.symbol} (${quote.name}) from this retrieved dataset. Quote: ${JSON.stringify(quote)}. EOD candles: ${JSON.stringify(stockData?.candles ?? [])}. Deterministically calculated technical indicators: ${JSON.stringify(stockData?.technicals ?? null)}. Latest NSE XBRL filing metrics: ${JSON.stringify(stockData?.fundamentals ?? null)}. Publisher-attributed news: ${JSON.stringify(stockData?.news ?? [])}. Coverage: ${JSON.stringify(stockData?.coverage ?? {})}. If any input is absent, say so; do not infer it.`;
  try {
    const geminiResult = provider === "gemini" ? await requestGemini(model, process.env.GEMINI_API_KEY!, instructions, input) : null;
    const actualModel = geminiResult?.model ?? model;
    const response = geminiResult?.response ?? await fetch("https://api.openai.com/v1/responses", {
      method: "POST", signal: AbortSignal.timeout(60_000),
      headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY!}`, "content-type": "application/json" },
      body: JSON.stringify({
        model, instructions, input,
        text: { format: { type: "json_schema", name: "bounded_equity_research", strict: true, schema: { type: "object", properties: { summary: { type: "string" }, observedFacts: { type: "array", items: { type: "string" } }, risks: { type: "array", items: { type: "string" } }, nextDataNeeded: { type: "array", items: { type: "string" } } }, required: ["summary", "observedFacts", "risks", "nextDataNeeded"], additionalProperties: false } } }
      })
    });
    if (!response.ok) {
      const providerError = await response.json() as { error?: { type?: string; code?: string; status?: string } };
      const safeCode = providerError.error?.code ?? providerError.error?.status ?? providerError.error?.type ?? "unknown_provider_error";
      lastAiProviderError = safeCode;
      saveAiProviderError(safeCode);
      console.error("AI provider request failed", response.status, safeCode);
      return res.status(502).json({ error: `AI provider request failed (${safeCode}). Check API project quota and model access.` });
    }
    const payload = await response.json() as { output?: Array<{ content?: Array<{ type?: string; text?: string }> }>; candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const outputText = provider === "gemini" ? payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") : payload.output?.flatMap((item) => item.content ?? []).find((item) => item.type === "output_text")?.text;
    if (!outputText) return res.status(502).json({ error: "AI provider returned no research text." });
    const output = researchOutputSchema.safeParse(JSON.parse(outputText));
    if (!output.success) { lastAiProviderError = "invalid_research_format"; saveAiProviderError(lastAiProviderError); return res.status(502).json({ error: "AI provider returned an invalid research format." }); }
    lastAiProviderError = null;
    saveAiProviderError(null);
    return res.json({ symbol: quote.symbol, provider, model: actualModel, inputSource: stockData?.marketSource ?? "DEMO_FIXTURE", decision: "INSUFFICIENT_DATA", generatedAt: new Date().toISOString(), report: output.data, data: stockData, disclaimer: "AI generated from dated exchange filings, end-of-day prices and linked headlines. Not investment advice." });
  } catch (error) {
    lastAiProviderError = "provider_unreachable";
    saveAiProviderError(lastAiProviderError);
    console.error("AI research request failed", error instanceof Error ? error.name : "unknown_error");
    return res.status(502).json({ error: "AI research failed. Check API provider connectivity and configuration." });
  }
});
app.get("/api/trading/orders", (_req, res) => res.json({ data: listPaperOrders() }));
const orderSchema = z.object({ symbol: z.string().trim().toUpperCase().min(1).max(20), side: z.enum(["BUY", "SELL"]), quantity: z.number().int().positive().max(100_000) });
app.post("/api/trading/orders", (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid paper order", details: parsed.error.flatten() });
  const idempotencyKey = req.get("Idempotency-Key")?.trim();
  if (!idempotencyKey || idempotencyKey.length > 120 || !/^[a-zA-Z0-9:_-]+$/.test(idempotencyKey)) return res.status(400).json({ error: "A valid Idempotency-Key header is required." });
  const order = placePaperOrder(parsed.data, idempotencyKey);
  io.emit("order:status", order);
  io.emit("portfolio:update", getPaperPortfolioSummary());
  io.emit("orders:update", { data: listPaperOrders() });
  return res.status(order.status === "REJECTED" ? 422 : 201).json(order);
});
app.use((_req, res) => res.status(404).json({ error: "Not found" }));
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled API error", error);
  res.status(500).json({ error: "Internal server error" });
});
const port = Number(process.env.API_PORT ?? 4000);
httpServer.listen(port, () => console.log(`Investment API listening on ${port}; live trading disabled`));
