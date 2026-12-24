// ─── withShop(): every API route runs for exactly one shop ──────────────────
//   export const GET = withShop("public", async (req, ctx, shop) => { … })
//
// "staff"  — the signed-in staff member's shop. Middleware has already checked
//            the session and put that shop in the x-nyh-shop request header (it
//            strips any client-supplied copy), so the browser can't choose it.
//            A platform admin gets the shop they switched to.
// "public" — customer endpoints: the shop named by ?shop=<slug>. Without it, a
//            signed-in staff page gets its own shop and anyone else gets the
//            original shop (so pre-multi-shop QR codes keep working).
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import {
  IS_DEMO_SHOP, DEMO_SHOP_SLUG, DEFAULT_SHOP_SLUG, ADMIN_SHOP_COOKIE, SHOP_HEADER,
  isShopSlug, belongsToThisShop, staffShopFor,
} from "./demoShop";
import { getShop } from "./shops";
import { runInShop, type ShopRecord } from "./shopContext";

type Access = "public" | "staff";

async function sessionShop(): Promise<string | null> {
  try {
    const { data: { session } } = await createClient().auth.getSession();
    const user = session?.user;
    if (user && belongsToThisShop(user)) return staffShopFor(user, cookies().get(ADMIN_SHOP_COOKIE)?.value);
  } catch {}
  return null;
}

export async function resolveShopSlug(req: NextRequest, access: Access): Promise<string | null> {
  if (IS_DEMO_SHOP) return DEMO_SHOP_SLUG;
  const fromMiddleware = req.headers.get(SHOP_HEADER);
  if (access === "staff") return isShopSlug(fromMiddleware) ? fromMiddleware : null;
  const param = req.nextUrl.searchParams.get("shop");
  if (param !== null) return param; // validated by getShop (unknown → 404)
  if (isShopSlug(fromMiddleware)) return fromMiddleware;
  return (await sessionShop()) ?? DEFAULT_SHOP_SLUG;
}

export function withShop<Ctx = unknown>(
  access: Access,
  handler: (req: NextRequest, ctx: Ctx, shop: ShopRecord) => Promise<Response> | Response,
) {
  return async (req: NextRequest, ctx: Ctx): Promise<Response> => {
    const slug = await resolveShopSlug(req, access);
    if (!slug) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    const shop = await getShop(slug);
    if (!shop || !shop.active) return NextResponse.json({ error: "Shop not found" }, { status: 404 });
    return runInShop(shop, () => handler(req, ctx, shop));
  };
}
