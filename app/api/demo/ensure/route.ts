import { NextRequest, NextResponse } from "next/server";
import { IS_DEMO_SHOP } from "@/lib/demoShop";
import { ensureDemoShop, repairDemoAccounts } from "@/lib/demo/shop";

export const dynamic = "force-dynamic";

// POST /api/demo/ensure — demo deployment only (404 on the live shop).
// Called by the demo login page: keeps the shared demo shop restored and its
// history current. With { repair: true } (sent after a failed demo login) it
// also re-applies the public demo passwords, in case a visitor changed one.
export async function POST(req: NextRequest) {
  if (!IS_DEMO_SHOP) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  if (body?.repair === true) {
    const ok = await repairDemoAccounts();
    return NextResponse.json({ ok });
  }
  await ensureDemoShop();
  return NextResponse.json({ ok: true });
}
