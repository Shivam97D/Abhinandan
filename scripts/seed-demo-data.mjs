// Fills the app with realistic-looking demo data (orders/items/tokens) spanning
// the last ~5 weeks so the dashboard, analytics, and order ledger have
// something to show for a client demo. Writes via the Supabase REST API
// (service role — bypasses RLS) rather than a direct Postgres connection,
// since the pooler isn't reachable from this machine.
import * as dotenv from 'dotenv';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

// ── Same business-day math as lib/businessDay.ts, reimplemented here since
// this script runs outside Next.js and talks to Postgres over REST only. ──
const IST_OFFSET_MIN = 330;
function parseHHMM(t) {
  const [h, m] = (t || '00:00').split(':').map((n) => parseInt(n, 10));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}
function businessDate(resetTime, now) {
  const resetMin = parseHHMM(resetTime);
  const shifted = new Date(now.getTime() + (IST_OFFSET_MIN - resetMin) * 60000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`;
}
function businessDayStart(dateStr, resetTime) {
  const [y, m, d] = dateStr.split('-').map((n) => parseInt(n, 10));
  const resetMin = parseHHMM(resetTime);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) + (resetMin - IST_OFFSET_MIN) * 60000);
}
function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map((x) => parseInt(x, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function weightedPick(items, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}
function uid(prefix) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}${randInt(100, 999)}`;
}

const HISTORY_DAYS = 35; // ≈ 5 weeks back, so "This Month" (calendar month-to-date) is fully populated
// Snacks-centre order times cluster around breakfast and evening snack hours.
const HOUR_WEIGHTS = { 7: 2, 8: 6, 9: 8, 10: 6, 11: 4, 12: 4, 13: 3, 14: 3, 15: 3, 16: 4, 17: 6, 18: 8, 19: 8, 20: 6, 21: 3 };
const HOURS = Object.keys(HOUR_WEIGHTS).map(Number);
const HOUR_W = HOURS.map((h) => HOUR_WEIGHTS[h]);

async function insertChunked(table, rows, chunkSize = 400) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await sb.from(table).insert(chunk);
    if (error) throw new Error(`${table} insert failed at row ${i}: ${error.message}`);
  }
}

