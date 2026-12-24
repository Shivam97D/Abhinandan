import { NextRequest, NextResponse } from "next/server";
import { withShop } from "@/lib/shopRoute";
import { prisma } from "@/lib/prisma";
import { DEFAULT_SHOP_SLUG, IS_DEMO_SHOP } from "@/lib/demoShop";
import { publicShop } from "@/lib/shopContext";

export const dynamic = "force-dynamic";

const SETTINGS_ID = "default";

// The database column defaults (prisma/schema.prisma) still carry the very first
// shop's identity. A shop must never show them: a shop that hasn't saved its
// settings shows its own registered name instead (and no borrowed city).
const COLUMN_DEFAULTS = {
  shopName: "Abhinandan Tea & Snacks Centre",
  location: "Pune, Maharashtra",
  upiMerchantName: "Abhinandan Tea & Snacks",
};

// GET — return singleton settings row (upsert default if missing)
export const GET = withShop("public", async (_req, _ctx, shop) => {
  try {
    const row = await prisma.shopSettings.upsert({
      where: { id: SETTINGS_ID },
      update: {},
      // First read for a new shop: start from the shop's own identity.
      create: { id: SETTINGS_ID, shopName: shop.name, location: "", upiMerchantName: shop.name },
    });
    const settings = {
      ...row,
      shopName: row.shopName === COLUMN_DEFAULTS.shopName ? shop.name : row.shopName,
      location: row.location === COLUMN_DEFAULTS.location && shop.slug !== DEFAULT_SHOP_SLUG ? "" : row.location,
      upiMerchantName: row.upiMerchantName === COLUMN_DEFAULTS.upiMerchantName ? shop.name : row.upiMerchantName,
    };
    return NextResponse.json({ settings, shop: publicShop(shop) });
  } catch (e) {
    console.error("[GET /api/settings]", e);
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
});

// PUT — update settings
export const PUT = withShop("staff", async (req: NextRequest) => {
  try {
    const body = await req.json();

    // Demo shop: the shop identity, UPI and token-reset time are shared by every
    // visitor, so they stay fixed; toggles and shift timings can be changed (all
    // settings are restored daily).
    if (IS_DEMO_SHOP) {
      for (const k of ["shopName", "location", "phone", "email", "gstNumber", "fssaiNumber", "website", "upiId", "upiMerchantName", "tokenResetTime"]) {
        delete body[k];
      }
    }

    // Build a safe, typed payload
    const data = {
      ...(body.shopName            !== undefined && { shopName:            String(body.shopName) }),
      ...(body.location            !== undefined && { location:            String(body.location) }),
      ...(body.phone               !== undefined && { phone:               String(body.phone) }),
      ...(body.email               !== undefined && { email:               String(body.email) }),
      ...(body.gstNumber           !== undefined && { gstNumber:           String(body.gstNumber) }),
      ...(body.fssaiNumber         !== undefined && { fssaiNumber:         String(body.fssaiNumber) }),
      ...(body.website             !== undefined && { website:             String(body.website) }),
      ...(body.upiId               !== undefined && { upiId:               String(body.upiId) }),
      ...(body.upiMerchantName     !== undefined && { upiMerchantName:     String(body.upiMerchantName) }),
      ...(body.morningStart        !== undefined && { morningStart:        String(body.morningStart) }),
      ...(body.morningEnd          !== undefined && { morningEnd:          String(body.morningEnd) }),
      ...(body.eveningStart        !== undefined && { eveningStart:        String(body.eveningStart) }),
      ...(body.eveningEnd          !== undefined && { eveningEnd:          String(body.eveningEnd) }),
      ...(body.tokenResetTime      !== undefined && { tokenResetTime:      String(body.tokenResetTime) }),
      ...(body.smsOnTokenReady     !== undefined && { smsOnTokenReady:     Boolean(body.smsOnTokenReady) }),
      ...(body.dailyReportWhatsapp !== undefined && { dailyReportWhatsapp: Boolean(body.dailyReportWhatsapp) }),
      ...(body.manualUpiConfirm    !== undefined && { manualUpiConfirm:    Boolean(body.manualUpiConfirm) }),
    };

    const settings = await prisma.shopSettings.upsert({
      where: { id: SETTINGS_ID },
      update: data,
      create: { id: SETTINGS_ID, ...data },
    });

    return NextResponse.json({ settings });
  } catch (e) {
    console.error("[PUT /api/settings]", e);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
});
