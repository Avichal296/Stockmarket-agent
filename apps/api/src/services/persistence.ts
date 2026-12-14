import { prisma } from "@investment-os/database/client";

export async function persistLocalRecord(key: string, kind: string, payload: unknown) {
  if (!process.env.DATABASE_URL) return false;
  try {
    const safePayload = JSON.parse(JSON.stringify(payload)) as object;
    await prisma.localRecord.upsert({ where: { key }, create: { key, kind, payload: safePayload }, update: { kind, payload: safePayload } });
    return true;
  } catch (error) {
    console.error("Local database mirror write failed", error instanceof Error ? error.name : "unknown_error");
    return false;
  }
}

export async function checkDatabaseConnection() {
  if (!process.env.DATABASE_URL) return false;
  try { await prisma.$queryRaw`SELECT 1`; return true; }
  catch { return false; }
}

export async function disconnectDatabase() { await prisma.$disconnect(); }