async function main() {
  const { data: settingsRows, error: sErr } = await sb.from('ShopSettings').select('tokenResetTime').eq('id', 'default').limit(1);
  if (sErr) throw sErr;
  const resetTime = settingsRows?.[0]?.tokenResetTime || '07:00';

  const { data: menuItems, error: mErr } = await sb.from('MenuItem').select('id,name,price').eq('available', true);
  if (mErr) throw mErr;
  if (!menuItems?.length) throw new Error('No available menu items found — add menu items first.');

  // Rough popularity ranking (first item most popular) — purely for a believable spread.
  const weights = menuItems.map((_, i) => Math.max(3, menuItems.length * 3 - i * 4));

  const now = new Date();
  const today = businessDate(resetTime, now);

  console.log(`Business "today": ${today} · reset time: ${resetTime} · menu items: ${menuItems.length}`);

  // Demo data is layered on top of whatever already exists (nothing is
  // deleted). Token numbers are unique per (date, tokenNumber), so find the
  // highest existing token number for each date already in use and continue
  // numbering from there instead of colliding with it.
  const { data: existingTokens, error: tErr } = await sb.from('Token').select('date,tokenNumber');
  if (tErr) throw tErr;
  const maxTokenByDate = {};
  for (const t of existingTokens || []) {
    maxTokenByDate[t.date] = Math.max(maxTokenByDate[t.date] || 0, t.tokenNumber);
  }
  console.log(`Existing tokens found on ${Object.keys(maxTokenByDate).length} date(s) — numbering will continue after those.`);

  const orders = [];
  const orderItems = [];
  const tokens = [];

  for (let dayOffset = HISTORY_DAYS; dayOffset >= 0; dayOffset--) {
    const dateStr = addDays(today, -dayOffset);
    const isToday = dayOffset === 0;
    const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay(); // 0 Sun .. 6 Sat

    let baseCount;
    if (dow === 0 || dow === 6) baseCount = randInt(35, 55);      // weekend
    else if (dow === 5) baseCount = randInt(28, 42);              // Friday
    else baseCount = randInt(18, 32);                             // weekday

    // Gentle upward trend over the window so the month chart shows healthy growth.
    const trend = 0.82 + 0.36 * ((HISTORY_DAYS - dayOffset) / HISTORY_DAYS);
    let count = Math.round(baseCount * trend);
    if (isToday) count = Math.round(count * rand(0.35, 0.55)); // partial day so far

    const dayStartUtc = businessDayStart(dateStr, resetTime);
    const resetMin = parseHHMM(resetTime);

    const times = [];
    for (let i = 0; i < count; i++) {
      const h = weightedPick(HOURS, HOUR_W);
      const minute = randInt(0, 59);
      const sec = randInt(0, 59);
      const minutesSinceStart = ((h * 60 + minute) - resetMin + 1440) % 1440;
      const t = new Date(dayStartUtc.getTime() + minutesSinceStart * 60000 + sec * 1000);
      if (t.getTime() > now.getTime()) continue; // never create future orders
      times.push(t);
    }
    times.sort((a, b) => a - b);

    let tokenNumber = maxTokenByDate[dateStr] || 0;
    for (const createdAt of times) {
      tokenNumber++;
      const nItems = randInt(1, 4);
      const chosen = [];
      const used = new Set();
      for (let k = 0; k < nItems; k++) {
        let item, attempts = 0;
        do { item = weightedPick(menuItems, weights); attempts++; } while (used.has(item.id) && attempts < 10);
        used.add(item.id);
        chosen.push({ menuItemId: item.id, qty: randInt(1, 3), price: item.price });
      }
      const total = chosen.reduce((s, i) => s + i.qty * i.price, 0);
      const source = Math.random() < 0.55 ? 'counter' : 'customer';
      const paymentMethod = Math.random() < 0.58 ? 'upi' : 'cash';

      const ageMin = (now.getTime() - createdAt.getTime()) / 60000;
      let orderStatus = 'confirmed';
      let tokenStatus = 'served';
      if (isToday) {
        if (ageMin > 25) {
          const r = Math.random();
          tokenStatus = r < 0.88 ? 'served' : r < 0.95 ? 'ready' : 'preparing';
        } else {
          const r = Math.random();
          tokenStatus = r < 0.3 ? 'served' : r < 0.55 ? 'ready' : r < 0.85 ? 'preparing' : 'pending';
        }
      }

      const orderId = uid('demoord');
      orders.push({
        id: orderId,
        source,
        status: orderStatus,
        total,
        paymentMethod,
        mobile: Math.random() < 0.25 ? `9${randInt(100000000, 999999999)}` : null,
        tokenNumber,
        sessionId: null,
        createdAt: createdAt.toISOString(),
      });
      for (const it of chosen) {
        orderItems.push({ id: uid('demoitem'), orderId, menuItemId: it.menuItemId, qty: it.qty, price: it.price });
      }
      tokens.push({
        id: uid('demotok'),
        orderId,
        tokenNumber,
        date: dateStr,
        status: tokenStatus,
        createdAt: createdAt.toISOString(),
        updatedAt: createdAt.toISOString(),
      });
    }
  }

  // One live "awaiting payment" order dropped in ~10 minutes ago so opening the
  // counter shows an active unconfirmed ticket (and — if left open — the
  // existing 5-minute auto-expire timer will move it into History live).
  {
    const dateStr = today;
    const createdAt = new Date(now.getTime() - 10 * 60000);
    const item = menuItems[0];
    const qty = 2;
    const total = item.price * qty;
    const orderId = uid('demoord');
    const highestToday = tokens.filter((t) => t.date === dateStr).reduce((m, t) => Math.max(m, t.tokenNumber), maxTokenByDate[dateStr] || 0);
    const tokenNumber = highestToday + 1;
    orders.push({
      id: orderId, source: 'customer', status: 'pending', total, paymentMethod: 'upi',
      mobile: `9${randInt(100000000, 999999999)}`, tokenNumber, sessionId: null,
      createdAt: createdAt.toISOString(),
    });
    orderItems.push({ id: uid('demoitem'), orderId, menuItemId: item.id, qty, price: item.price });
    tokens.push({
      id: uid('demotok'), orderId, tokenNumber, date: dateStr, status: 'awaiting_payment',
      createdAt: createdAt.toISOString(), updatedAt: createdAt.toISOString(),
    });
  }

  console.log(`Prepared ${orders.length} orders / ${orderItems.length} items / ${tokens.length} tokens across ${HISTORY_DAYS + 1} business days.`);

  await insertChunked('Order', orders);
  await insertChunked('OrderItem', orderItems);
  await insertChunked('Token', tokens);

  const totalRevenue = orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0);
  console.log(`Inserted OK. Approx total revenue across the window: ₹${Math.round(totalRevenue).toLocaleString('en-IN')}`);
  console.log(`Date range: ${addDays(today, -HISTORY_DAYS)} → ${today}`);
}

main().catch((e) => {
  console.error('Seed failed:', e);
  process.exit(1);
});
