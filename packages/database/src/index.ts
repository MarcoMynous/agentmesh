import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema.js";

export { and, desc, eq, inArray, isNull, lt } from "drizzle-orm";
export * from "./schema.js";

export type AgentMeshDb = ReturnType<typeof createDatabaseClient>;

/**
 * Creates a Drizzle ORM client backed by Neon serverless PostgreSQL.
 * Validates DATABASE_URL explicitly at the call boundary rather than failing silently.
 */
export function createDatabaseClient(databaseUrl: string | undefined = process.env.DATABASE_URL) {
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured. Set DATABASE_URL in .env to connect to Neon PostgreSQL.");
  }
  const sql = neon(databaseUrl);
  return drizzle(sql, { schema });
}

export function isDatabaseConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.DATABASE_URL && env.DATABASE_URL.trim().length > 0);
}
