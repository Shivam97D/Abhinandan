// ─── Shared demo shop: catalogue, accounts and self-maintaining history ─────
// Server-only. Used by the demo deployment (NEXT_PUBLIC_DEMO_SHOP=1), whose
// Prisma client points at the `demo` schema, and by scripts/demo/setup-demo-shop.ts.
//
// Everyone who opens the demo shares this one shop, so orders placed by a visitor
// as Customer show up live for whoever is signed in as Owner, POS or Kitchen.
// ensureDemoShop() keeps it presentable without a cron job:
//   • once per business day it restores the sample menu, shop settings and the
//     three demo logins (undoing any edits visitors made the day before)
//   • every few minutes it tops up "served" order history up to now, so the
//     owner dashboard always has a believable today / week / month.

import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase";
import { businessDate, businessDayStart, addDays } from "@/lib/businessDay";
import {
  DEMO_ACCOUNTS,
  DEMO_PASSWORD,
  DEMO_SCHEMA,
  IS_DEMO_SHOP,
  loginEmail,
  rt,
} from "@/lib/demoShop";
import { DEMO_SETTINGS } from "./config";

// ── Sample menu (ids are fixed so the daily restore can upsert them) ────────
type DemoMenuDef = { slug: string; name: string; price: number; category: string; weight: number; available?: boolean };

export const DEMO_MENU: DemoMenuDef[] = [
  // Breakfast
  { slug: "kande-pohe", name: "Kande Pohe", price: 35, category: "Breakfast", weight: 14 },
  { slug: "upma", name: "Upma", price: 30, category: "Breakfast", weight: 7 },
  { slug: "sabudana-khichdi", name: "Sabudana Khichdi", price: 45, category: "Breakfast", weight: 8 },
  { slug: "misal-pav", name: "Misal Pav", price: 60, category: "Breakfast", weight: 13 },
  { slug: "thalipeeth", name: "Thalipeeth", price: 50, category: "Breakfast", weight: 4 },
  // Fried snacks
  { slug: "vada-pav", name: "Vada Pav", price: 20, category: "Fried", weight: 18 },
  { slug: "samosa", name: "Samosa", price: 18, category: "Fried", weight: 12 },
  { slug: "batata-wada", name: "Batata Wada", price: 15, category: "Fried", weight: 8 },
  { slug: "medu-vada", name: "Medu Vada", price: 40, category: "Fried", weight: 7 },
  { slug: "kachori", name: "Kachori", price: 22, category: "Fried", weight: 5 },
  { slug: "kanda-bhaji", name: "Kanda Bhaji", price: 40, category: "Fried", weight: 8 },
  { slug: "masala-fries", name: "Masala Fries", price: 60, category: "Fried", weight: 6 },
  // Rolls
  { slug: "paneer-roll", name: "Paneer Roll", price: 70, category: "Rolls", weight: 6 },
  { slug: "veg-frankie", name: "Veg Frankie", price: 55, category: "Rolls", weight: 6 },
  { slug: "cheese-corn-roll", name: "Cheese Corn Roll", price: 75, category: "Rolls", weight: 4 },
  // Sandwiches
  { slug: "veg-sandwich", name: "Veg Sandwich", price: 40, category: "Sandwiches", weight: 7 },
  { slug: "cheese-sandwich", name: "Cheese Sandwich", price: 55, category: "Sandwiches", weight: 5 },
  { slug: "grilled-masala-sandwich", name: "Grilled Masala Sandwich", price: 70, category: "Sandwiches", weight: 6 },
  // Chinese
  { slug: "veg-hakka-noodles", name: "Veg Hakka Noodles", price: 80, category: "Chinese", weight: 6 },
  { slug: "veg-manchurian", name: "Veg Manchurian", price: 90, category: "Chinese", weight: 5 },
  { slug: "schezwan-fried-rice", name: "Schezwan Fried Rice", price: 85, category: "Chinese", weight: 5 },
  { slug: "spring-roll", name: "Spring Roll", price: 65, category: "Chinese", weight: 4 },
  // Sweets
  { slug: "sheera", name: "Sheera", price: 25, category: "Sweets", weight: 5 },
  { slug: "gulab-jamun", name: "Gulab Jamun", price: 35, category: "Sweets", weight: 5 },
  { slug: "jalebi", name: "Jalebi", price: 40, category: "Sweets", weight: 6 },
  // Beverages
  { slug: "masala-chai", name: "Masala Chai", price: 15, category: "Beverages", weight: 16 },
  { slug: "cutting-chai", name: "Cutting Chai", price: 12, category: "Beverages", weight: 12 },
  { slug: "cold-coffee", name: "Cold Coffee", price: 65, category: "Beverages", weight: 6 },
  { slug: "mango-shake", name: "Mango Shake", price: 70, category: "Beverages", weight: 4 },
  { slug: "sweet-lassi", name: "Sweet Lassi", price: 50, category: "Beverages", weight: 5 },
  { slug: "limbu-sarbat", name: "Limbu Sarbat", price: 25, category: "Beverages", weight: 5 },
  // Meals
  { slug: "pav-bhaji", name: "Pav Bhaji", price: 90, category: "Meals", weight: 9 },
  // One sold-out item so the owner's availability toggle has something to show.
  { slug: "special-misal-thali", name: "Special Misal Thali", price: 120, category: "Meals", weight: 3, available: false },
];

