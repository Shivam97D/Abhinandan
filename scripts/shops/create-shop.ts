// ─── Create (or top up) a shop ───────────────────────────────────────────────
// Adds a new shop to the shared console: its own Postgres schema with every app
// table, the registry row that maps /?shop=<slug> to it, its settings, dining
// tables, menu and staff logins. Safe to re-run: it only ADDS what is missing
// and never overwrites what the owner has changed since (settings, prices,
// photos, availability, passwords), unless asked to with a flag.
//
//   npx tsx scripts/shops/create-shop.ts --data scripts/shops/data/<slug>.json \
//     --out /path/outside/the/repo/<slug>-logins.json [--reset-passwords] [--dry-run]
//
// --out receives the passwords of accounts created (or reset) by this run; they
// are never printed and must never be committed. Data file: see data/swarajya.json.
import fs from "node:fs";
import path from "node:path";
import { arg, directPool, flag, loadEnv, makePassword, syncSchema } from "./lib";

type StaffSpec = { username: string; name: string; role: "owner" | "section_manager" | "snacks_staff" };
type MenuSpec = {
  category: string;
  name: string;
  localName?: string;
  description?: string;
  price: number;
  available?: boolean;
};
type ShopSpec = {
  slug: string;
  name: string;
  localName?: string;
  tagline?: string;
  settings: Record<string, string | number | boolean>;
  tables: string[];
  staff: StaffSpec[];
  menu: MenuSpec[];
};

const ROLES = new Set(["owner", "section_manager", "snacks_staff"]);

function validate(spec: ShopSpec): void {
  if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(spec.slug)) throw new Error(`Bad slug "${spec.slug}"`);
  if (spec.slug === "nyahari" || spec.slug === "demo") throw new Error(`"${spec.slug}" is reserved`);
  if (!spec.name?.trim()) throw new Error("name is required");
  const names = new Set<string>();
  for (const m of spec.menu) {
    if (!m.name?.trim() || !m.category?.trim()) throw new Error(`Menu item needs name + category: ${JSON.stringify(m)}`);
    if (!(typeof m.price === "number" && m.price >= 0)) throw new Error(`Bad price for ${m.name}`);
    if (m.price === 0 && m.available !== false) throw new Error(`${m.name} has no price: mark it "available": false`);
    if (names.has(m.name)) throw new Error(`Duplicate menu item ${m.name}`);
    names.add(m.name);
  }
  for (const s of spec.staff) {
    if (!/^[a-z0-9][a-z0-9._]{2,30}$/.test(s.username)) throw new Error(`Bad username ${s.username}`);
    if (!ROLES.has(s.role)) throw new Error(`Bad role for ${s.username}`);
  }
  if (!spec.staff.some((s) => s.role === "owner")) throw new Error("A shop needs an owner login");
}

