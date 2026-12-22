// SUPERSEDED (2026-12-22): the demo is now a real shared shop (lib/demo/shop.ts on
// its own deployment). Nothing imports this in-browser mock any more.
// ─── Demo API handler ────────────────────────────────────────────────────────
// Answers every /api/* request from the in-memory demo store, matching the real
// route response shapes. Returns a Response, or null when the path isn't an API
// route we handle (the caller then lets the real fetch proceed — used for
// _next assets, RSC payloads, images, etc.).

import { DEMO_USER } from "./config";
import {
  getStore,
  nestOrder,
  nestToken,
  placeOrder,
  patchToken,
  menuCreate,
  menuUpdate,
  menuDelete,
  settingsPut,
  businessDate,
  addDays,
  istHour,
  weekdayName,
  type DemoOrder,
  type DemoTokenStatus,
} from "./dataset";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

function hourLabel(h: number): string {
  const ap = h < 12 ? "AM" : "PM";
  const hr = ((h + 11) % 12) + 1;
  return `${hr}${ap}`;
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

function itemsSummary(orderId: string, joiner: string): string {
  const s = getStore();
  return s.orderItems
    .filter((oi) => oi.orderId === orderId)
    .map((oi) => `${s.menu.find((m) => m.id === oi.menuItemId)?.name ?? "Item"} ×${oi.qty}`)
    .join(joiner);
}

function inr(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function computeAnalytics(period: string): Response {
  const s = getStore();
  const reset = s.settings.tokenResetTime;
  const today = businessDate(reset);
  const p = (period || "today").toLowerCase();

  // Build the set of business dates in range.
  let dates: string[];
  if (p === "week") {
    dates = Array.from({ length: 7 }, (_, i) => addDays(today, -(6 - i)));
  } else if (p === "month") {
    const monthStart = `${today.slice(0, 7)}-01`;
    dates = [];
    let d = monthStart;
    while (d <= today) { dates.push(d); d = addDays(d, 1); }
  } else {
    dates = [today];
  }
  const dateSet = new Set(dates);

  const bdate = (o: DemoOrder) => businessDate(reset, new Date(o.createdAt));
  const inRange = s.orders.filter((o) => o.status !== "cancelled" && dateSet.has(bdate(o)));

  const totalRevenue = Math.round(inRange.reduce((sum, o) => sum + o.total, 0));
  const orderCount = inRange.length;
  const avgOrder = orderCount ? Math.round(totalRevenue / orderCount) : 0;

  // Payment split
  const paymentSplit: Record<string, number> = {};
  for (const o of inRange) {
    const key = o.paymentMethod || "pending";
    paymentSplit[key] = (paymentSplit[key] || 0) + o.total;
  }
  for (const k of Object.keys(paymentSplit)) paymentSplit[k] = Math.round(paymentSplit[k]);

  // Top items
  const rangeOrderIds = new Set(inRange.map((o) => o.id));
  const itemAgg = new Map<string, { id: string; name: string; qty: number; revenue: number }>();
  for (const oi of s.orderItems) {
    if (!rangeOrderIds.has(oi.orderId)) continue;
    const m = s.menu.find((mm) => mm.id === oi.menuItemId);
    const key = oi.menuItemId;
    const cur = itemAgg.get(key) || { id: key, name: m?.name ?? "Item", qty: 0, revenue: 0 };
    cur.qty += oi.qty;
    cur.revenue += oi.qty * oi.price;
    itemAgg.set(key, cur);
  }
  const topItems = Array.from(itemAgg.values())
    .map((t) => ({ ...t, revenue: Math.round(t.revenue) }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  // Hourly (7..22)
  const hourCounts: Record<number, number> = {};
  for (const o of inRange) {
    const h = istHour(new Date(o.createdAt));
    hourCounts[h] = (hourCounts[h] || 0) + 1;
  }
  const hourlyData = [];
  for (let h = 7; h <= 22; h++) hourlyData.push({ hour: hourLabel(h), orders: hourCounts[h] || 0 });

  let peakHour = "—";
  let peakHourCount = 0;
  for (let h = 7; h <= 22; h++) {
    if ((hourCounts[h] || 0) > peakHourCount) { peakHourCount = hourCounts[h] || 0; peakHour = hourLabel(h); }
  }

  // Chart data by period
  let chartData: unknown[];
  if (p === "week") {
    chartData = dates.map((d) => {
      const dayOrders = inRange.filter((o) => bdate(o) === d);
      return { day: weekdayName(d), revenue: Math.round(dayOrders.reduce((sm, o) => sm + o.total, 0)), orders: dayOrders.length };
    });
  } else if (p === "month") {
    const buckets = new Map<string, { revenue: number; orders: number }>();
    for (const o of inRange) {
      const day = parseInt(bdate(o).slice(8, 10), 10);
      const w = `W${Math.min(4, Math.floor((day - 1) / 7) + 1)}`;
      const cur = buckets.get(w) || { revenue: 0, orders: 0 };
      cur.revenue += o.total; cur.orders += 1;
      buckets.set(w, cur);
    }
    chartData = ["W1", "W2", "W3", "W4"].map((w) => ({ week: w, revenue: Math.round(buckets.get(w)?.revenue || 0), orders: buckets.get(w)?.orders || 0 }));
  } else {
    chartData = hourlyData;
  }

  // Today-scoped live queue + pending
  const todayTokens = s.tokens.filter((t) => t.date === today);
  const nonServed = todayTokens.filter((t) => t.status !== "served");
  const pendingTokenCount = nonServed.length;
  const liveQueue = nonServed
    .slice()
    .sort((a, b) => b.tokenNumber - a.tokenNumber)
    .slice(0, 8)
    .map((t) => {
      const order = s.orders.find((o) => o.id === t.orderId);
      return {
        id: t.id,
        tokenNumber: t.tokenNumber,
        status: t.status,
        paymentMethod: order?.paymentMethod ?? null,
        total: order?.total ?? 0,
        items: itemsSummary(t.orderId, " · "),
      };
    });

  // Recent orders (period-scoped, most recent 15)
  const recentOrders = inRange
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 15)
    .map((o) => {
      const tok = s.tokens.find((t) => t.orderId === o.id);
      return {
        id: o.id,
        tokenNumber: o.tokenNumber ? `#${String(o.tokenNumber).padStart(3, "0")}` : "—",
        source: o.source,
        items: itemsSummary(o.id, ", "),
        amount: Math.round(o.total),
        paymentMethod: o.paymentMethod || "pending",
        status: o.status,
        tokenStatus: tok?.status ?? null,
        time: timeLabel(o.createdAt),
      };
    });

  // Insights
  const topItem = topItems[0];
  const upiShare = totalRevenue ? Math.round(((paymentSplit.upi || 0) / totalRevenue) * 100) : 0;
  const insights = [
    topItem ? `${topItem.name} is your best seller with ${inr(topItem.revenue)} across ${topItem.qty} plates.` : "No sales in this period yet.",
    peakHour !== "—" ? `Busiest hour is ${peakHour} — ${peakHourCount} orders. Staff up before the rush.` : "Not enough data to spot a peak hour.",
    `${upiShare}% of revenue came in via UPI; the rest was cash. Average bill is ${inr(avgOrder)}.`,
  ];

  // Today-only yesterday comparison
  let yesterdayRevenue: number | null = null;
  let revenueVsYesterday: { amount: number; positive: boolean } | null = null;
  if (p === "today" || (p !== "week" && p !== "month")) {
    const yday = addDays(today, -1);
    yesterdayRevenue = Math.round(
      s.orders.filter((o) => o.status !== "cancelled" && bdate(o) === yday).reduce((sm, o) => sm + o.total, 0)
    );
    const diff = totalRevenue - yesterdayRevenue;
    revenueVsYesterday = { amount: Math.abs(diff), positive: diff >= 0 };
  }

  return json({
    totalRevenue,
    orderCount,
    avgOrder,
    snacksRevenue: totalRevenue,
    paymentSplit,
    topItems,
    hourlyData,
    chartData,
    peakHour,
    peakHourCount,
    pendingTokenCount,
    liveQueue,
    recentOrders,
    insights,
    yesterdayRevenue,
    revenueVsYesterday,
    period: p,
  });
}

/**
 * Main entry. Returns a Response for handled /api routes, or null to pass through.
 */
export async function handleDemoRequest(url: URL, method: string, body: unknown): Promise<Response | null> {
  const path = url.pathname;
  const m = method.toUpperCase();
  const s = getStore();

  // ── auth / identity ──
  if (path === "/api/users/me" && m === "GET") return json({ user: DEMO_USER });
  if (path === "/api/auth/session" && m === "POST") return json({ success: true, sessionToken: null });
  if (path === "/api/auth/logout") return json({ ok: true });
  if (path === "/api/auth/signup" && m === "POST") return json({ success: true });

  // ── settings ──
  if (path === "/api/settings" && m === "GET") return json({ settings: s.settings });
  if (path === "/api/settings" && m === "PUT") return json(settingsPut((body as Record<string, unknown>) || {}));

  // ── analytics ──
  if (path === "/api/analytics" && m === "GET") return computeAnalytics(url.searchParams.get("period") || "today");

  // ── menu ──
  if (path === "/api/menu" && m === "GET") return json({ items: s.menu });
  if (path === "/api/menu" && m === "POST") {
    const b = body as { name?: string; price?: number; category?: string; section?: string; imageUrl?: string };
    if (!b?.name || b.price == null || !b.category || !b.section) return json({ error: "name, price, category, section required" }, 400);
    return json(menuCreate(b as { name: string; price: number; category: string }), 201);
  }
  if (path === "/api/menu" && m === "PATCH") {
    const b = body as { id?: string };
    if (!b?.id) return json({ error: "id required" }, 400);
    const r = menuUpdate(b as { id: string });
    return json(r, "error" in r ? 404 : 200);
  }
  if (path === "/api/menu" && m === "DELETE") {
    const id = url.searchParams.get("id");
    if (!id) return json({ error: "id required" }, 400);
    return json(menuDelete(id));
  }
  if (path === "/api/menu/upload" && m === "POST") {
    // No real upload in demo — hand back a harmless placeholder URL.
    return json({ url: "" });
  }

  // ── tokens ──
  if (path === "/api/tokens" && m === "GET") {
    const today = businessDate(s.settings.tokenResetTime);
    const todays = s.tokens
      .filter((t) => t.date === today)
      .sort((a, b) => a.tokenNumber - b.tokenNumber)
      .slice(0, 200)
      .map((t) => nestToken(s, t));
    const nextTokenNumber = s.tokens.filter((t) => t.date === today).reduce((mx, t) => Math.max(mx, t.tokenNumber), 0) + 1;
    return json({ tokens: todays, nextTokenNumber, businessDate: today });
  }
  if (path === "/api/tokens" && m === "PATCH") {
    const b = (body as { tokenId?: string }) || {};
    if (!b.tokenId) return json({ error: "tokenId required" }, 400);
    const r = patchToken(b as { tokenId: string; status?: DemoTokenStatus; confirmedPaymentMethod?: string; orderAction?: "unconfirm" | "restore" });
    if ("error" in r && "notFound" in r) return json({ error: r.error }, 404);
    if ("error" in r) return json({ error: r.error }, 400);
    return json(r);
  }
  const byNumber = path.match(/^\/api\/tokens\/by-number\/([^/]+)$/);
  if (byNumber && m === "GET") {
    const n = parseInt(decodeURIComponent(byNumber[1]), 10);
    if (Number.isNaN(n)) return json({ error: "Invalid token number" }, 400);
    const today = businessDate(s.settings.tokenResetTime);
    const tok = s.tokens.find((t) => t.date === today && t.tokenNumber === n);
    if (!tok) return json({ error: "Token not found" }, 404);
    return json({ token: nestToken(s, tok) });
  }
  const tokenById = path.match(/^\/api\/tokens\/([^/]+)$/);
  if (tokenById && m === "GET") {
    const tok = s.tokens.find((t) => t.id === decodeURIComponent(tokenById[1]));
    if (!tok) return json({ error: "Token not found" }, 404);
    return json({ token: nestToken(s, tok) });
  }

  // ── orders ──
  if (path === "/api/orders" && m === "GET") {
    const orders = s.orders
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 100)
      .map((o) => nestOrder(s, o));
    return json({ orders });
  }
  if (path === "/api/orders" && m === "POST") {
    const b = (body as { items?: { id: string; qty: number }[]; paymentMethod?: string; mobile?: string; sessionId?: string }) || {};
    if (!b.items?.length) return json({ error: "No items" }, 400);
    const r = placeOrder({ items: b.items, paymentMethod: b.paymentMethod, mobile: b.mobile ?? null, source: "customer", sessionId: b.sessionId ?? null });
    if ("error" in r) return json({ error: r.error }, 400);
    return json(r, 201);
  }
  if (path === "/api/orders/counter" && m === "POST") {
    const b = (body as { items?: { id: string; qty: number }[]; paymentMethod?: string; mobile?: string }) || {};
    if (!b.items?.length) return json({ error: "No items" }, 400);
    const r = placeOrder({ items: b.items, paymentMethod: b.paymentMethod, mobile: b.mobile ?? null, source: "counter" });
    if ("error" in r) return json({ error: r.error }, 400);
    return json(r, 201);
  }
  const sessionOrders = path.match(/^\/api\/orders\/session\/([^/]+)$/);
  if (sessionOrders && m === "GET") {
    const sid = decodeURIComponent(sessionOrders[1]);
    const orders = s.orders
      .filter((o) => o.sessionId === sid)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 20)
      .map((o) => nestOrder(s, o));
    return json({ orders });
  }

  // ── staff ──
  if (path === "/api/staff" && m === "GET") return json({ staff: s.staff, pendingUsers: s.pending });
  if (path === "/api/staff" && (m === "POST" || m === "PATCH")) return json({ success: true, user: (body as object) || {} }, m === "POST" ? 201 : 200);
  if (path === "/api/staff" && m === "DELETE") return json({ success: true });

  // Any other /api route in demo: return an empty-ish 200 so nothing hard-fails.
  if (path.startsWith("/api/")) return json({ ok: true });

  return null;
}
