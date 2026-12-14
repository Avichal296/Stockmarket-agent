import type { StockQuote } from "@investment-os/shared-types";
import { calculateTechnicals } from "../modules/quant/indicators.js";
import { fixtureQuotes, listQuotes, setCurrentQuotes } from "./quotes.js";

export interface Candle { date: string; open: number; high: number; low: number; close: number; volume: number; previousClose: number }
export interface MarketNews { title: string; source: string; publishedAt: string | null; url: string }
export interface FundamentalSnapshot { period: string | null; revenue: number | null; profit: number | null; unit: string; source: string; sourceUrl: string; lastUpdated: string | null; ratios: Record<string, string>; quarterlyResults: unknown[] }
export interface StockResearchData {
  symbol: string; company: string; quote: StockQuote; marketSource: string; candles: Candle[];
  technicals: ReturnType<typeof calculateTechnicals>;
  fundamentals: FundamentalSnapshot | null; news: MarketNews[]; fetchedAt: string;
  coverage: { history: boolean; fundamentals: boolean; news: boolean };
}

const nseBase = "https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_";
const nseHeaders = { "user-agent": "Mozilla/5.0 (compatible; NorthstarLocal/1.0)", accept: "text/csv,*/*", referer: "https://www.nseindia.com/all-reports" };
const names = new Map(fixtureQuotes().map((quote) => [quote.symbol, quote.name]));
const marketCache = new Map<string, Map<string, Candle>>();
const historyCache = new Map<string, { cachedAt: number; candles: Candle[] }>();
let quoteRefreshAt = 0;
let researchCache = new Map<string, { expiresAt: number; value: StockResearchData }>();

const dateParts = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
};
function dateKey(date: Date) { const p = dateParts(date); return `${p.day}${p.month}${p.year}`; }
function isoDate(d: string) {
  const match = d.match(/^(\d{1,2})-([a-z]{3})-(\d{4})$/i);
  if (match) {
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const month = months.indexOf(match[2].toLowerCase()) + 1;
    if (month > 0) return `${match[3]}-${String(month).padStart(2, "0")}-${match[1].padStart(2, "0")}`;
  }
  const date = new Date(d);
  return Number.isNaN(date.valueOf()) ? d : date.toISOString().slice(0, 10);
}
function parseBhavcopy(csv: string): Map<string, Candle> {
  const lines = csv.trim().split(/\r?\n/);
  const header = lines.shift()?.split(",").map((cell) => cell.trim().toUpperCase()) ?? [];
  const index = (name: string) => header.indexOf(name);
  const output = new Map<string, Candle>();
  for (const line of lines) {
    const cells = line.split(",").map((cell) => cell.trim());
    if (cells[index("SERIES")] !== "EQ") continue;
    const symbol = cells[index("SYMBOL")];
    if (!names.has(symbol)) continue;
    const n = (key: string) => Number(cells[index(key)]);
    const candle = { date: isoDate(cells[index("DATE1")]), open: n("OPEN_PRICE"), high: n("HIGH_PRICE"), low: n("LOW_PRICE"), close: n("CLOSE_PRICE"), volume: n("TTL_TRD_QNTY"), previousClose: n("PREV_CLOSE") };
    if ([candle.open, candle.high, candle.low, candle.close].every(Number.isFinite) && candle.close > 0) output.set(symbol, candle);
  }
  return output;
}
async function bhavcopy(date: Date): Promise<Map<string, Candle>> {
  const key = dateKey(date);
  const cached = marketCache.get(key);
  if (cached) return cached;
  try {
    const response = await fetch(`${nseBase}${key}.csv`, { headers: nseHeaders, signal: AbortSignal.timeout(12_000) });
    if (!response.ok) return new Map();
    const requested = dateParts(date);
    const expectedDate = `${requested.year}-${requested.month}-${requested.day}`;
    const parsed = parseBhavcopy(await response.text());
    const rows = new Map([...parsed].filter(([, candle]) => candle.date === expectedDate));
    if (rows.size) marketCache.set(key, rows);
    return rows;
  } catch { return new Map(); }
}

