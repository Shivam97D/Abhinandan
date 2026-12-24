// ─── One table, for a customer who scanned its QR (public) ──────────────────
// The customer menu calls /api/tables/<id>?shop=<slug> to show "Table 3" and
// to know whether the table is still taking orders.
import { NextRequest, NextResponse } from "next/server";
import { withShop } from "@/lib/shopRoute";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const GET = withShop("public", async (
  _req: NextRequest,
  { params }: { params: { id: string } }
) => {
  try {
    const id = params?.id;
    if (!id || id.length > 64) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }
    const table = await prisma.diningTable.findUnique({
      where: { id },
      select: { id: true, label: true, active: true },
    });
    if (!table) {
      return NextResponse.json({ error: "Table not found" }, { status: 404 });
    }
    return NextResponse.json({ table });
  } catch (e) {
    console.error("[GET /api/tables/[id]]", e);
    return NextResponse.json({ error: "Failed to fetch table" }, { status: 500 });
  }
});