export const demoMenuId = (slug: string) => `demo_${slug.replace(/-/g, "_")}`;
// Served from public/photos/menu/ — deliberately NOT under /menu, which is the
// owner's protected Menu page prefix in middleware.
export const demoImageUrl = (slug: string) => `/photos/menu/${slug}.jpg`;
export const isSampleMenuItem = (id: string) => id.startsWith("demo_");

/** Marks history orders generated by the demo (vs. orders placed by visitors). */
export const SIMULATED_SESSION = "demo-sim";

// ── Small helpers ────────────────────────────────────────────────────────────
const META = `"${DEMO_SCHEMA}"."DemoMeta"`;

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function randInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function weightedPick<T>(items: T[], weight: (t: T) => number): T {
  const total = items.reduce((s, t) => s + weight(t), 0);
  let r = Math.random() * total;
  for (const t of items) {
    r -= weight(t);
    if (r <= 0) return t;
  }
  return items[items.length - 1];
}

/** Atomically claim a DemoMeta key so only one server instance does the work. */
async function claim(key: string, value: string, condition: "value-differs" | { olderThanMs: number }): Promise<boolean> {
  await prisma.$executeRawUnsafe(
    `INSERT INTO ${META} ("key", "value", "updatedAt") VALUES ($1, '', to_timestamp(0)) ON CONFLICT ("key") DO NOTHING`,
    key,
  );
  const where =
    condition === "value-differs"
      ? `"value" <> $2`
      : `"updatedAt" < now() - ($3::int * interval '1 millisecond')`;
  const params: unknown[] = condition === "value-differs" ? [key, value] : [key, value, condition.olderThanMs];
  const rows = await prisma.$queryRawUnsafe<{ key: string }[]>(
    `UPDATE ${META} SET "value" = $2, "updatedAt" = now() WHERE "key" = $1 AND ${where} RETURNING "key"`,
    ...params,
  );
  return rows.length > 0;
}

// ── Restore: settings + menu ─────────────────────────────────────────────────
/** The demo's dine-in tables. "demo_t2" is DEMO_TABLE_ID (login page card). */
export const DEMO_TABLES = Array.from({ length: 6 }, (_, i) => ({
  id: `demo_t${i + 1}`,
  label: `Table ${i + 1}`,
  sortOrder: i + 1,
}));

