// ─── Shop registry (server only) ─────────────────────────────────────────────
// platform."Shop" maps a slug to the Postgres schema holding that shop's tables
// (migration 20261224000100_platform_shops). New shops are added with
// scripts/shops/create-shop.ts.
import { basePrisma } from "./prisma";
import { IS_DEMO_SHOP, DEMO_SCHEMA, DEMO_SHOP_SLUG, DEFAULT_SHOP_SLUG, isShopSlug } from "./demoShop";
import type { ShopRecord } from "./shopContext";

const DEMO_RECORD: ShopRecord = {
  slug: DEMO_SHOP_SLUG,
  name: "Nyahari Snacks Centre",
  localName: "न्याहारी",
  tagline: "Snacks Centre",
  schemaName: DEMO_SCHEMA,
  active: true,
};

// Used only if the registry can't be read, so the original shop stays up.
const FALLBACK: ShopRecord[] = [
  { slug: DEFAULT_SHOP_SLUG, name: "Nyahari Snacks Centre", localName: "न्याहारी", tagline: "Snacks Centre", schemaName: "public", active: true },
];

const TTL_MS = 30_000;
let cache: { at: number; shops: ShopRecord[] } | null = null;

export async function listShops(opts: { fresh?: boolean } = {}): Promise<ShopRecord[]> {
  if (IS_DEMO_SHOP) return [DEMO_RECORD];
  if (!opts.fresh && cache && Date.now() - cache.at < TTL_MS) return cache.shops;
  try {
    const shops = await basePrisma.$queryRaw<ShopRecord[]>`
      SELECT "slug", "name", "localName", "tagline", "schemaName", "active"
      FROM "platform"."Shop" ORDER BY "createdAt", "slug"`;
    cache = { at: Date.now(), shops };
    return shops;
  } catch (e) {
    console.error("[shops] registry unavailable, serving the original shop only:", e);
    return cache?.shops ?? FALLBACK;
  }
}

export async function getShop(slug: string | null | undefined): Promise<ShopRecord | null> {
  if (!isShopSlug(slug)) return null;
  const shops = await listShops();
  return shops.find((s) => s.slug === slug) ?? null;
}

/** Postgres schema name for a new shop slug ("hotel-x" → "shop_hotel_x"). */
export function schemaForSlug(slug: string): string {
  return `shop_${slug.replace(/-/g, "_")}`;
}
