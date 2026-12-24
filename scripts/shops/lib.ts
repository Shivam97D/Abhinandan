// ─── Shared helpers for the shop scripts (run with `npx tsx`) ───────────────
// Each shop keeps the app's tables in its own Postgres schema ("shop_<slug>");
// the original shop uses `public`, the demo deployment uses `demo`.
//   • `public` is migrated with `npx prisma migrate deploy` (prisma/migrations)
//   • every other schema is brought up to date by syncSchema() below, which asks
//     Prisma for the exact SQL that turns that schema into prisma/schema.prisma.
import { execFileSync } from "node:child_process";
import path from "node:path";
import * as dotenv from "dotenv";
import { Pool } from "pg";

export function loadEnv(): void {
  // Real env vars win over .env.local (dotenv never overrides).
  dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
  for (const k of ["DIRECT_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
    if (!process.env[k]) throw new Error(`${k} is not set`);
  }
}

export const SCHEMA_RE = /^(demo|shop_[a-z0-9_]{2,40})$/;

export function isLocal(url: string): boolean {
  return /@(127\.0\.0\.1|localhost)[:/]/.test(url);
}

export function directPool(): Pool {
  const url = process.env.DIRECT_URL!;
  return new Pool({ connectionString: url, ssl: isLocal(url) ? false : { rejectUnauthorized: false }, max: 2 });
}

/** DIRECT_URL pointed at one schema (Prisma reads ?schema=). */
function urlForSchema(schema: string): string {
  const u = new URL(process.env.DIRECT_URL!);
  u.searchParams.set("schema", schema);
  if (isLocal(u.toString()) && !u.searchParams.has("sslmode")) u.searchParams.set("sslmode", "disable");
  return u.toString();
}

/** SQL that brings `schema` in line with prisma/schema.prisma ("" when up to date). */
export function diffForSchema(schema: string): string {
  if (!SCHEMA_RE.test(schema)) throw new Error(`Refusing to diff schema "${schema}"`);
  const out = execFileSync(
    "npx",
    ["prisma", "migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--script"],
    { env: { ...process.env, DIRECT_URL: urlForSchema(schema) }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  );
  // Keep only SQL: drop dotenv/Prisma banners and the "empty migration" marker.
  const sql = out
    .split("\n")
    .filter((l) => !/^\s*(◇|┌|│|└|Loaded Prisma|injected env)/.test(l))
    .join("\n")
    .replace(/^-- This is an empty migration\.\s*$/m, "")
    .trim();
  return /\b(CREATE|ALTER|DROP)\b/.test(sql) ? sql : "";
}

/**
 * Create the schema if needed and apply the pending DDL inside it (search_path
 * is set to that schema only, so nothing can touch `public`). Then lock every
 * table with RLS (the app reaches them only through Prisma as owner).
 */
export async function syncSchema(
  pool: Pool,
  schema: string,
  apply: boolean,
  opts: { allowDrop?: boolean } = {},
): Promise<{ sql: string; skipped: string[] }> {
  if (!SCHEMA_RE.test(schema)) throw new Error(`Refusing to touch schema "${schema}"`);
  if (apply) await pool.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
  // Never drop anything by default: a schema may hold extra tables on purpose
  // (the demo's "DemoMeta"), and a dropped column cannot be brought back.
  const { keep, skipped } = splitDrops(diffForSchema(schema), !!opts.allowDrop);
  const sql = keep;
  if (!apply) return { sql, skipped };
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query(`SET LOCAL search_path TO "${schema}"`);
    if (sql) await c.query(sql);
    const { rows } = await c.query<{ t: string }>(
      `SELECT tablename AS t FROM pg_tables WHERE schemaname = $1 AND NOT rowsecurity`,
      [schema],
    );
    for (const r of rows) await c.query(`ALTER TABLE "${schema}"."${r.t}" ENABLE ROW LEVEL SECURITY`);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return { sql, skipped };
}

/** Separate destructive statements (DROP …, ALTER … DROP …) from the rest. */
export function splitDrops(sql: string, allowDrop: boolean): { keep: string; skipped: string[] } {
  if (!sql) return { keep: "", skipped: [] };
  const statements = sql
    .split(/;\s*(?:\n|$)/)
    .map((st) => st.split("\n").filter((l) => !/^\s*--/.test(l)).join("\n").trim())
    .filter(Boolean);
  const isDrop = (st: string) => /^DROP\b/i.test(st) || /^ALTER\s+TABLE\b[\s\S]*\bDROP\b/i.test(st);
  const skipped = allowDrop ? [] : statements.filter(isDrop);
  const keep = statements.filter((st) => allowDrop || !isDrop(st)).map((st) => `${st};`).join("\n");
  return { keep, skipped };
}

/** Every schema that holds a shop's tables, except `public`. */
export async function shopSchemas(pool: Pool): Promise<string[]> {
  const fromRegistry = await pool
    .query<{ s: string }>(`SELECT "schemaName" AS s FROM "platform"."Shop" WHERE "schemaName" <> 'public'`)
    .then((r) => r.rows.map((x) => x.s))
    .catch(() => [] as string[]);
  const demo = await pool.query(`SELECT 1 FROM pg_namespace WHERE nspname = 'demo'`).then((r) => (r.rowCount ? ["demo"] : []));
  return Array.from(new Set(fromRegistry.concat(demo)));
}

/**
 * A random password that is easy to read out and type on a phone, e.g.
 * "Swarajya@k7m3q9": a word + "@" + 6 characters with no look-alikes (0/o, 1/l).
 */
export function makePassword(word: string): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const tail = Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => alphabet[n % alphabet.length]).join("");
  return `${word}@${tail}`;
}

export function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

export function flag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}
