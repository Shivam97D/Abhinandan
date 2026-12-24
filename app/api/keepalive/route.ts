import { handleSchedule } from "@vercel/schedules";
import { basePrisma } from "@/lib/prisma";
import { IS_DEMO_SHOP } from "@/lib/demoShop";
import { ensureDemoShop } from "@/lib/demo/shop";

export const dynamic = "force-dynamic";

// Private daily job (vercel.json → schedules.db-keepalive); only Vercel's
// scheduler can invoke it, it has no public URL.
//
// Why it exists: a free Supabase project is paused after about a week without
// activity, and a long-paused project is eventually removed — that is how the
// original database was lost (Dec 2026). One tiny query a day keeps the shared
// live + demo database awake even when the shop is closed and nobody opens the
// demo. On the demo deployment it also runs the daily menu/login restore and
// history top-up, so the demo is fresh before the first visitor of the day.
export const POST = handleSchedule(async (metadata) => {
  // One query keeps the whole database (every shop + the demo) awake.
  await basePrisma.$queryRaw`SELECT 1`;
  if (IS_DEMO_SHOP) await ensureDemoShop();
  console.log(`[keepalive] ${metadata.name} ${metadata.executionId} ok (demo=${IS_DEMO_SHOP})`);
});
