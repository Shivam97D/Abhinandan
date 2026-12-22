// ── Print bridge relay ───────────────────────────────────────────────────────
// Lets the POS (which may be run from an iPhone — no WebUSB/Bluetooth in iOS
// Safari) hand a bill off to a second device that actually holds the thermal
// printer (e.g. an Android phone running /print-connect). Both sides join the
// same Supabase realtime channel: the POS broadcasts a "job" whenever a bill
// needs printing and it has no printer of its own connected; the bridge device
// tracks presence so the POS can show whether anyone is listening, and prints
// every job it receives.
import type { ReceiptData } from "@/lib/escpos";
import { rt } from "@/lib/demoShop";

export const PRINT_BRIDGE_CHANNEL = rt("print-bridge");

export type PrintJob = ReceiptData & { jobId: string };