export async function restoreCatalog(): Promise<void> {
  const settingsData = {
    shopName: DEMO_SETTINGS.shopName,
    location: DEMO_SETTINGS.location,
    phone: DEMO_SETTINGS.phone,
    email: DEMO_SETTINGS.email,
    gstNumber: DEMO_SETTINGS.gstNumber,
    fssaiNumber: DEMO_SETTINGS.fssaiNumber,
    website: DEMO_SETTINGS.website,
    upiId: DEMO_SETTINGS.upiId,
    upiMerchantName: DEMO_SETTINGS.upiMerchantName,
    morningStart: DEMO_SETTINGS.morningStart,
    morningEnd: DEMO_SETTINGS.morningEnd,
    eveningStart: DEMO_SETTINGS.eveningStart,
    eveningEnd: DEMO_SETTINGS.eveningEnd,
    tokenResetTime: DEMO_SETTINGS.tokenResetTime,
    smsOnTokenReady: DEMO_SETTINGS.smsOnTokenReady,
    dailyReportWhatsapp: DEMO_SETTINGS.dailyReportWhatsapp,
    manualUpiConfirm: DEMO_SETTINGS.manualUpiConfirm,
  };
  await prisma.shopSettings.upsert({
    where: { id: "default" },
    update: settingsData,
    create: { id: "default", ...settingsData },
  });

  for (const m of DEMO_MENU) {
    const data = {
      name: m.name,
      price: m.price,
      category: m.category,
      section: "snacks" as const,
      available: m.available ?? true,
      imageUrl: demoImageUrl(m.slug),
    };
    await prisma.menuItem.upsert({
      where: { id: demoMenuId(m.slug) },
      update: data,
      create: { id: demoMenuId(m.slug), ...data },
    });
  }

  // Dine-in tables (fixed ids, so the table QR codes and the login page's
  // "Customer at Table 2" card keep working); visitor-added tables are removed
  // (their orders keep the table name they were placed at).
  for (const t of DEMO_TABLES) {
    await prisma.diningTable.upsert({
      where: { id: t.id },
      update: { label: t.label, sortOrder: t.sortOrder, active: true },
      create: { id: t.id, label: t.label, sortOrder: t.sortOrder, active: true },
    });
  }
  await prisma.diningTable.deleteMany({ where: { id: { notIn: DEMO_TABLES.map((t) => t.id) } } });

  // Items visitors added: drop them if never ordered, otherwise hide them.
  const extras = await prisma.menuItem.findMany({
    where: { NOT: { id: { startsWith: "demo_" } } },
    select: { id: true, _count: { select: { orderItems: true } } },
  });
  for (const x of extras) {
    if (x._count.orderItems === 0) await prisma.menuItem.delete({ where: { id: x.id } });
    else await prisma.menuItem.update({ where: { id: x.id }, data: { available: false } });
  }

  await supabaseAdmin
    .channel(rt("menu"))
    .send({ type: "broadcast", event: "menu_update", payload: { timestamp: new Date().toISOString() } })
    .catch(() => {});
}

// ── Restore: the three public demo logins ────────────────────────────────────
export async function restoreDemoAccounts(): Promise<void> {
  const { data, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const users = data?.users ?? [];

  for (const acc of DEMO_ACCOUNTS) {
    const email = loginEmail(acc.username);
    const app_metadata = { role: acc.role, tenant: "demo" };
    const user_metadata = { name: acc.name, role: acc.role };
    let supabaseId = users.find((u) => u.email === email)?.id ?? null;

    if (supabaseId) {
      const { error: upErr } = await supabaseAdmin.auth.admin.updateUserById(supabaseId, {
        password: DEMO_PASSWORD,
        app_metadata,
        user_metadata,
      });
      if (upErr) throw upErr;
    } else {
      const { data: created, error: crErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: DEMO_PASSWORD,
        email_confirm: true,
        app_metadata,
        user_metadata,
      });
      if (crErr) throw crErr;
      supabaseId = created.user?.id ?? null;
    }
    if (!supabaseId) continue;

    const profile = {
      name: acc.name,
      role: acc.role,
      section: acc.role === "owner" ? null : ("snacks" as const),
      phone: null,
      sessionToken: null,
    };
    await prisma.user.upsert({
      where: { supabaseId },
      update: profile,
      create: { supabaseId, ...profile },
    });
  }
}

