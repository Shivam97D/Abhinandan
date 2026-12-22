// SUPERSEDED (2026-12-22): the demo is now a real shared shop (lib/demo/shop.ts on
// its own deployment). Nothing imports this in-browser mock any more.
// ─── In-memory demo dataset + store ──────────────────────────────────────────
// A self-contained, mutable dataset that mirrors the real Prisma models closely
// enough for every screen to render. Generated once per page load. Nothing here
// ever touches the network; the demo API handler reads/writes this store.

import { DEMO_SETTINGS } from "./config";
import {
  businessDate,
  businessDayStart,
  addDays,
  istHour,
  weekdayName,
} from "@/lib/businessDay";

// ── Types (subset of Prisma models actually consumed by the UI) ──────────────
export type DemoMenuItem = {
  id: string;
  section: "snacks";
  name: string;
  price: number;
  category: string;
  available: boolean;
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type DemoOrder = {
  id: string;
  source: "counter" | "customer";
  status: "pending" | "confirmed" | "cancelled";
  total: number;
  paymentMethod: string | null;
  mobile: string | null;
  tokenNumber: number | null;
  sessionId: string | null;
  createdAt: string;
};

export type DemoOrderItem = {
  id: string;
  orderId: string;
  menuItemId: string;
  qty: number;
  price: number;
};

export type DemoTokenStatus =
  | "awaiting_payment"
  | "pending"
  | "preparing"
  | "ready"
  | "served";

export type DemoToken = {
  id: string;
  orderId: string;
  tokenNumber: number;
  date: string;
  status: DemoTokenStatus;
  createdAt: string;
  updatedAt: string;
};

// ── Expanded demo menu (snacks-only, many categories → richer showcase) ──────
const NOW_ISO = new Date().toISOString();
const M = (
  id: string,
  name: string,
  price: number,
  category: string,
  available = true
): DemoMenuItem => ({
  id,
  section: "snacks",
  name,
  price,
  category,
  available,
  imageUrl: null,
  createdAt: NOW_ISO,
  updatedAt: NOW_ISO,
});

const DEMO_MENU: DemoMenuItem[] = [
  // Breakfast
  M("m_pohe", "Kande Pohe", 35, "Breakfast"),
  M("m_upma", "Upma", 30, "Breakfast"),
  M("m_sabudana", "Sabudana Khichdi", 45, "Breakfast"),
  M("m_misal", "Misal Pav", 60, "Breakfast"),
  M("m_thalipeeth", "Thalipeeth", 50, "Breakfast"),
  // Fried snacks
  M("m_samosa", "Samosa", 18, "Fried"),
  M("m_vadapav", "Vada Pav", 20, "Fried"),
  M("m_batatawada", "Batata Wada", 15, "Fried"),
  M("m_kachori", "Kachori", 22, "Fried"),
  M("m_bhaji", "Kanda Bhaji", 40, "Fried"),
  M("m_frenchfries", "Masala Fries", 60, "Fried"),
  // Rolls & wraps
  M("m_paneerroll", "Paneer Roll", 70, "Rolls"),
  M("m_vegroll", "Veg Frankie", 55, "Rolls"),
  M("m_cheesecorn", "Cheese Corn Roll", 75, "Rolls"),
  // Sandwiches
  M("m_vegsand", "Veg Sandwich", 40, "Sandwiches"),
  M("m_cheesesand", "Cheese Sandwich", 55, "Sandwiches"),
  M("m_grilledsand", "Grilled Masala Sandwich", 70, "Sandwiches"),
  // Chinese
  M("m_vegnoodles", "Veg Hakka Noodles", 80, "Chinese"),
  M("m_manchurian", "Veg Manchurian", 90, "Chinese"),
  M("m_friedrice", "Schezwan Fried Rice", 85, "Chinese"),
  M("m_springroll", "Spring Roll", 65, "Chinese"),
  // Sweets
  M("m_sheera", "Sheera", 25, "Sweets"),
  M("m_gulabjamun", "Gulab Jamun", 35, "Sweets"),
  M("m_jalebi", "Jalebi", 40, "Sweets"),
  // Beverages
  M("m_masalachai", "Masala Chai", 15, "Beverages"),
  M("m_cutting", "Cutting Chai", 12, "Beverages"),
  M("m_coldcoffee", "Cold Coffee", 65, "Beverages"),
  M("m_mangoshake", "Mango Shake", 70, "Beverages"),
  M("m_lassi", "Sweet Lassi", 50, "Beverages"),
  M("m_limbupani", "Limbu Sarbat", 25, "Beverages"),
  // Thali / meals
  M("m_missal_thali", "Special Misal Thali", 120, "Thali"),
  M("m_snack_combo", "Evening Snack Combo", 99, "Thali", false), // one "out of stock" for realism
];

// ── Demo staff (matches GET /api/staff shape) ────────────────────────────────
const DEMO_STAFF = [
  { id: "u_owner", role: "owner", name: "Suresh Patil", phone: "+91 90000 00001", supabaseId: "sb_owner", sessionToken: null, section: null, createdAt: addDays(businessDate("07:00"), -400) + "T00:00:00.000Z", _count: { teaEntries: 0 }, email: "owner@demo.nyahari.app" },
  { id: "u_manager", role: "section_manager", name: "Sunita Kulkarni", phone: "+91 90000 00002", supabaseId: "sb_manager", sessionToken: null, section: "snacks", createdAt: addDays(businessDate("07:00"), -320) + "T00:00:00.000Z", _count: { teaEntries: 0 }, email: "manager@demo.nyahari.app" },
  { id: "u_snacks1", role: "snacks_staff", name: "Ramesh Jadhav", phone: "+91 90000 00003", supabaseId: "sb_snacks1", sessionToken: null, section: "snacks", createdAt: addDays(businessDate("07:00"), -210) + "T00:00:00.000Z", _count: { teaEntries: 0 }, email: "snacks@demo.nyahari.app" },
  { id: "u_snacks2", role: "snacks_staff", name: "Priya Deshmukh", phone: "+91 90000 00004", supabaseId: "sb_snacks2", sessionToken: null, section: "snacks", createdAt: addDays(businessDate("07:00"), -90) + "T00:00:00.000Z", _count: { teaEntries: 0 }, email: "counter@demo.nyahari.app" },
];

const DEMO_PENDING = [
  { supabaseId: "sb_pending1", email: "amit.new@demo.nyahari.app", name: "Amit Shinde", role: "pending", createdAt: addDays(businessDate("07:00"), -2) + "T09:12:00.000Z" },
];

// ── Random helpers (same spirit as scripts/seed-demo-data.mjs) ───────────────
function rand(min: number, max: number) {
  return Math.random() * (max - min) + min;
}
function randInt(min: number, max: number) {
  return Math.floor(rand(min, max + 1));
}
function weightedPick<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}
let _seq = 0;
function uid(prefix: string) {
  _seq++;
  return `${prefix}_${Date.now().toString(36)}${_seq}${Math.random().toString(36).slice(2, 8)}`;
}

