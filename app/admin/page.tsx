'use client';

// ─── All shops (platform admin) ──────────────────────────────────────────────
// Every shop served from this URL, with a few live numbers each. "Open console"
// switches the admin's console to that shop (cookie set by the switch route)
// and lands on its dashboard. Middleware keeps this page admin-only.

import { useCallback, useEffect, useState } from "react";
import {
  Loader2, AlertCircle, RefreshCw, Store, Copy, Check, ExternalLink, ArrowRight, Terminal, Undo2,
} from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { BottomNav } from "@/components/BottomNav";
import { useSessionGuard } from "@/hooks/useSessionGuard";
import { useMe, customerMenuUrl } from "@/lib/shopClient";

type ShopStats = { menuItems: number; tables: number; staff: number; ordersToday: number };

type AdminShop = {
  slug: string;
  name: string;
  localName: string | null;
  tagline: string | null;
  active: boolean;
  schemaName: string;
  stats: ShopStats | null;
};

const HAS_DEVANAGARI = /[\u0900-\u097F]/;

const SMALL_BTN =
  "h-8 px-2.5 rounded-lg border border-[var(--border-warm)] text-xs font-semibold text-[var(--brown)] hover:bg-[var(--hover-warm)] transition-colors inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-[var(--gold-bg)] border border-[var(--border-warm)] px-2 py-2 text-center">
      <p className="text-lg font-bold text-[var(--maroon-deep)] leading-none">{value}</p>
      <p className="text-[10px] text-[var(--muted-warm)] uppercase tracking-wide mt-1">{label}</p>
    </div>
  );
}

