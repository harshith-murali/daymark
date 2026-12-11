import type { PoolConfig } from "pg";

/**
 * Turns DATABASE_URL into pg Pool settings plus the Postgres schema Daymark's tables live in.
 * - `?schema=daymark` (Prisma's convention) selects the schema; defaults to "public".
 * - TLS is used whenever the URL asks for it (sslmode=require, as Supabase does). Set DATABASE_CA_CERT
 *   to the provider's CA (PEM) to also verify the server certificate.
 */
export function parseDatabaseUrl(raw: string, opts: { serverless?: boolean } = {}): { pool: PoolConfig; schema: string } {
  const url = new URL(raw);
  const schema = url.searchParams.get("schema") || "public";
  const sslmode = url.searchParams.get("sslmode");
  for (const k of ["schema", "sslmode", "pgbouncer", "connection_limit"]) url.searchParams.delete(k);
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
  const ssl = sslmode && sslmode !== "disable" ? (ca ? { ca, rejectUnauthorized: true } : { rejectUnauthorized: false }) : undefined;
  return {
    schema,
    pool: {
      connectionString: url.toString(),
      ssl,
      // Serverless functions each hold a small pool; Supabase's pooler multiplexes them.
      max: opts.serverless ? 3 : 10,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
    },
  };
}