const HISTORY_DAYS = 35;
const HOUR_WEIGHTS: Record<number, number> = { 7: 2, 8: 6, 9: 8, 10: 6, 11: 4, 12: 4, 13: 3, 14: 3, 15: 3, 16: 4, 17: 6, 18: 9, 19: 9, 20: 6, 21: 3 };
const HOURS = Object.keys(HOUR_WEIGHTS).map(Number);
const HOUR_W = HOURS.map((h) => HOUR_WEIGHTS[h]);

// ── The store ────────────────────────────────────────────────────────────────
type Store = {
  settings: typeof DEMO_SETTINGS;
  menu: DemoMenuItem[];
  orders: DemoOrder[];
  orderItems: DemoOrderItem[];
  tokens: DemoToken[];
  staff: typeof DEMO_STAFF;
  pending: typeof DEMO_PENDING;
};

let store: Store | null = null;

function generate(): Store {
  const settings = { ...DEMO_SETTINGS };
  const menu = DEMO_MENU.map((m) => ({ ...m }));
  const available = menu.filter((m) => m.available);
  // Popularity weights: earlier items more popular.
  const weights = available.map((_, i) => Math.max(3, available.length * 3 - i * 3));

  const now = new Date();
  const resetTime = settings.tokenResetTime;
  const today = businessDate(resetTime, now);

  const orders: DemoOrder[] = [];
  const orderItems: DemoOrderItem[] = [];
  const tokens: DemoToken[] = [];

  for (let dayOffset = HISTORY_DAYS; dayOffset >= 0; dayOffset--) {
    const dateStr = addDays(today, -dayOffset);
    const isToday = dayOffset === 0;
    const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay();

    let baseCount: number;
    if (dow === 0 || dow === 6) baseCount = randInt(35, 55);
    else if (dow === 5) baseCount = randInt(28, 42);
    else baseCount = randInt(18, 32);

    const trend = 0.82 + 0.36 * ((HISTORY_DAYS - dayOffset) / HISTORY_DAYS);
    let count = Math.round(baseCount * trend);
    if (isToday) count = Math.round(count * rand(0.4, 0.6));

    const dayStartUtc = businessDayStart(dateStr, resetTime);
    const resetMin = parseInt(resetTime.split(":")[0], 10) * 60 + parseInt(resetTime.split(":")[1], 10);

    const times: Date[] = [];
    for (let i = 0; i < count; i++) {
      const h = weightedPick(HOURS, HOUR_W);
      const minute = randInt(0, 59);
      const minutesSinceStart = ((h * 60 + minute) - resetMin + 1440) % 1440;
      const t = new Date(dayStartUtc.getTime() + minutesSinceStart * 60000);
      if (t.getTime() > now.getTime()) continue;
      times.push(t);
    }
    times.sort((a, b) => a.getTime() - b.getTime());

    let tokenNumber = 0;
    for (const createdAt of times) {
      tokenNumber++;
      const nItems = randInt(1, 4);
      const chosen: { menuItemId: string; qty: number; price: number }[] = [];
      const used = new Set<string>();
      for (let k = 0; k < nItems; k++) {
        let item: DemoMenuItem, attempts = 0;
        do { item = weightedPick(available, weights); attempts++; } while (used.has(item.id) && attempts < 10);
        used.add(item.id);
        chosen.push({ menuItemId: item.id, qty: randInt(1, 3), price: item.price });
      }
      const total = chosen.reduce((s, i) => s + i.qty * i.price, 0);
      const source: DemoOrder["source"] = Math.random() < 0.55 ? "counter" : "customer";
      const paymentMethod = Math.random() < 0.58 ? "upi" : "cash";

      const ageMin = (now.getTime() - createdAt.getTime()) / 60000;
      let tokenStatus: DemoTokenStatus = "served";
      if (isToday) {
        if (ageMin > 25) {
          const r = Math.random();
          tokenStatus = r < 0.88 ? "served" : r < 0.95 ? "ready" : "preparing";
        } else {
          const r = Math.random();
          tokenStatus = r < 0.3 ? "served" : r < 0.55 ? "ready" : r < 0.85 ? "preparing" : "pending";
        }
      }

      const orderId = uid("ord");
      orders.push({
        id: orderId,
        source,
        status: "confirmed",
        total,
        paymentMethod,
        mobile: Math.random() < 0.25 ? `9${randInt(100000000, 999999999)}` : null,
        tokenNumber,
        sessionId: null,
        createdAt: createdAt.toISOString(),
      });
      for (const it of chosen) {
        orderItems.push({ id: uid("oi"), orderId, menuItemId: it.menuItemId, qty: it.qty, price: it.price });
      }
      tokens.push({
        id: uid("tok"),
        orderId,
        tokenNumber,
        date: dateStr,
        status: tokenStatus,
        createdAt: createdAt.toISOString(),
        updatedAt: createdAt.toISOString(),
      });
    }
  }

  // A couple of live "awaiting payment" tickets so the counter shows action.
  {
    const dateStr = today;
    const maxToday = tokens.filter((t) => t.date === dateStr).reduce((m, t) => Math.max(m, t.tokenNumber), 0);
    const mk = (offsetMin: number, pm: string, num: number) => {
      const createdAt = new Date(now.getTime() - offsetMin * 60000);
      const item = available[randInt(0, 5)];
      const qty = randInt(1, 3);
      const total = item.price * qty;
      const orderId = uid("ord");
      orders.push({ id: orderId, source: "customer", status: "pending", total, paymentMethod: pm, mobile: `9${randInt(100000000, 999999999)}`, tokenNumber: num, sessionId: null, createdAt: createdAt.toISOString() });
      orderItems.push({ id: uid("oi"), orderId, menuItemId: item.id, qty, price: item.price });
      tokens.push({ id: uid("tok"), orderId, tokenNumber: num, date: dateStr, status: "awaiting_payment", createdAt: createdAt.toISOString(), updatedAt: createdAt.toISOString() });
    };
    mk(3, "upi", maxToday + 1);
    mk(1, "cash", maxToday + 2);
  }

  return { settings, menu, orders, orderItems, tokens, staff: DEMO_STAFF.map((s) => ({ ...s })), pending: DEMO_PENDING.map((p) => ({ ...p })) };
}

