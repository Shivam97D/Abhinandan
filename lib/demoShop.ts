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

/** Realtime channel name for this deployment's shop. Live names are unchanged. */
export function rt(name: string): string {
  return IS_DEMO_SHOP ? `demo-${name}` : name;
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

/** Usernames map to synthetic emails; the demo uses its own domain so its
 *  accounts can never collide with (or log in as) live shop accounts. */
export const LOGIN_EMAIL_DOMAIN = IS_DEMO_SHOP ? "demo.abhinandan.in" : "abhinandan.in";

export function loginEmail(username: string): string {
  return `${username.toLowerCase().trim()}@${LOGIN_EMAIL_DOMAIN}`;
}

// ─── Public demo accounts (shown on the demo login page) ─────────────────────
export const DEMO_PASSWORD = "nyahari123";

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