async function main() {
  loadEnv();
  const dataPath = arg("data");
  const outPath = arg("out");
  const dryRun = flag("dry-run");
  const resetPasswords = flag("reset-passwords");
  if (!dataPath) throw new Error("--data <file.json> is required");
  const spec = JSON.parse(fs.readFileSync(path.resolve(dataPath), "utf8")) as ShopSpec;
  validate(spec);
  if (!dryRun && !outPath) throw new Error("--out <file> is required (passwords go there, never to the console)");
  if (outPath && path.resolve(outPath).startsWith(process.cwd() + path.sep)) {
    throw new Error("--out must be outside the app folder, so passwords can never be committed");
  }

  const { schemaForSlug } = await import("../../lib/shops");
  const { prismaForSchema } = await import("../../lib/prisma");
  const { supabaseAdmin } = await import("../../lib/supabase");
  const { loginEmail } = await import("../../lib/demoShop");
  const schema = schemaForSlug(spec.slug);
  const pool = directPool();

  try {
    // 1 ─ Schema + every table (RLS on), then the registry row.
    const { sql } = await syncSchema(pool, schema, !dryRun);
    console.log(`• schema ${schema}: ${sql ? `${(sql.match(/CREATE TABLE/g) || []).length} table(s) created/updated` : "already up to date"}`);
    if (dryRun) {
      console.log("Dry run: nothing written.");
      return;
    }
    await pool.query(
      `INSERT INTO "platform"."Shop" ("slug", "name", "localName", "tagline", "schemaName")
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT ("slug") DO UPDATE SET "name" = EXCLUDED."name", "localName" = EXCLUDED."localName", "tagline" = EXCLUDED."tagline"`,
      [spec.slug, spec.name, spec.localName ?? null, spec.tagline ?? null, schema],
    );
    const reg = await pool.query(`SELECT "schemaName" FROM "platform"."Shop" WHERE slug = $1`, [spec.slug]);
    if (reg.rows[0]?.schemaName !== schema) throw new Error(`Registry maps ${spec.slug} to ${reg.rows[0]?.schemaName}, expected ${schema}`);
    console.log(`• registry: ${spec.slug} → ${schema}`);

    const db = prismaForSchema(schema);

    // 2 ─ Settings: created once; afterwards the owner's Settings page owns them.
    const existingSettings = await db.shopSettings.findUnique({ where: { id: "default" } });
    if (!existingSettings) {
      await db.shopSettings.create({ data: { id: "default", ...spec.settings } });
      console.log("• settings created");
    } else console.log("• settings kept (already set by the shop)");

    // 3 ─ Tables: only when the shop has none yet.
    const tableCount = await db.diningTable.count();
    if (tableCount === 0) {
      await db.diningTable.createMany({ data: spec.tables.map((label, i) => ({ label, sortOrder: i + 1 })) });
      console.log(`• ${spec.tables.length} tables created`);
    } else console.log(`• tables kept (${tableCount} already)`);

    // 4 ─ Menu: add missing items by name; never touch existing ones.
    const have = new Set((await db.menuItem.findMany({ select: { name: true } })).map((m) => m.name));
    const missing = spec.menu.filter((m) => !have.has(m.name));
    if (missing.length) {
      await db.menuItem.createMany({
        data: missing.map((m) => ({
          section: "snacks" as const,
          name: m.name,
          localName: m.localName ?? null,
          description: m.description ?? null,
          price: m.price,
          category: m.category,
          available: m.available ?? true,
        })),
      });
    }
    console.log(`• menu: ${missing.length} added, ${spec.menu.length - missing.length} already there`);

    // 5 ─ Staff logins (Supabase Auth) + their profile rows in this shop's schema.
    const { data: list, error: listErr } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    if (listErr) throw listErr;
    const creds: { username: string; role: string; name: string; password: string }[] = [];
    for (const s of spec.staff) {
      const email = loginEmail(s.username);
      const app_metadata = { role: s.role, tenant: "live", shop: spec.slug };
      const user_metadata = { name: s.name, role: s.role };
      const found = list.users.find((u) => u.email === email);
      let supabaseId: string;
      if (found) {
        const owner = (found.app_metadata as { shop?: string; tenant?: string }) ?? {};
        if (owner.tenant !== "live" || owner.shop !== spec.slug) {
          throw new Error(`Username "${s.username}" already belongs to another shop — pick another username`);
        }
        supabaseId = found.id;
        if (resetPasswords) {
          const password = makePassword(cap(spec.slug));
          const { error } = await supabaseAdmin.auth.admin.updateUserById(found.id, { password, app_metadata, user_metadata });
          if (error) throw error;
          creds.push({ username: s.username, role: s.role, name: s.name, password });
          console.log(`• login ${s.username}: password reset`);
        } else console.log(`• login ${s.username}: exists (password unchanged)`);
      } else {
        const password = makePassword(cap(spec.slug));
        const { data, error } = await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          app_metadata,
          user_metadata,
        });
        if (error || !data.user) throw error ?? new Error(`Could not create ${s.username}`);
        supabaseId = data.user.id;
        creds.push({ username: s.username, role: s.role, name: s.name, password });
        console.log(`• login ${s.username}: created`);
      }
      const profile = { name: s.name, role: s.role, section: s.role === "owner" ? null : ("snacks" as const) };
      await db.user.upsert({ where: { supabaseId }, update: profile, create: { supabaseId, ...profile } });
    }

    if (creds.length && outPath) {
      const prev = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf8")) : {};
      const byUser = Object.fromEntries((prev.logins ?? []).map((c: { username: string }) => [c.username, c]));
      for (const c of creds) byUser[c.username] = c;
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(
        outPath,
        JSON.stringify({ shop: spec.slug, name: spec.name, updatedAt: new Date().toISOString(), logins: Object.values(byUser) }, null, 2),
        { mode: 0o600 },
      );
      console.log(`• ${creds.length} password(s) written to ${outPath}`);
    }
    console.log(`Done: ${spec.name} is ready.`);
  } finally {
    await pool.end().catch(() => {});
  }
}

function cap(slug: string): string {
  const word = slug.split("-")[0];
  return word.charAt(0).toUpperCase() + word.slice(1);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("create-shop failed:", e instanceof Error ? e.message : e);
    process.exit(1);
  });