// ── History top-up ───────────────────────────────────────────────────────────
// Orders per business day: busier at weekends, steady noise per date so a given
// day always has the same "size" no matter how many top-ups fill it in.
function dailyOrderCount(dateStr: string): number {
  const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
  const noise = (hashString(dateStr) % 1000) / 1000;
  if (dow === 0 || dow === 6) return Math.round(42 + noise * 16);
  if (dow === 5) return Math.round(32 + noise * 12);
  return Math.round(24 + noise * 12);
}

// IST hour → relative footfall (morning breakfast rush, evening snack rush).
const HOUR_WEIGHTS: Record<number, number> = {
  7: 2, 8: 6, 9: 8, 10: 6, 11: 4, 12: 4, 13: 3, 14: 3, 15: 3, 16: 4, 17: 6, 18: 9, 19: 9, 20: 6, 21: 3,
};
const TOTAL_HOUR_WEIGHT = Object.values(HOUR_WEIGHTS).reduce((a, b) => a + b, 0);
const HISTORY_DAYS = 35;

type MenuRow = { id: string; price: number; weight: number };

/** Sample order instants inside [from, to) following the daily/hourly pattern. */
function sampleTimes(from: Date, to: Date, resetTime: string): Date[] {
  const times: Date[] = [];
  const firstDay = businessDate(resetTime, from);
  const lastDay = businessDate(resetTime, new Date(to.getTime() - 1));
  for (let d = firstDay; d <= lastDay; d = addDays(d, 1)) {
    const perDay = dailyOrderCount(d);
    // IST midnight of the calendar date d (hours below are IST wall-clock).
    const istMidnight = businessDayStart(d, "00:00").getTime();
    for (const [hStr, w] of Object.entries(HOUR_WEIGHTS)) {
      const slotStart = istMidnight + Number(hStr) * 3_600_000;
      const slotEnd = slotStart + 3_600_000;
      const a = Math.max(slotStart, from.getTime());
      const b = Math.min(slotEnd, to.getTime());
      if (b <= a) continue;
      const expected = (perDay * w) / TOTAL_HOUR_WEIGHT * ((b - a) / 3_600_000);
      const n = Math.floor(expected) + (Math.random() < expected - Math.floor(expected) ? 1 : 0);
      for (let i = 0; i < n; i++) times.push(new Date(a + Math.random() * (b - a)));
    }
  }
  return times.sort((x, y) => x.getTime() - y.getTime());
}

async function insertSimulatedOrders(times: Date[], menu: MenuRow[], resetTime: string): Promise<number> {
  if (!times.length || !menu.length) return 0;

  // Group by business date so token numbers continue each day's sequence.
  const byDate = new Map<string, Date[]>();
  for (const t of times) {
    const d = businessDate(resetTime, t);
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d)!.push(t);
  }

  let inserted = 0;
  for (const [date, dayTimes] of Array.from(byDate.entries())) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const last = await prisma.token.findFirst({
        where: { date },
        orderBy: { tokenNumber: "desc" },
        select: { tokenNumber: true },
      });
      let tokenNumber = last?.tokenNumber ?? 0;

      const orders: Prisma.OrderCreateManyInput[] = [];
      const items: Prisma.OrderItemCreateManyInput[] = [];
      const tokens: Prisma.TokenCreateManyInput[] = [];

      for (const createdAt of dayTimes) {
        tokenNumber++;
        const orderId = randomUUID();
        const lineCount = Math.random() < 0.45 ? 1 : Math.random() < 0.7 ? 2 : randInt(3, 4);
        const used = new Set<string>();
        let total = 0;
        for (let k = 0; k < lineCount; k++) {
          const m = weightedPick(menu, (x) => (used.has(x.id) ? 0.0001 : x.weight));
          if (used.has(m.id)) continue;
          used.add(m.id);
          const qty = Math.random() < 0.7 ? 1 : randInt(2, 3);
          total += qty * m.price;
          items.push({ id: randomUUID(), orderId, menuItemId: m.id, qty, price: m.price });
        }
        const served = new Date(createdAt.getTime() + randInt(6, 15) * 60_000);
        // About a third of customer QR orders come from a table.
        const source = Math.random() < 0.55 ? "counter" : "customer";
        const table = source === "customer" && Math.random() < 0.35 ? DEMO_TABLES[randInt(0, DEMO_TABLES.length - 1)] : null;
        orders.push({
          id: orderId,
          source,
          tableId: table?.id ?? null,
          tableLabel: table?.label ?? null,
          status: "confirmed",
          total,
          paymentMethod: Math.random() < 0.58 ? "upi" : "cash",
          mobile: null,
          tokenNumber,
          sessionId: SIMULATED_SESSION,
          createdAt,
        });
        tokens.push({
          id: randomUUID(),
          orderId,
          tokenNumber,
          date,
          status: "served",
          createdAt,
          updatedAt: served,
        });
      }

      try {
        await prisma.$transaction([
          prisma.order.createMany({ data: orders }),
          prisma.orderItem.createMany({ data: items }),
          prisma.token.createMany({ data: tokens }),
        ]);
        inserted += dayTimes.length;
        break;
      } catch (e) {
        // A visitor took the same token number at the same instant — retry.
        if (attempt === 2) throw e;
      }
    }
  }
  return inserted;
}

