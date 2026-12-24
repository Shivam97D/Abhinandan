// ─── Dine-in tables (server only) ────────────────────────────────────────────
// Used by both order routes (customer QR + POS) so a table is checked the same
// way everywhere. Runs inside withShop(), so `prisma` is the current shop's DB.
import { prisma } from "./prisma";

export type TableForOrder = { tableId: string | null; tableLabel: string | null };

/**
 * Resolve an optional tableId from an order request.
 *  - none given      → a counter / takeaway order (no table)
 *  - active table    → { tableId, tableLabel } to store on the order
 *  - unknown/retired → an error message for a 400 response
 */
export async function resolveTableForOrder(
  rawTableId: unknown,
): Promise<TableForOrder | { error: string }> {
  if (rawTableId === undefined || rawTableId === null || rawTableId === "") {
    return { tableId: null, tableLabel: null };
  }
  if (typeof rawTableId !== "string" || rawTableId.length > 64) {
    return { error: "Invalid table" };
  }
  const table = await prisma.diningTable.findUnique({
    where: { id: rawTableId },
    select: { id: true, label: true, active: true },
  });
  if (!table || !table.active) {
    return { error: "This table is not taking orders right now. Please ask the staff." };
  }
  return { tableId: table.id, tableLabel: table.label };
}