function ShopCard({
  shop, origin, current, switching, onOpen,
}: {
  shop: AdminShop;
  origin: string;
  current: boolean;
  switching: boolean;
  onOpen: (slug: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const url = origin ? customerMenuUrl(origin, shop.slug) : "";
  const title = shop.localName || shop.name;
  const deva = HAS_DEVANAGARI.test(title);

  const copy = async () => {
    if (url && (await copyText(url))) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className={`card-warm p-5 flex flex-col ${current ? "ring-2 ring-[var(--amber-brand)]" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className={`font-bold text-lg text-[var(--maroon-deep)] truncate ${deva ? "font-deva" : ""}`}>{title}</h3>
          {shop.localName && shop.localName !== shop.name && (
            <p className="text-xs text-[var(--brown)] truncate">{shop.name}</p>
          )}
          <p className="text-[11px] text-[var(--muted-warm)] font-mono mt-1">{shop.slug}</p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {current && (
            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-[var(--amber-brand)] text-[var(--maroon-deep)]">
              You&apos;re here
            </span>
          )}
          {!shop.active && (
            <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-gray-100 text-gray-500">Inactive</span>
          )}
        </div>
      </div>

      {shop.tagline && <p className="text-xs text-[var(--muted-warm)] mt-2">{shop.tagline}</p>}

      {shop.stats ? (
        <div className="grid grid-cols-4 gap-2 mt-4">
          <Stat label="Menu" value={shop.stats.menuItems} />
          <Stat label="Tables" value={shop.stats.tables} />
          <Stat label="Staff" value={shop.stats.staff} />
          <Stat label="Today" value={shop.stats.ordersToday} />
        </div>
      ) : (
        <p className="mt-4 text-xs text-[var(--muted-warm)] bg-[var(--gold-bg)] border border-[var(--border-warm)] rounded-lg px-3 py-2">
          Numbers unavailable right now (the shop&apos;s data couldn&apos;t be read).
        </p>
      )}

      <div className="mt-4">
        <p className="text-[10px] font-semibold text-[var(--muted-warm)] uppercase tracking-wide mb-1">Customer menu</p>
        <div className="flex items-center gap-1.5">
          <code className="flex-1 min-w-0 truncate text-[11px] bg-[var(--gold-bg)] border border-[var(--border-warm)] rounded-lg px-2 h-8 leading-8 text-[var(--ink)]">
            {url || "…"}
          </code>
          <button onClick={copy} disabled={!url} className={SMALL_BTN} title="Copy link" aria-label="Copy customer menu link">
            {copied ? <Check size={13} className="text-[var(--success-brand)]" /> : <Copy size={13} />}
          </button>
          <a
            href={url || undefined}
            target="_blank"
            rel="noopener noreferrer"
            className={`${SMALL_BTN} ${url ? "" : "pointer-events-none opacity-40"}`}
            title="Open the customer menu"
            aria-label="Open the customer menu"
          >
            <ExternalLink size={13} />
          </a>
        </div>
      </div>

      <button
        onClick={() => onOpen(shop.slug)}
        disabled={!shop.active || switching}
        className="btn-amber mt-4 h-10 w-full text-sm flex items-center justify-center gap-2 rounded-lg"
      >
        {switching ? <Loader2 size={14} className="animate-spin" /> : <ArrowRight size={14} />}
        {current ? "Go to console" : "Open console"}
      </button>
    </div>
  );
}

export default function AdminShopsPage() {
  useSessionGuard();
  const me = useMe();
  const [shops, setShops] = useState<AdminShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [switching, setSwitching] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => { setOrigin(window.location.origin); }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/shops", { cache: "no-store" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't load shops");
      setShops(d.shops || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load shops");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /** slug = a shop to work in · null = back to the admin's own shop. */
  const openConsole = async (slug: string | null) => {
    setSwitching(slug ?? "__own__");
    setError("");
    try {
      const res = await fetch("/api/admin/shops/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't switch shop");
      window.location.href = "/dashboard";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't switch shop");
      setSwitching(null);
    }
  };

  const currentSlug = me?.shop?.slug ?? null;
  const activeCount = shops.filter((s) => s.active).length;

  return (
    <div className="flex min-h-screen bg-[var(--gold-bg)]">
      <Sidebar />
      <main className="flex-1 min-w-0 pb-20 lg:pb-0">

        <header className="sticky top-0 z-10 bg-[var(--gold-bg)] border-b border-[var(--border-warm)] px-4 lg:px-8 py-4 flex items-center justify-between gap-3">
          <div className="pl-10 lg:pl-0 min-w-0">
            <h1 className="text-xl font-bold text-[var(--maroon-deep)]">All shops</h1>
            <p className="text-xs text-[var(--muted-warm)]">
              {loading ? "Loading…" : `${shops.length} ${shops.length === 1 ? "shop" : "shops"} · ${activeCount} active · each with its own data`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => openConsole(null)}
              disabled={!!switching}
              className={`${SMALL_BTN} h-9 hidden sm:inline-flex`}
              title="Go back to the shop your account belongs to"
            >
              {switching === "__own__" ? <Loader2 size={13} className="animate-spin" /> : <Undo2 size={13} />} My own shop
            </button>
            <button onClick={load} disabled={loading} className={`${SMALL_BTN} h-9`} title="Refresh numbers" aria-label="Refresh">
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </header>

        <div className="p-4 lg:p-8 space-y-5 max-w-6xl">
          {error && (
            <div className="flex gap-2 bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-500" />
              {error}
            </div>
          )}

          {loading && shops.length === 0 ? (
            <div className="flex justify-center py-20">
              <Loader2 size={30} className="text-[var(--amber-brand)] animate-spin" />
            </div>
          ) : shops.length === 0 && !error ? (
            <div className="card-warm p-10 text-center">
              <Store size={26} className="mx-auto text-[var(--amber-brand)]" />
              <p className="mt-2 font-bold text-[var(--maroon-deep)]">No shops found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {shops.map((s) => (
                <ShopCard
                  key={s.slug}
                  shop={s}
                  origin={origin}
                  current={s.slug === currentSlug}
                  switching={switching === s.slug}
                  onOpen={openConsole}
                />
              ))}
            </div>
          )}

          <button
            onClick={() => openConsole(null)}
            disabled={!!switching}
            className={`${SMALL_BTN} h-9 w-full justify-center sm:hidden`}
          >
            {switching === "__own__" ? <Loader2 size={13} className="animate-spin" /> : <Undo2 size={13} />} Back to my own shop
          </button>

          {/* How to add a shop */}
          <div className="card-warm p-5">
            <h3 className="font-bold text-[var(--maroon-deep)] text-sm mb-3 pb-3 border-b border-[var(--border-warm)] flex items-center gap-2">
              <span className="text-[var(--amber-brand)]"><Terminal size={15} /></span>
              Adding a new shop
            </h3>
            <div className="text-sm text-[var(--ink)] space-y-2">
              <p>
                From the <code className="bg-[var(--gold-bg)] px-1 rounded">abhinandan-app</code> folder, run:
              </p>
              <pre className="bg-[var(--maroon-deep)] text-[var(--gold-pale)] text-xs rounded-lg px-3 py-2.5 overflow-x-auto">npx tsx scripts/shops/create-shop.ts</pre>
              <p className="text-xs text-[var(--muted-warm)]">
                The admin&apos;s handbook lists its options and what it sets up. Once added, the shop shows up here
                on the same URL as every other shop.
              </p>
              <p className="text-xs text-[var(--muted-warm)]">
                Switching shops only changes which console you are looking at. Each shop&apos;s menu, orders, tables and staff stay separate.
              </p>
            </div>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
