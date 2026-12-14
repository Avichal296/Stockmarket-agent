import type { StockQuote } from "@investment-os/shared-types";

const fixtures = [
  { symbol: "RELIANCE", name: "Reliance Industries", price: 1_428.5, changePercent: 0.82 },
  { symbol: "TCS", name: "Tata Consultancy Services", price: 3_412.2, changePercent: -0.34 },
  { symbol: "HDFCBANK", name: "HDFC Bank", price: 1_688.75, changePercent: 0.51 },
  { symbol: "INFY", name: "Infosys", price: 1_522.1, changePercent: -0.18 },
  { symbol: "ICICIBANK", name: "ICICI Bank", price: 1_264.6, changePercent: 0.27 }
] as const;

let currentQuotes: StockQuote[] | null = null;
const liveQuotes = new Map<string, StockQuote>();
export function setCurrentQuotes(quotes: StockQuote[]) { currentQuotes = quotes; }
export function setLiveQuote(symbol: string, price: number, previousClose: number, asOf: string) {
  if (![price, previousClose].every((value) => Number.isFinite(value) && value > 0)) return;
  const base = (currentQuotes ?? fixtureQuotes()).find((quote) => quote.symbol === symbol);
  if (!base) return;
  liveQuotes.set(symbol, { ...base, price, changePercent: ((price - previousClose) / previousClose) * 100, source: "UPSTOX", asOf });
}
export function clearLiveQuotes() { liveQuotes.clear(); }
export function listQuotes(query = ""): StockQuote[] {
  const normalized = query.trim().toUpperCase();
  const base = currentQuotes ?? fixtureQuotes();
  return base.map((item) => {
    const live = liveQuotes.get(item.symbol);
    return live && Date.now() - new Date(live.asOf ?? 0).getTime() <= 30_000 ? live : item;
  }).filter((item) => !normalized || item.symbol.includes(normalized) || item.name.toUpperCase().includes(normalized));
}
export function fixtureQuotes(): StockQuote[] { return fixtures.map((item) => ({ ...item, exchange: "NSE", currency: "INR", source: "DEMO_FIXTURE", asOf: null })); }
