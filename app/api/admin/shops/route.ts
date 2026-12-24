// ─── All shops overview (platform admin only — enforced by middleware) ──────
// Not wrapped in withShop(): it reads every shop, each through its own schema
// client from prismaForSchema(), so one shop's numbers never mix with another's.
import { NextResponse } from "next/server";
import { listShops } from "@/lib/shops";
import { prismaForSchema } from "@/lib/prisma";
import { businessDate } from "@/lib/businessDay";
import type { ShopRecord } from "@/lib/shopContext";

export const dynamic = "force-dynamic";

type ShopStats = { menuItems: number; tables: number; staff: number; ordersToday: number };

async function statsFor(shop: ShopRecord): Promise<ShopStats | null> {
  try {
    const db = prismaForSchema(shop.schemaName);
    const settings = await db.shopSettings.findUnique({
      where: { id: "default" },
      select: { tokenResetTime: true },
    });
    const today = businessDate(settings?.tokenResetTime || "07:00");
    const [menuItems, tables, staff, ordersToday] = await Promise.all([
      db.menuItem.count(),
      db.diningTable.count(),
      db.user.count(),
      db.token.count({ where: { date: today } }),
    ]);
    return { menuItems, tables, staff, ordersToday };
  } catch (e) {
    console.error(`[GET /api/admin/shops] stats for ${shop.slug}`, e);
    return null;
  }
}

export async function GET() {
  try {
    const all = await listShops({ fresh: true });
    const shops = await Promise.all(
      all.map(async (s) => ({
        slug: s.slug,
        name: s.name,
        localName: s.localName,
        tagline: s.tagline,
        active: s.active,
        schemaName: s.schemaName,
        stats: await statsFor(s),
      })),
    );
    return NextResponse.json({ shops }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[GET /api/admin/shops]", e);
    return NextResponse.json({ error: "Failed to load shops" }, { status: 500 });
  }
}
