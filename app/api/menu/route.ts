import { NextRequest, NextResponse } from "next/server";
import { withShop } from "@/lib/shopRoute";
import { shopChannel } from "@/lib/shopContext";
import { prisma } from "@/lib/prisma";
import { supabaseAdmin } from "@/lib/supabase";
import { IS_DEMO_SHOP } from "@/lib/demoShop";
import { isSampleMenuItem } from "@/lib/demo/shop";

export const dynamic = "force-dynamic";

async function triggerMenuBroadcast() {
  await supabaseAdmin
    .channel(shopChannel("menu"))
    .send({
      type: "broadcast",
      event: "menu_update",
      payload: { timestamp: new Date().toISOString() },
    })
    .catch((err) => console.error("Menu broadcast failed:", err));
}


/** Optional text field: trimmed, capped; "" / null → null; undefined → not sent. */
function optionalText(v: unknown, max: number): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== "string") return undefined;
  const t = v.trim().slice(0, max);
  return t ? t : null;
}

export const GET = withShop("public", async (req: NextRequest) => {
  try {
    const items = await prisma.menuItem.findMany({
      orderBy: [{ section: "asc" }, { category: "asc" }, { name: "asc" }],
    });
    // The CDN caches by URL only. A URL that names its shop (customer pages:
    // ?shop=<slug>) is the same for everyone, so it may be cached; a bare
    // /api/menu means "the signed-in user's shop" and must never be shared.
    const namedShop = new URL(req.url).searchParams.has("shop");
    return NextResponse.json({ items }, {
      headers: {
        "Cache-Control": namedShop ? "public, s-maxage=60, stale-while-revalidate=120" : "private, no-store",
      },
    });
  } catch (e: unknown) {
    const err = e as { message?: string; code?: string };
    console.error("[GET /api/menu]", e);
    return NextResponse.json({ error: "Failed to fetch menu", detail: err?.message, code: err?.code }, { status: 500 });
  }
});

export const POST = withShop("staff", async (req: NextRequest) => {
  try {
    const body = await req.json();
    const { name, price, category, section, imageUrl } = body;
    const localName = optionalText(body.localName, 80);
    const description = optionalText(body.description, 200);

    if (!name || !price || !category || !section) {
      return NextResponse.json({ error: "name, price, category, section required" }, { status: 400 });
    }

    const item = await prisma.menuItem.create({
      data: {
        name: name.trim(),
        price: Number(price),
        category: category.trim(),
        section,
        imageUrl: imageUrl || null,
        localName: localName ?? null,
        description: description ?? null,
        available: true,
      },
    });

    await triggerMenuBroadcast().catch(() => {});

    return NextResponse.json({ item }, { status: 201 });
  } catch (e) {
    console.error("[POST /api/menu]", e);
    return NextResponse.json({ error: "Failed to create menu item" }, { status: 500 });
  }
});

export const PATCH = withShop("staff", async (req: NextRequest) => {
  try {
    const body = await req.json();
    const { id, available, price, name, category, section, imageUrl } = body;
    const localName = optionalText(body.localName, 80);
    const description = optionalText(body.description, 200);

    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const item = await prisma.menuItem.update({
      where: { id },
      data: {
        ...(available !== undefined ? { available } : {}),
        ...(price !== undefined ? { price: Number(price) } : {}),
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(category !== undefined ? { category: category.trim() } : {}),
        ...(section !== undefined ? { section } : {}),
        ...(imageUrl !== undefined ? { imageUrl } : {}),
        ...(localName !== undefined ? { localName } : {}),
        ...(description !== undefined ? { description } : {}),
      },
    });

    await triggerMenuBroadcast().catch(() => {});

    return NextResponse.json({ success: true, item });
  } catch (e) {
    console.error("[PATCH /api/menu]", e);
    return NextResponse.json({ error: "Failed to update menu item" }, { status: 500 });
  }
});

export const DELETE = withShop("staff", async (req: NextRequest) => {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    // Keep the shared demo usable for the next visitor: its sample dishes can be
    // edited or marked unavailable (restored daily), but not deleted.
    if (IS_DEMO_SHOP && isSampleMenuItem(id)) {
      return NextResponse.json(
        { error: "Sample dishes can't be deleted in the demo. Try marking it unavailable, or add your own item and delete that." },
        { status: 403 },
      );
    }

    await prisma.menuItem.delete({ where: { id } });

    await triggerMenuBroadcast().catch(() => {});

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("[DELETE /api/menu]", e);
    return NextResponse.json({ error: "Failed to delete menu item" }, { status: 500 });
  }
});
