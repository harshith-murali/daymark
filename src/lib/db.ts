import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { parseDatabaseUrl } from "./db-url";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env and set your Postgres/Supabase connection string.");
  const { pool, schema } = parseDatabaseUrl(url, { serverless: !!process.env.VERCEL });
  return new PrismaClient({ adapter: new PrismaPg(pool, { schema }) });
}

// Reuse one client per process (also across hot reloads and warm serverless invocations).
export const db = globalForPrisma.prisma ?? createClient();
globalForPrisma.prisma = db;
