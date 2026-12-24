// ─── Shared demo shop: tenant switches shared by server, middleware & client ──
// The public demo is this SAME codebase deployed as a second Vercel project with
// NEXT_PUBLIC_DEMO_SHOP=1. That deployment:
//   • reads/writes the separate `demo` Postgres schema (never the live shop's tables)
//   • prefixes every realtime channel with "demo-" (live broadcasts never cross over)
//   • only accepts Supabase users whose app_metadata.tenant === "demo"
// The live deployment, in turn, rejects every demo-tenant user, so the publicly
// listed demo credentials can never open the real shop.
//
// Roles and tenant live in app_metadata (service-role writable only). user_metadata
// is editable by the signed-in user themselves, so it is never trusted for access.

export const IS_DEMO_SHOP = process.env.NEXT_PUBLIC_DEMO_SHOP === "1";

/** Postgres schema holding the demo shop's tables. */
export const DEMO_SCHEMA = "demo";

export type Tenant = "demo" | "live";
export const TENANT: Tenant = IS_DEMO_SHOP ? "demo" : "live";

// ─── Shops (multi-shop live deployment) ──────────────────────────────────────
// The live deployment serves several shops from one URL. Each shop's data lives
// in its own Postgres schema (see lib/shops.ts); staff belong to exactly one shop
// (app_metadata.shop), customers pick the shop from the URL (?shop=<slug>).
// The original shop is "nyahari": its URLs and realtime channels need no slug,
// so every QR code printed before multi-shop keeps working unchanged.

export const DEFAULT_SHOP_SLUG = "nyahari";
export const DEMO_SHOP_SLUG = "demo";
export const SHOP_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,30}$/;

/** Cookie a platform admin uses to choose which shop's console they are in. */
export const ADMIN_SHOP_COOKIE = "nyh_admin_shop";

/** Request headers middleware sets for an authenticated API call (and strips
 *  from every incoming request, so a browser can never supply them). */
export const SHOP_HEADER = "x-nyh-shop";
export const ROLE_HEADER = "x-nyh-role";

export function isShopSlug(s: unknown): s is string {
  return typeof s === "string" && SHOP_SLUG_RE.test(s);
}

/** Realtime channel name for a shop. Nyahari's names are unchanged; the demo
 *  deployment prefixes "demo-"; every other shop prefixes its slug. */
export function rt(name: string, shop?: string | null): string {
  if (IS_DEMO_SHOP) return `demo-${name}`;
  return !shop || shop === DEFAULT_SHOP_SLUG ? name : `${shop}-${name}`;
}

type AuthUserLike = { app_metadata?: Record<string, unknown> | null } | null | undefined;

/** The access role, read only from service-role-controlled app_metadata. */
export function authRole(user: AuthUserLike): string | undefined {
  const r = user?.app_metadata?.role;
  return typeof r === "string" ? r : undefined;
}

export function authTenant(user: AuthUserLike): Tenant {
  return user?.app_metadata?.tenant === "demo" ? "demo" : "live";
}

/** True when the signed-in user belongs to the shop this deployment serves. */
export function belongsToThisShop(user: AuthUserLike): boolean {
  return !!user && authTenant(user) === TENANT;
}

/** The shop a staff account works in (app_metadata.shop; accounts made before
 *  multi-shop have none and belong to the original shop). */
export function authShop(user: AuthUserLike): string {
  if (IS_DEMO_SHOP) return DEMO_SHOP_SLUG;
  const s = user?.app_metadata?.shop;
  return isShopSlug(s) ? s : DEFAULT_SHOP_SLUG;
}

/** Platform admin: may open any shop's console. Never on the demo deployment. */
export function isPlatformAdmin(user: AuthUserLike): boolean {
  return !IS_DEMO_SHOP && user?.app_metadata?.platformAdmin === true;
}

/** The shop a signed-in staff request acts on: their own, or — for a platform
 *  admin — the shop they switched to (ADMIN_SHOP_COOKIE). */
export function staffShopFor(user: AuthUserLike, adminCookie?: string | null): string {
  if (isPlatformAdmin(user) && isShopSlug(adminCookie)) return adminCookie;
  return authShop(user);
}

/** Usernames map to synthetic emails; the demo uses its own domain so its
 *  accounts can never collide with (or log in as) live shop accounts. */
export const LOGIN_EMAIL_DOMAIN = IS_DEMO_SHOP ? "demo.abhinandan.in" : "abhinandan.in";

export function loginEmail(username: string): string {
  return `${username.toLowerCase().trim()}@${LOGIN_EMAIL_DOMAIN}`;
}

// ─── Public demo accounts (shown on the demo login page) ─────────────────────
export const DEMO_PASSWORD = "nyahari123";

/** The demo shop's "Table 2" (fixed id, restored daily) — used by the login page's table-QR card. */
export const DEMO_TABLE_ID = "demo_t2";

export type DemoAccount = {
  username: string;
  role: "owner" | "snacks_staff" | "section_manager";
  name: string;
  title: string;
  subtitle: string;
  route: string;
};

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    username: "owner",
    role: "owner",
    name: "Vikram Joshi",
    title: "Owner",
    subtitle: "Dashboard, reports, menu, staff & settings",
    route: "/dashboard",
  },
  {
    username: "counter",
    role: "snacks_staff",
    name: "Amit Pawar",
    title: "POS Counter",
    subtitle: "Bill orders, confirm payments, print tokens",
    route: "/counter",
  },
  {
    username: "kitchen",
    role: "section_manager",
    name: "Kavita Shinde",
    title: "Kitchen",
    subtitle: "Serving console: preparing → ready → served",
    route: "/serving",
  },
];
