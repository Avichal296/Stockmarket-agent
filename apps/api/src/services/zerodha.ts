import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const sessionPath = resolve(process.cwd(), "../../.local/zerodha-session.json");
const redirectUrl = process.env.KITE_REDIRECT_URL ?? "http://localhost:4000/api/broker/zerodha/callback";
function credentials() { return { apiKey: process.env.KITE_API_KEY ?? "", apiSecret: process.env.KITE_API_SECRET ?? "" }; }
export function zerodhaConfig() { const { apiKey, apiSecret } = credentials(); return { configured: Boolean(apiKey && apiSecret), apiKeyConfigured: Boolean(apiKey), apiSecretConfigured: Boolean(apiSecret), redirectUrl }; }
export function zerodhaLoginUrl() {
  const { apiKey, apiSecret } = credentials();
  if (!apiKey || !apiSecret) return null;
  return `https://kite.zerodha.com/connect/login?v=3&api_key=${encodeURIComponent(apiKey)}`;
}
export function getZerodhaAccessToken() {
  try { return (JSON.parse(readFileSync(sessionPath, "utf8")) as { access_token?: string }).access_token ?? null; }
  catch { return null; }
}
export async function exchangeZerodhaRequestToken(requestToken: string) {
  const { apiKey, apiSecret } = credentials();
  if (!apiKey || !apiSecret) throw new Error("Kite Connect API key and secret are not configured in the API environment.");
  const checksum = createHash("sha256").update(apiKey + requestToken + apiSecret).digest("hex");
  const form = new URLSearchParams({ api_key: apiKey, request_token: requestToken, checksum });
  const response = await fetch("https://api.kite.trade/session/token", { method: "POST", headers: { "X-Kite-Version": "3", "content-type": "application/x-www-form-urlencoded" }, body: form, signal: AbortSignal.timeout(15000) });
  const result = await response.json() as { data?: { access_token?: string; user_name?: string; user_id?: string }; message?: string };
  if (!response.ok || !result.data?.access_token) throw new Error(result.message ?? `Kite token exchange failed (${response.status}).`);
  mkdirSync(resolve(sessionPath, ".."), { recursive: true, mode: 0o700 });
  writeFileSync(sessionPath, JSON.stringify({ access_token: result.data.access_token, user_name: result.data.user_name, user_id: result.data.user_id, capturedAt: new Date().toISOString() }), { mode: 0o600 });
  chmodSync(sessionPath, 0o600);
  return { userName: result.data.user_name ?? null, userId: result.data.user_id ?? null };
}
export async function zerodhaProfile() {
  const accessToken = getZerodhaAccessToken();
  const { apiKey } = credentials();
  if (!accessToken || !apiKey) return { connected: false, userName: null, message: "Kite Connect login is required." };
  const response = await fetch("https://api.kite.trade/user/profile", { headers: { "X-Kite-Version": "3", authorization: `token ${apiKey}:${accessToken}` }, signal: AbortSignal.timeout(10000) });
  const result = await response.json() as { data?: { user_name?: string; user_id?: string }; message?: string };
  if (!response.ok || !result.data) return { connected: false, userName: null, message: result.message ?? "Kite session expired; log in again." };
  return { connected: true, userName: result.data.user_name ?? null, userId: result.data.user_id ?? null, message: "Connected; live orders remain disabled." };
}
