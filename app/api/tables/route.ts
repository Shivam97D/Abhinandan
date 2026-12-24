// ─── Dine-in tables (owner: manage · owner + POS: list) ─────────────────────
// Each table has its own QR code (/order?shop=<slug>&table=<id>). Middleware
// lets owner + POS read the list and keeps every change owner-only.
import { NextRequest, NextResponse } from "next/server";
import { withShop } from "@/lib/shopRoute";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const MAX_LABEL = 40;
const TABLE_SELECT = { id: true, label: true, sortOrder: true, active: true, createdAt: true } as const;
const DUPLICATE = "A table with that name already exists";

function prismaCode(e: unknown): string | undefined {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}

/** Trimmed label, or an error message for a 400. */
function cleanLabel(raw: unknown): { label: string } | { error: string } {
  if (typeof raw !== "string") return { error: "Table name is required" };
  const label = raw.trim().replace(/\s+/g, " ");
  if (!label) return { error: "Table name is required" };
  if (label.length > MAX_LABEL) return { error: `Table name must be ${MAX_LABEL} characters or fewer` };
  return { label };
}

/** True if another table already uses this name (ignoring case). */
async function nameTaken(label: string, exceptId?: string): Promise<boolean> {
  const clash = await prisma.diningTable.findFirst({
    where: { label: { equals: label, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true },
  });
  return !!clash;
}

export const GET = withShop("staff", async () => {
  try {
    const tables = await prisma.diningTable.findMany({
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
      select: TABLE_SELECT,
    });
    return NextResponse.json({ tables });
  } catch (e) {
    console.error("[GET /api/tables]", e);
    return NextResponse.json({ error: "Failed to fetch tables" }, { status: 500 });
  }
});

export const POST = withShop("staff", async (req: NextRequest) => {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = cleanLabel(body?.label);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

    if (await nameTaken(parsed.label)) {
      return NextResponse.json({ error: DUPLICATE }, { status: 409 });
    }

    const last = await prisma.diningTable.aggregate({ _max: { sortOrder: true } });
    const table = await prisma.diningTable.create({
      data: { label: parsed.label, sortOrder: (last._max.sortOrder ?? -1) + 1 },
      select: TABLE_SELECT,
    });
    return NextResponse.json({ table }, { status: 201 });
  } catch (e) {
    if (prismaCode(e) === "P2002") return NextResponse.json({ error: DUPLICATE }, { status: 409 });
    console.error("[POST /api/tables]", e);
    return NextResponse.json({ error: "Failed to add table" }, { status: 500 });
  }
});

export const PATCH = withShop("staff", async (req: NextRequest) => {
  try {
    const body = await req.json().catch(() => ({}));
    const id = body?.id;
    if (typeof id !== "string" || !id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const data: { label?: string; active?: boolean; sortOrder?: number } = {};

    if (body.label !== undefined) {
      const parsed = cleanLabel(body.label);
      if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
      if (await nameTaken(parsed.label, id)) {
        return NextResponse.json({ error: DUPLICATE }, { status: 409 });
      }
      data.label = parsed.label;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== "boolean") {
        return NextResponse.json({ error: "active must be true or false" }, { status: 400 });
      }
      data.active = body.active;
    }
    if (body.sortOrder !== undefined) {
      const n = Number(body.sortOrder);
      if (!Number.isInteger(n) || n < 0 || n > 100_000) {
        return NextResponse.json({ error: "sortOrder must be a whole number" }, { status: 400 });
      }
      data.sortOrder = n;
    }
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    const table = await prisma.diningTable.update({ where: { id }, data, select: TABLE_SELECT });
    return NextResponse.json({ table });
  } catch (e) {
    const code = prismaCode(e);
    if (code === "P2002") return NextResponse.json({ error: DUPLICATE }, { status: 409 });
    if (code === "P2025") return NextResponse.json({ error: "Table not found" }, { status: 404 });
    console.error("[PATCH /api/tables]", e);
    return NextResponse.json({ error: "Failed to update table" }, { status: 500 });
  }
});

export const DELETE = withShop("staff", async (req: NextRequest) => {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    // Orders keep their tableLabel snapshot; Order.tableId becomes null (onDelete: SetNull).
    await prisma.diningTable.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (e) {
    if (prismaCode(e) === "P2025") return NextResponse.json({ error: "Table not found" }, { status: 404 });
    console.error("[DELETE /api/tables]", e);
    return NextResponse.json({ error: "Failed to delete table" }, { status: 500 });
  }
});
