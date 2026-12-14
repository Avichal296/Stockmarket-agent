import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { persistLocalRecord } from "./persistence.js";

export interface AuditEvent { id: string; type: string; symbol: string | null; createdAt: string; summary: string; details: unknown }
const auditPath = process.env.AUDIT_LOG_PATH ? resolve(process.env.AUDIT_LOG_PATH) : resolve(process.cwd(), "../../.local/audit-log.json");
export function listAuditEvents(limit = 100): AuditEvent[] {
  try { const items = JSON.parse(readFileSync(auditPath, "utf8")) as AuditEvent[]; return Array.isArray(items) ? items.slice(0, limit) : []; }
  catch { return []; }
}
export function appendAuditEvent(event: Omit<AuditEvent, "id" | "createdAt">): AuditEvent {
  const stored = { id: randomUUID(), createdAt: new Date().toISOString(), ...event };
  const items = [stored, ...listAuditEvents(999)];
  mkdirSync(resolve(auditPath, ".."), { recursive: true, mode: 0o700 });
  const temp = `${auditPath}.tmp`;
  writeFileSync(temp, JSON.stringify(items), { mode: 0o600 });
  renameSync(temp, auditPath);
  void persistLocalRecord(`audit:${stored.id}`, "audit", stored);
  return stored;
}