export async function refreshNseQuotes(force = false) {
  if (!force && Date.now() - quoteRefreshAt < 10 * 60_000) return listQuotes();
  const today = new Date();
  for (let offset = 0; offset < 8; offset++) {
    const date = new Date(today); date.setDate(date.getDate() - offset);
    const rows = await bhavcopy(date);
    if (!rows.size) continue;
    const quotes: StockQuote[] = fixtureQuotes().map((base) => {
      const candle = rows.get(base.symbol);
      if (!candle) return base;
      const prior = candle.previousClose;
      return { ...base, price: candle.close, changePercent: prior ? ((candle.close - prior) / prior) * 100 : base.changePercent, source: "NSE_EOD", asOf: candle.date };
    });
    setCurrentQuotes(quotes);
    quoteRefreshAt = Date.now();
    return quotes;
  }
  quoteRefreshAt = Date.now();
  return listQuotes();
}

export async function getNseHistory(symbol: string, limit = 25): Promise<Candle[]> {
  const normalized = symbol.toUpperCase();
  if (!names.has(normalized)) return [];
  const cached = historyCache.get(`${normalized}:${limit}`);
  if (cached && Date.now() - cached.cachedAt < 30 * 60_000) return cached.candles;
  const candles: Candle[] = [];
  const start = new Date();
  // Read calendar days in small concurrent batches. Sequentially probing every
  // NSE archive can leave the research/agent request waiting several minutes.
  const calendarDays = Math.min(280, Math.max(45, Math.ceil(limit * 1.9)));
  for (let offset = 0; offset < calendarDays && candles.length < limit; offset += 7) {
    const days = Array.from({ length: Math.min(7, calendarDays - offset) }, (_, index) => {
      const day = new Date(start); day.setDate(day.getDate() - offset - index); return day;
    });
    const rows = await Promise.all(days.map((day) => bhavcopy(day)));
    for (const dayRows of rows) {
      const candle = dayRows.get(normalized);
      if (candle) candles.push(candle);
    }
  }
  const result = candles.sort((a, b) => a.date.localeCompare(b.date)).slice(-limit);
  historyCache.set(`${normalized}:${limit}`, { cachedAt: Date.now(), candles: result });
  return result;
}

