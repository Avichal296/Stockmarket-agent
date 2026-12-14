import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { persistLocalRecord } from "../../services/persistence.js";

export interface StrategyConfig { id: string; name: string; description: string; symbol: string; type: "SMA_CROSSOVER"; fastPeriod: number; slowPeriod: number; allocationPercent: number; stopLossPercent: number; active: boolean; createdAt: string; updatedAt: string }
const storePath = process.env.STRATEGIES_PATH ? resolve(process.env.STRATEGIES_PATH) : resolve(process.cwd(), "../../.local/strategies.json");
function read(): StrategyConfig[] { try { const value = JSON.parse(readFileSync(storePath, "utf8")) as StrategyConfig[]; return Array.isArray(value) ? value : []; } catch { return []; } }
function write(items: StrategyConfig[]) { mkdirSync(resolve(storePath, ".."), { recursive: true, mode: 0o700 }); const temp = `${storePath}.tmp`; writeFileSync(temp, JSON.stringify(items), { mode: 0o600 }); renameSync(temp, storePath); void persistLocalRecord("strategies", "strategies", items); }
export function listStrategies() { return read(); }
export function getActiveStrategy() { return read().find((item) => item.active) ?? null; }
export function createStrategy(input: Omit<StrategyConfig, "id" | "active" | "createdAt" | "updatedAt">) {
  const now = new Date().toISOString(); const item: StrategyConfig = { ...input, id: randomUUID(), active: false, createdAt: now, updatedAt: now };
  write([item, ...read()]); return item;
}
export function setActiveStrategy(id: string, active: boolean) {
  const items = read();
  const found = items.find((item) => item.id === id);
  if (!found) return null;
  const now = new Date().toISOString();
  const next = items.map((item) => ({ ...item, active: item.id === id ? active : active ? false : item.active, updatedAt: item.id === id ? now : item.updatedAt }));
  write(next);
  return next.find((item) => item.id === id) ?? null;
}
