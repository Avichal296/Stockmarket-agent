export interface UpstoxConnectionStatus {
  configured: boolean;
  connected: boolean;
  tokenType: "analytics" | "daily";
  marketDataConnected: boolean | null;
  marketDataError: string | null;
  liveOrderPlacementEnabled: false;
  broker: "UPSTOX" | null;
  maskedUserId: string | null;
  exchanges: string[];
  orderTypes: string[];
  error: string | null;
}

let cachedMarketDataCheck: { checkedAt: number; connected: boolean; error: string | null } | null = null;

async function checkAnalyticsToken(accessToken: string) {
  if (cachedMarketDataCheck && Date.now() - cachedMarketDataCheck.checkedAt < 60_000) return cachedMarketDataCheck;
  try {
    const response = await fetch("https://api.upstox.com/v3/market-quote/ltp?instrument_key=NSE_EQ%7CINE002A01018", {
      headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10_000)
    });
    const result = { checkedAt: Date.now(), connected: response.ok, error: response.status === 401 ? "analytics_token_rejected" : response.ok ? null : `upstox_http_${response.status}` };
    cachedMarketDataCheck = result;
    return result;
  } catch {
    const result = { checkedAt: Date.now(), connected: false, error: "upstox_market_data_unreachable" };
    cachedMarketDataCheck = result;
    return result;
  }
}

export async function getUpstoxConnectionStatus(): Promise<UpstoxConnectionStatus> {
  const accessToken = process.env.UPSTOX_ACCESS_TOKEN;
  const tokenType: UpstoxConnectionStatus["tokenType"] = process.env.UPSTOX_TOKEN_TYPE === "daily" ? "daily" : "analytics";
  const base: UpstoxConnectionStatus = {
    configured: Boolean(accessToken), connected: false, tokenType,
    marketDataConnected: null, marketDataError: null,
    liveOrderPlacementEnabled: false, broker: null, maskedUserId: null,
    exchanges: [], orderTypes: [], error: null
  };
  if (!accessToken) return base;
  // Analytics tokens are valid for market data without a static IP. Account
  // profile APIs need a registered static IP, so validate the supported scope.
  if (tokenType === "analytics") {
    const market = await checkAnalyticsToken(accessToken);
    return {
      ...base,
      marketDataConnected: market.connected,
      marketDataError: market.error,
      error: market.connected ? "analytics_profile_requires_static_ip" : market.error
    };
  }

  try {
    const response = await fetch("https://api.upstox.com/v2/user/profile", {
      headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10_000)
    });
    if (!response.ok) {
      const error = response.status === 401 ? "access_token_invalid_or_expired" : `upstox_http_${response.status}`;
      return { ...base, marketDataConnected: response.status !== 401, marketDataError: error, error };
    }
    const payload = await response.json() as { status?: string; data?: { broker?: string; user_id?: string; exchanges?: unknown; order_types?: unknown; is_active?: boolean } };
    if (payload.status !== "success" || !payload.data || payload.data.broker !== "UPSTOX") return { ...base, error: "unexpected_profile_response" };
    const userId = typeof payload.data.user_id === "string" ? payload.data.user_id : "";
    return {
      ...base, connected: payload.data.is_active !== false, marketDataConnected: true, broker: "UPSTOX",
      maskedUserId: userId ? `••••${userId.slice(-4)}` : null,
      exchanges: Array.isArray(payload.data.exchanges) ? payload.data.exchanges.filter((item): item is string => typeof item === "string") : [],
      orderTypes: Array.isArray(payload.data.order_types) ? payload.data.order_types.filter((item): item is string => typeof item === "string") : []
    };
  } catch {
    return { ...base, error: "upstox_profile_unreachable" };
  }
}
