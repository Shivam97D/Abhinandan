"use client";

// ─── Demo shop UI bits ───────────────────────────────────────────────────────
// Render only on the demo deployment (NEXT_PUBLIC_DEMO_SHOP=1). No floating
// overlay: the demo notice lives inside the owner sidebar, and screens without a
// sidebar (POS, Kitchen, Customer) get a small chip in their own header. Both
// offer "Switch role", which signs out and returns to the demo login page where
// the Owner / POS / Kitchen / Customer shortcuts are.

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { IS_DEMO_SHOP } from "@/lib/demoShop";
import { createClient } from "@/utils/supabase/client";

function useSwitchRole() {
  const [busy, setBusy] = useState(false);
  const switchRole = async () => {
    setBusy(true);
    try {
      await createClient().auth.signOut();
    } catch {
      /* already signed out */
    }
    try {
      localStorage.removeItem("owner_session_token");
    } catch {
      /* ignore */
    }
    window.location.href = "/login";
  };
  return { busy, switchRole };
}

/** Demo notice + "Switch role" shown above the user footer in the sidebar. */
export function DemoSidebarCard() {
  const { busy, switchRole } = useSwitchRole();
  if (!IS_DEMO_SHOP) return null;
  return (
    <div className="mx-3 mb-3 rounded-xl p-3 shrink-0 border border-[var(--amber-brand)]/30 bg-[var(--amber-brand)]/10">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-[var(--amber-brand)] shadow-[0_0_0_3px_rgba(232,146,10,0.25)]" />
        <span className="text-[11px] font-bold tracking-wider text-[var(--gold-pale)]">DEMO SHOP</span>
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-[var(--gold-pale)]/60">
        Shared sample shop, not a real business. Orders sync live across every role.
      </p>
      <button
        onClick={switchRole}
        disabled={busy}
        className="mt-2.5 w-full h-8 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 bg-[var(--amber-brand)] text-[var(--maroon-deep)] hover:brightness-105 transition disabled:opacity-60"
      >
        <RefreshCw size={12} className={busy ? "animate-spin" : ""} />
        Switch role
      </button>
    </div>
  );
}

/** Compact demo chip for headers on screens that have no sidebar. */
export function DemoHeaderChip({ className = "" }: { className?: string }) {
  const { busy, switchRole } = useSwitchRole();
  if (!IS_DEMO_SHOP) return null;
  return (
    <button
      onClick={switchRole}
      disabled={busy}
      title="Demo shop: switch role"
      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full pl-2 pr-2.5 h-7 text-[10px] font-bold tracking-wide bg-[var(--amber-brand)] text-[var(--maroon-deep)] hover:brightness-105 transition disabled:opacity-60 ${className}`}
    >
      <RefreshCw size={11} className={busy ? "animate-spin" : ""} />
      <span>DEMO</span>
      <span className="hidden sm:inline font-semibold opacity-80">· Switch role</span>
    </button>
  );
}