export function getStore(): Store {
  if (!store) store = generate();
  return store;
}

// ── Nested view builders (mirror the Prisma include chains) ──────────────────
function menuById(s: Store, id: string) {
  return s.menu.find((m) => m.id === id) || null;
}

export function nestOrder(s: Store, order: DemoOrder) {
  const items = s.orderItems
    .filter((oi) => oi.orderId === order.id)
    .map((oi) => ({ ...oi, menuItem: menuById(s, oi.menuItemId) }));
  const token = s.tokens.find((t) => t.orderId === order.id) || null;
  return { ...order, items, token, payment: null };
}

export function nestToken(s: Store, token: DemoToken) {
  const order = s.orders.find((o) => o.id === token.orderId);
  const items = order
    ? s.orderItems.filter((oi) => oi.orderId === order.id).map((oi) => ({ ...oi, menuItem: menuById(s, oi.menuItemId) }))
    : [];
  return { ...token, order: order ? { ...order, items } : null };
}

// ── Mutations ────────────────────────────────────────────────────────────────
export function placeOrder(input: {
  items: { id: string; qty: number }[];
  paymentMethod?: string;
  mobile?: string | null;
  source: "counter" | "customer";
  sessionId?: string | null;
}) {
  const s = getStore();
  const resetTime = s.settings.tokenResetTime;
  const today = businessDate(resetTime);

  const chosen = input.items
    .map((i) => {
      const m = menuById(s, i.id);
      if (!m || !m.available) return null;
      const qty = Math.max(1, Math.min(99, Math.floor(i.qty)));
      return { menuItemId: m.id, qty, price: m.price };
    })
    .filter(Boolean) as { menuItemId: string; qty: number; price: number }[];
  if (!chosen.length) return { error: "No valid items" as const };

  const total = chosen.reduce((sum, i) => sum + i.qty * i.price, 0);

  // Payment/token-status rules replicated from the real order routes.
  let storedPM: string | null = input.paymentMethod ?? "cash";
  let tokenStatus: DemoTokenStatus = "pending";
  const pm = input.paymentMethod;
  if (input.source === "counter") {
    if (pm === "counter_upi_pending") { storedPM = "upi"; tokenStatus = "awaiting_payment"; }
    else if (pm === "counter_pending") { storedPM = null; tokenStatus = "awaiting_payment"; }
    else { storedPM = pm ?? "cash"; tokenStatus = "pending"; }
  } else {
    if (pm === "counter_pending") { storedPM = null; tokenStatus = "awaiting_payment"; }
    else if (pm === "upi" && s.settings.manualUpiConfirm) { storedPM = "upi"; tokenStatus = "awaiting_payment"; }
    else { storedPM = pm ?? "cash"; tokenStatus = "pending"; }
  }

  const tokenNumber = s.tokens.filter((t) => t.date === today).reduce((m, t) => Math.max(m, t.tokenNumber), 0) + 1;
  const nowIso = new Date().toISOString();
  const orderId = uid("ord");
  const order: DemoOrder = {
    id: orderId,
    source: input.source,
    status: tokenStatus === "awaiting_payment" ? "pending" : "confirmed",
    total,
    paymentMethod: storedPM,
    mobile: input.mobile ?? null,
    tokenNumber,
    sessionId: input.sessionId ?? null,
    createdAt: nowIso,
  };
  s.orders.push(order);
  for (const it of chosen) s.orderItems.push({ id: uid("oi"), orderId, menuItemId: it.menuItemId, qty: it.qty, price: it.price });
  const token: DemoToken = { id: uid("tok"), orderId, tokenNumber, date: today, status: tokenStatus, createdAt: nowIso, updatedAt: nowIso };
  s.tokens.push(token);

  return { order: { id: orderId, tokenNumber, tokenId: token.id, total, status: order.status, tokenStatus } };
}

