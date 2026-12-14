import { createRequire } from "node:module";
import type { StockQuote } from "@investment-os/shared-types";
import { clearLiveQuotes, listQuotes, setLiveQuote } from "./quotes.js";

type Streamer = {
  on(event: string, callback: (...args: unknown[]) => void): Streamer;
  connect(): void;
  disconnect(): void;
  autoReconnect(enable: boolean, intervalSeconds?: number, retryCount?: number): void;
};
type UpstoxSdk = {
  ApiClient: { instance: { authentications: Record<string, { accessToken?: string }> } };
  MarketDataStreamerV3: new (instrumentKeys: string[], mode: string) => Streamer;
};
type FeedTick = { ltpc?: { ltp?: number; cp?: number; ltt?: string | number } };
type FeedMessage = { feeds?: Record<string, FeedTick>; currentTs?: string | number };

const instruments = new Map<string, string>([
  ["RELIANCE", "NSE_EQ|INE002A01018"],
  ["TCS", "NSE_EQ|INE467B01029"],
  ["HDFCBANK", "NSE_EQ|INE040A01034"],
  ["INFY", "NSE_EQ|INE009A01021"],
  ["ICICIBANK", "NSE_EQ|INE090A01021"]
]);
const symbolByInstrument = new Map([...instruments].map(([symbol, key]) => [key, symbol]));
let streamer: Streamer | null = null;
let state: "not_configured" | "connecting" | "connected" | "error" = "not_configured";
let lastTickAt: string | null = null;
let lastError: string | null = null;

export function upstoxFeedStatus() { return { provider: "UPSTOX", state, lastTickAt, lastError, instruments: instruments.size, delayed: false }; }

export function startUpstoxMarketFeed(onUpdate: (quotes: StockQuote[]) => void) {
  const accessToken = process.env.UPSTOX_ACCESS_TOKEN;
  if (!accessToken || streamer) return upstoxFeedStatus();
  try {
    const require = createRequire(import.meta.url);
    const sdk = require("upstox-js-sdk") as UpstoxSdk;
    const auth = sdk.ApiClient.instance.authentications.OAUTH2;
    if (!auth) throw new Error("oauth_configuration_missing");
    auth.accessToken = accessToken;
    state = "connecting";
    lastError = null;
    streamer = new sdk.MarketDataStreamerV3([...instruments.values()], "ltpc");
    streamer.autoReconnect(true, 5, 20);
    streamer.on("open", () => { state = "connected"; lastError = null; });
    streamer.on("message", (message) => {
      try {
        const parsed = JSON.parse(Buffer.isBuffer(message) ? message.toString("utf8") : String(message)) as FeedMessage;
        let updated = false;
        for (const [instrumentKey, feed] of Object.entries(parsed.feeds ?? {})) {
          const symbol = symbolByInstrument.get(instrumentKey);
          const price = feed.ltpc?.ltp;
          const previousClose = feed.ltpc?.cp;
          if (!symbol || typeof price !== "number" || typeof previousClose !== "number") continue;
          const timestamp = Number(feed.ltpc?.ltt ?? parsed.currentTs ?? Date.now());
          setLiveQuote(symbol, price, previousClose, new Date(timestamp).toISOString());
          updated = true;
        }
        if (updated) {
          state = "connected";
          lastTickAt = new Date().toISOString();
          onUpdate(listQuotes());
        }
      } catch { lastError = "market_message_decode_failed"; }
    });
    streamer.on("error", () => { state = "error"; lastError = "websocket_connection_failed"; clearLiveQuotes(); onUpdate(listQuotes()); });
    streamer.on("close", () => { state = "connecting"; clearLiveQuotes(); onUpdate(listQuotes()); });
    streamer.connect();
  } catch (error) {
    streamer = null;
    state = "error";
    lastError = error instanceof Error ? "sdk_initialization_failed" : "feed_start_failed";
  }
  return upstoxFeedStatus();
}

export function stopUpstoxMarketFeed() {
  streamer?.disconnect();
  streamer = null;
  state = process.env.UPSTOX_ACCESS_TOKEN ? "connecting" : "not_configured";
}
