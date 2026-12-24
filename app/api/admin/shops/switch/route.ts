// ─── Platform admin: choose which shop's console to work in ─────────────────
// Middleware restricts this to the platform admin and, on every later staff
// request, reads ADMIN_SHOP_COOKIE (staffShopFor) to pick the shop.
// { slug: "<shop>" } → work in that shop · { slug: null } → back to own shop.
import { NextRequest, NextResponse } from "next/server";
import { ADMIN_SHOP_COOKIE } from "@/lib/demoShop";
import { getShop } from "@/lib/shops";

export const dynamic = "force-dynamic";

const THIRTY_DAYS = 60 * 60 * 24 * 30;
const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const slug: unknown = body?.slug;

    if (slug === null) {
      const res = NextResponse.json({ ok: true, slug: null });
      res.cookies.set(ADMIN_SHOP_COOKIE, "", { ...COOKIE_OPTS, maxAge: 0 });
      return res;
    }
    if (typeof slug !== "string") {
      return NextResponse.json({ error: "slug is required" }, { status: 400 });
    }

    const shop = await getShop(slug);
    if (!shop || !shop.active) {
      return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    }

    const res = NextResponse.json({ ok: true, slug: shop.slug });
    res.cookies.set(ADMIN_SHOP_COOKIE, shop.slug, { ...COOKIE_OPTS, maxAge: THIRTY_DAYS });
    return res;
  } catch (e) {
    console.error("[POST /api/admin/shops/switch]", e);
    return NextResponse.json({ error: "Failed to switch shop" }, { status: 500 });
  }
}