export function patchToken(input: {
  tokenId: string;
  status?: DemoTokenStatus;
  confirmedPaymentMethod?: string;
  orderAction?: "unconfirm" | "restore";
}) {
  const s = getStore();
  const token = s.tokens.find((t) => t.id === input.tokenId);
  if (!token) return { error: "Token not found" as const, notFound: true };
  const order = s.orders.find((o) => o.id === token.orderId);

  if (input.orderAction === "unconfirm") {
    if (order) order.status = "cancelled";
    return { success: true };
  }
  if (input.orderAction === "restore") {
    if (order) order.status = "pending";
    return { success: true };
  }

  const valid: DemoTokenStatus[] = ["awaiting_payment", "pending", "preparing", "ready", "served"];
  if (!input.status || !valid.includes(input.status)) return { error: "Invalid status" as const };
  token.status = input.status;
  token.updatedAt = new Date().toISOString();
  if (input.confirmedPaymentMethod && input.status === "pending" && order) {
    order.status = "confirmed";
    order.paymentMethod = input.confirmedPaymentMethod;
  }
  return { success: true, token: { ...token } };
}

export function menuCreate(body: { name: string; price: number; category: string; section?: string; imageUrl?: string | null }) {
  const s = getStore();
  const item: DemoMenuItem = {
    id: uid("m"),
    section: "snacks",
    name: body.name,
    price: Number(body.price),
    category: body.category,
    available: true,
    imageUrl: body.imageUrl ?? null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  s.menu.push(item);
  return { item };
}

export function menuUpdate(body: { id: string; available?: boolean; price?: number; name?: string; category?: string; imageUrl?: string | null }) {
  const s = getStore();
  const item = s.menu.find((m) => m.id === body.id);
  if (!item) return { error: "Not found" as const };
  if (body.available !== undefined) item.available = body.available;
  if (body.price !== undefined) item.price = Number(body.price);
  if (body.name !== undefined) item.name = body.name;
  if (body.category !== undefined) item.category = body.category;
  if (body.imageUrl !== undefined) item.imageUrl = body.imageUrl;
  item.updatedAt = new Date().toISOString();
  return { success: true, item };
}

export function menuDelete(id: string) {
  const s = getStore();
  s.menu = s.menu.filter((m) => m.id !== id);
  return { success: true };
}

export function settingsPut(patch: Record<string, unknown>) {
  const s = getStore();
  const keys = ["shopName", "location", "phone", "email", "gstNumber", "fssaiNumber", "website", "upiId", "upiMerchantName", "morningStart", "morningEnd", "eveningStart", "eveningEnd", "tokenResetTime", "smsOnTokenReady", "dailyReportWhatsapp", "manualUpiConfirm"];
  for (const k of keys) if (k in patch) (s.settings as Record<string, unknown>)[k] = patch[k];
  s.settings.updatedAt = new Date().toISOString();
  return { settings: s.settings };
}

// Re-export helpers used by the analytics computation.
export { istHour, weekdayName, businessDate, addDays };
