// ─── One-time setup / repair of the shared demo shop ─────────────────────────
// Creates the `demo` Postgres schema + tables (if missing), then restores the demo
// menu, settings and the three public logins, and backfills 35 days of order
// history. Safe to re-run: it never touches the live shop's `public` tables or
// any non-demo Supabase account.
//
// Usage (env from .env.local, or exported in the shell):
//   npx tsx scripts/demo/setup-demo-shop.ts

import path from "node:path";
import fs from "node:fs";
import * as dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
// Everything imported below must see the demo flag (schema + channel names).
process.env.NEXT_PUBLIC_DEMO_SHOP = "1";

async function ensureSchema() {
  const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DIRECT_URL / DATABASE_URL not set");
  const ssl = /localhost|127\.0\.0\.1/.test(connectionString) ? false : { rejectUnauthorized: false };
  const client = new Client({ connectionString, ssl });
  await client.connect();
  try {
    await client.query('CREATE SCHEMA IF NOT EXISTS "demo"');
    const { rows } = await client.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = 'demo' AND table_name = 'MenuItem'`,
    );
    if (rows.length) {
      // Existing demo: add whatever the app has gained since (never drops anything).
      const { directPool, syncSchema } = await import("../shops/lib");
      const pool = directPool();
      try {
        const { sql } = await syncSchema(pool, "demo", true);
        console.log(sql ? "• demo schema brought up to date" : "• demo schema already up to date");
      } finally {
        await pool.end().catch(() => {});
      }
      return;
    }
    const ddl = fs.readFileSync(path.join(process.cwd(), "scripts/demo/schema.sql"), "utf8");
    await client.query("BEGIN");
    await client.query('SET LOCAL search_path TO "demo"');
    await client.query(ddl);
    await client.query("COMMIT");
    console.log("• created demo schema tables");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    await client.end();
  }
}

async function main() {
  await ensureSchema();

  const { restoreCatalog, restoreDemoAccounts, topUpHistory } = await import("../../lib/demo/shop");
  const { prisma } = await import("../../lib/prisma");

  await restoreCatalog();
  console.log("• menu + settings restored");
  await restoreDemoAccounts();
  console.log("• demo logins ready (owner / counter / kitchen)");
  const added = await topUpHistory();
  console.log(`• history: ${added} simulated orders added`);

  const [menu, orders, users] = await Promise.all([
    prisma.menuItem.count(),
    prisma.order.count(),
    prisma.user.count(),
  ]);
  console.log(`✓ demo shop: ${menu} menu items, ${orders} orders, ${users} staff profiles`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
