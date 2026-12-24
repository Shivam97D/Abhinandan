"use client";
// ─── Which shop is this page for? (browser side) ────────────────────────────
// Staff pages:    the signed-in account's shop, from /api/users/me (useStaffShop).
// Customer pages: the shop in the URL, ?shop=<slug>, plus an optional
//                 ?table=<id> from a table QR (useCustomerShop). No ?shop= means
//                 the original shop, so QR codes printed before multi-shop work.
import { useEffect, useState } from "react";
import { DEFAULT_SHOP_SLUG, isShopSlug } from "./demoShop";

export type ShopInfo = {
  slug: string;
  name: string;
  localName: string | null;
  tagline: string | null;
  /** The shop has its own UPI id, so customers may choose "Pay via UPI". */
  upiReady?: boolean;
};

export type MeUser = {
  id: string;
  name: string;
  role: string;
  supabaseId?: string | null;
  sessionToken?: string | null;
};

export type MeResponse = {
  user: MeUser | null;
  shop?: ShopInfo;
  isPlatformAdmin?: boolean;
  /** Every shop — only sent to a platform admin. */
  shops?: ShopInfo[];
};

let mePromise: Promise<MeResponse> | null = null;

/** /api/users/me, fetched once per page load and shared by every caller. */
export function fetchMe(force = false): Promise<MeResponse> {
  if (!mePromise || force) {
    mePromise = fetch("/api/users/me", { cache: "no-store" })
      .then((r) => r.json() as Promise<MeResponse>)
      .catch(() => ({ user: null }) as MeResponse);
  }
  return mePromise;
}

export function useMe(): MeResponse | null {
  const [me, setMe] = useState<MeResponse | null>(null);
  useEffect(() => {
    let live = true;
    fetchMe().then((d) => { if (live) setMe(d); });
    return () => { live = false; };
  }, []);
  return me;
}

/** The signed-in staff member's shop (null until loaded). */
export function useStaffShop(): ShopInfo | null {
  return useMe()?.shop ?? null;
}

// ─── Customer pages ──────────────────────────────────────────────────────────

export type CustomerShop = {
  /** Shop slug from ?shop= (default: the original shop). */
  shop: string;
  /** DiningTable id from ?table=, or null for counter / takeaway orders. */
  table: string | null;
  /** False during the first render, before the URL has been read. */
  ready: boolean;
};

export function readCustomerParams(search?: string): { shop: string; table: string | null } {
  const q = new URLSearchParams(search ?? (typeof window !== "undefined" ? window.location.search : ""));
  const shop = q.get("shop");
  const table = q.get("table");
  return {
    shop: isShopSlug(shop) ? shop : DEFAULT_SHOP_SLUG,
    table: table && /^[A-Za-z0-9_-]{1,64}$/.test(table) ? table : null,
  };
}

/** Read ?shop= and ?table= on the client (no Suspense boundary needed). */
export function useCustomerShop(): CustomerShop {
  const [state, setState] = useState<CustomerShop>({ shop: DEFAULT_SHOP_SLUG, table: null, ready: false });
  useEffect(() => {
    setState({ ...readCustomerParams(), ready: true });
  }, []);
  return state;
}

/**
 * Build a query string that carries the shop (and table) through customer
 * links and API calls: shopQuery("swarajya", { table: "t1" }) → "?shop=swarajya&table=t1".
 * Extra keys with null/undefined values are skipped.
 */
export function shopQuery(shop: string, extra: Record<string, string | number | null | undefined> = {}): string {
  const q = new URLSearchParams({ shop });
  for (const [k, v] of Object.entries(extra)) {
    if (v !== null && v !== undefined && v !== "") q.set(k, String(v));
  }
  return `?${q.toString()}`;
}

const shopInfoCache = new Map<string, Promise<ShopInfo | null>>();

/** Public shop identity (name, local-language name, tagline) for a slug. */
export function fetchShopInfo(slug: string): Promise<ShopInfo | null> {
  let p = shopInfoCache.get(slug);
  if (!p) {
    p = fetch(`/api/settings${shopQuery(slug)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d?.shop ? ({ ...(d.shop as ShopInfo), upiReady: !!d.settings?.upiId } as ShopInfo) : null))
      .catch(() => null);
    shopInfoCache.set(slug, p);
  }
  return p;
}

export function useShopInfo(slug: string | null | undefined): ShopInfo | null {
  const [info, setInfo] = useState<ShopInfo | null>(null);
  useEffect(() => {
    if (!slug) return;
    let live = true;
    fetchShopInfo(slug).then((s) => { if (live) setInfo(s); });
    return () => { live = false; };
  }, [slug]);
  return info;
}

/** The customer-facing URL for a shop's menu (optionally for one table). */
export function customerMenuUrl(origin: string, shop: string, tableId?: string | null): string {
  return `${origin}/order${shopQuery(shop, { table: tableId ?? undefined })}`;
}
