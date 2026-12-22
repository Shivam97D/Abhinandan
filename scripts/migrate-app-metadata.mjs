// ─── One-time: move live staff roles into Supabase app_metadata ──────────────
// Access control now reads the role from app_metadata (writable only with the
// service-role key). Before, it read user_metadata, which any signed-in user can
// change for themselves via supabase.auth.updateUser() — i.e. a self-signed-up
// "pending" account could promote itself to owner.
//
// For every live-shop auth account this sets app_metadata = { role, tenant: "live" }:
//   role = the role already in app_metadata if there is one, else the
//          owner-assigned role in the live `public."User"` table when the
//          account has a row there, otherwise "pending" (no access, as before).
// Demo-shop accounts (app_metadata.tenant === "demo") are left untouched.
//
// Run BEFORE deploying the app_metadata change, or staff can't sign in:
//   node scripts/migrate-app-metadata.mjs            # dry run — prints the plan
//   node scripts/migrate-app-metadata.mjs --apply    # writes app_metadata

import path from "node:path";
import dotenv from "dotenv";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const apply = process.argv.includes("--apply");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!url || !serviceKey || !dbUrl) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / DIRECT_URL");
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const db = new pg.Client({
  connectionString: dbUrl,
  ssl: /localhost|127\.0\.0\.1/.test(dbUrl) ? false : { rejectUnauthorized: false },
});

async function allAuthUsers() {
  const out = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    out.push(...data.users);
    if (data.users.length < 200) return out;
  }
}

await db.connect();
try {
  const { rows } = await db.query('SELECT "supabaseId", role FROM public."User" WHERE "supabaseId" IS NOT NULL');
  const roleBySupabaseId = new Map(rows.map((r) => [r.supabaseId, r.role]));
  const users = await allAuthUsers();

  let changed = 0;
  for (const u of users) {
    if (u.app_metadata?.tenant === "demo") continue;
    // A role already in app_metadata was written by trusted server code (staff
    // route, setup-auth) — keep it. Accounts without a profile row (e.g. the
    // POS "server" login) would otherwise be demoted to pending.
    const role = u.app_metadata?.role ?? roleBySupabaseId.get(u.id) ?? "pending";
    const already = u.app_metadata?.role === role && u.app_metadata?.tenant === "live";
    console.log(`${already ? "  ok  " : apply ? " set  " : " plan "} ${u.email?.padEnd(32)} → ${role}`);
    if (already) continue;
    changed++;
    if (apply) {
      const { error } = await admin.auth.admin.updateUserById(u.id, {
        app_metadata: { ...(u.app_metadata ?? {}), role, tenant: "live" },
      });
      if (error) throw new Error(`${u.email}: ${error.message}`);
    }
  }
  console.log(apply ? `\nUpdated ${changed} account(s).` : `\n${changed} account(s) would change. Re-run with --apply to write.`);
} finally {
  await db.end();
}
