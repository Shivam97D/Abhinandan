// ─── Request-scoped shop context (server only) ──────────────────────────────
// Every API route runs inside `runInShop(shop, …)` (see lib/shopRoute.ts). The
// Prisma client in lib/prisma.ts reads the current shop from here and talks to
// that shop's Postgres schema, so route code stays `prisma.order.findMany(…)`
// and can never reach another shop's rows.
import { AsyncLocalStorage } from "node:async_hooks";
import { rt } from "./demoShop";

export type ShopRecord = {
  slug: string;
  name: string;
  localName: string | null;
  tagline: string | null;
  schemaName: string;
  active: boolean;
};

/** What the browser is allowed to know about a shop. */
export type PublicShop = Pick<ShopRecord, "slug" | "name" | "localName" | "tagline">;

const als = new AsyncLocalStorage<ShopRecord>();

export function runInShop<T>(shop: ShopRecord, fn: () => T): T {
  return als.run(shop, fn);
}

export function currentShop(): ShopRecord | undefined {
  return als.getStore();
}

/** Realtime channel for the shop of the current request. */
export function shopChannel(name: string): string {
  return rt(name, currentShop()?.slug);
}

export function publicShop(s: ShopRecord): PublicShop {
  return { slug: s.slug, name: s.name, localName: s.localName, tagline: s.tagline };
}