/** Generate served history from the last simulated order (or 35 days ago) up to a few minutes ago. */
export async function topUpHistory(): Promise<number> {
  const settings = await prisma.shopSettings.findUnique({ where: { id: "default" }, select: { tokenResetTime: true } });
  const resetTime = settings?.tokenResetTime ?? "07:00";

  const now = Date.now();
  const to = new Date(now - 5 * 60_000);
  const earliest = businessDayStart(addDays(businessDate(resetTime), -HISTORY_DAYS), resetTime);
  const lastSim = await prisma.order.findFirst({
    where: { sessionId: SIMULATED_SESSION },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  const from = lastSim && lastSim.createdAt > earliest ? new Date(lastSim.createdAt.getTime() + 1) : earliest;
  if (to.getTime() - from.getTime() < 60_000) return 0;

  const rows = await prisma.menuItem.findMany({
    where: { id: { startsWith: "demo_" }, available: true },
    select: { id: true, price: true },
  });
  const weightById = new Map(DEMO_MENU.map((m) => [demoMenuId(m.slug), m.weight]));
  const menu: MenuRow[] = rows.map((r) => ({ id: r.id, price: r.price, weight: weightById.get(r.id) ?? 3 }));

  return insertSimulatedOrders(sampleTimes(from, to, resetTime), menu, resetTime);
}

// ── Entry point ─────────────────────────────────────────────────────────────
let lastEnsureAt = 0;
const ENSURE_EVERY_MS = 2 * 60_000;

/**
 * Keep the shared demo shop healthy. Cheap to call often: throttled per server
 * instance and claimed atomically in the DB so concurrent instances never
 * duplicate work. Never throws — the demo must not break a page.
 */
export async function ensureDemoShop(opts: { force?: boolean } = {}): Promise<void> {
  if (!IS_DEMO_SHOP) return;
  if (!opts.force && Date.now() - lastEnsureAt < ENSURE_EVERY_MS) return;
  lastEnsureAt = Date.now();

  try {
    const settings = await prisma.shopSettings.findUnique({ where: { id: "default" }, select: { tokenResetTime: true } });
    const today = businessDate(settings?.tokenResetTime ?? "07:00");

    if (opts.force || (await claim("daily-restore", today, "value-differs"))) {
      await restoreCatalog();
      await restoreDemoAccounts();
    }
    if (opts.force || (await claim("history-topup", new Date().toISOString(), { olderThanMs: ENSURE_EVERY_MS }))) {
      await topUpHistory();
    }
  } catch (e) {
    console.error("[demo] ensureDemoShop failed:", e);
  }
}

let lastRepairAt = 0;

/** Re-apply the demo logins' passwords/roles (a visitor may have changed a password). */
export async function repairDemoAccounts(): Promise<boolean> {
  if (!IS_DEMO_SHOP) return false;
  if (Date.now() - lastRepairAt < 15_000) return true;
  lastRepairAt = Date.now();
  try {
    await restoreDemoAccounts();
    return true;
  } catch (e) {
    console.error("[demo] repairDemoAccounts failed:", e);
    return false;
  }
}