function decodeXml(value: string) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
}
function xmlTag(xml: string, name: string) { return decodeXml(xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i"))?.[1] ?? ""); }
function rssItems(xml: string) { return [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map((match) => match[1]); }
async function fetchRss(url: string) {
  const response = await fetch(url, { headers: { ...nseHeaders, accept: "application/rss+xml, application/xml, text/xml,*/*" }, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`RSS ${response.status}`);
  return response.text();
}
function companyMatches(title: string, name: string) {
  const clean = (value: string) => value.toLowerCase().replace(/limited|ltd\.?/g, "").replace(/[^a-z0-9]/g, "").trim();
  return clean(title).includes(clean(name)) || clean(name).includes(clean(title));
}
async function fetchNseFundamentals(company: string): Promise<FundamentalSnapshot | null> {
  try {
    const xml = await fetchRss("https://nsearchives.nseindia.com/content/RSS/Integrated_Filing_Financials.xml");
    for (const item of rssItems(xml)) {
      const title = xmlTag(item, "title");
      if (!companyMatches(title, company)) continue;
      const sourceUrl = xmlTag(item, "link");
      if (!sourceUrl.startsWith("https://nsearchives.nseindia.com/corporate/xbrl/")) continue;
      const response = await fetch(sourceUrl, { headers: nseHeaders, signal: AbortSignal.timeout(12_000) });
      if (!response.ok) continue;
      const filing = await response.text();
      const contexts = new Map<string, { start: string; end: string }>();
      for (const context of filing.matchAll(/<(?:\w+:)?context\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?context>/gi)) {
        const id = context[1].match(/\bid="([^"]+)"/)?.[1];
        const start = context[2].match(/<(?:\w+:)?startDate>([^<]+)/i)?.[1];
        const end = context[2].match(/<(?:\w+:)?endDate>([^<]+)/i)?.[1];
        if (id && end) contexts.set(id, { start: start ?? end, end });
      }
      const fact = (tag: string) => {
        const values = [...filing.matchAll(new RegExp(`<(?:(?:[\\w-]+):)?${tag}\\b([^>]*)>([-0-9.]+)<`, "gi"))].map((match) => {
          const contextId = match[1].match(/\bcontextRef="([^"]+)"/)?.[1];
          const period = contextId ? contexts.get(contextId) : undefined;
          return period ? { value: Number(match[2]), period } : null;
        }).filter((entry): entry is { value: number; period: { start: string; end: string } } => Boolean(entry && Number.isFinite(entry.value)));
        return values.sort((a, b) => b.period.end.localeCompare(a.period.end)).find((entry) => {
          const days = (new Date(entry.period.end).valueOf() - new Date(entry.period.start).valueOf()) / 86_400_000;
          return days >= 50 && days <= 120;
        }) ?? values[0] ?? null;
      };
      const revenue = fact("RevenueFromOperations");
      const profit = fact("ProfitLossForPeriod");
      if (!revenue && !profit) continue;
      const period = profit?.period ?? revenue?.period;
      return { period: period?.start === period?.end ? period.end : `${period?.start} to ${period?.end}`, revenue: revenue?.value ?? null, profit: profit?.value ?? null, unit: "INR as reported in NSE iXBRL", source: "NSE Integrated Filing – Financials", sourceUrl, lastUpdated: xmlTag(item, "pubDate") || null, ratios: {}, quarterlyResults: [] };
    }
  } catch { /* Filing RSS may be temporarily unavailable; report missing coverage explicitly. */ }
  return null;
}
async function fetchFinancials(symbol: string, company: string): Promise<FundamentalSnapshot | null> {
  const apiKey = process.env.FINCRUX_API_KEY;
  if (apiKey) {
    try {
      const url = new URL(`https://api.fincrux.org/api/financials/${encodeURIComponent(symbol)}`);
      url.searchParams.set("api_key", apiKey);
      url.searchParams.set("statement_type", "consolidated");
      const response = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
      if (response.ok) {
        const payload = await response.json() as { company?: string; data?: { top_ratios?: Record<string, unknown>; quarterly_results?: unknown[]; quaterly_results?: unknown[]; last_updated_at?: string; statement_type?: string } };
        const data = payload.data;
        if (data) return {
          period: null, revenue: null, profit: null, unit: "Provider-reported units; see statements", source: `Fincrux · ${data.statement_type ?? "consolidated"} statements`,
          sourceUrl: "https://fincrux.org/docs/company-financials", lastUpdated: data.last_updated_at ?? null,
          ratios: Object.fromEntries(Object.entries(data.top_ratios ?? {}).map(([key, value]) => [key, String(value)])),
          quarterlyResults: data.quarterly_results ?? data.quaterly_results ?? []
        };
      }
    } catch { /* Try the public NSE filing feed below. */ }
  }
  return fetchNseFundamentals(company);
}
async function fetchNews(symbol: string, company: string): Promise<MarketNews[]> {
  const query = encodeURIComponent(`"${company}" stock India`);
  try {
    const xml = await fetchRss(`https://news.google.com/rss/search?q=${query}&hl=en-IN&gl=IN&ceid=IN:en`);
    return rssItems(xml).slice(0, 6).map((item) => ({
      title: xmlTag(item, "title"), source: xmlTag(item, "source") || "Google News publisher feed",
      publishedAt: xmlTag(item, "pubDate") || null, url: xmlTag(item, "link")
    })).filter((item) => item.title && item.url.startsWith("https://"));
  } catch { return []; }
}

export async function getStockResearchData(symbol: string): Promise<StockResearchData | null> {
  const normalized = symbol.toUpperCase();
  const company = names.get(normalized);
  if (!company) return null;
  const cached = researchCache.get(normalized);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const [quotes, candles, fundamentals, news] = await Promise.all([
    refreshNseQuotes(), getNseHistory(normalized, 60), fetchFinancials(normalized, company), fetchNews(normalized, company)
  ]);
  const quote = quotes.find((item) => item.symbol === normalized) ?? listQuotes(normalized)[0];
  const value: StockResearchData = {
    symbol: normalized, company, quote, marketSource: quote.source, candles, technicals: calculateTechnicals(candles), fundamentals, news, fetchedAt: new Date().toISOString(),
    coverage: { history: candles.length > 0, fundamentals: fundamentals !== null, news: news.length > 0 }
  };
  researchCache.set(normalized, { value, expiresAt: Date.now() + 24 * 60 * 60_000 });
  return value;
}

