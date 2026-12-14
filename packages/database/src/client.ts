import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as typeof globalThis & { investmentDb?: PrismaClient };
export const prisma = globalForPrisma.investmentDb ?? new PrismaClient({ log: ["error"] });
globalForPrisma.investmentDb = prisma;
