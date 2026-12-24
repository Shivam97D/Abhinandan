"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { TeaCupIcon } from "@/components/Logo";
import { IS_DEMO_SHOP, isShopSlug } from "@/lib/demoShop";
import { shopQuery } from "@/lib/shopClient";

/** The customer menu of the shop this visitor was on (?shop= in the URL, else
 *  the shop last signed in on this device); plain /order when unknown. */
function useShopMenuHref(): string {
  const [href, setHref] = useState("/order");
  useEffect(() => {
    if (IS_DEMO_SHOP) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem("nyh_last_shop"); } catch { /* storage blocked */ }
    const fromUrl = new URLSearchParams(window.location.search).get("shop");
    const slug = isShopSlug(fromUrl) ? fromUrl : isShopSlug(saved) ? saved : null;
    if (slug) setHref(`/order${shopQuery(slug)}`);
  }, []);
  return href;
}

export default function NotFound() {
  const menuHref = useShopMenuHref();
  return (
    <div className="min-h-screen bg-[var(--gold-bg)] flex flex-col items-center justify-center text-center px-6">
      <TeaCupIcon className="w-16 h-16 text-[var(--amber-brand)] mb-4 opacity-60" />
      <p className="text-7xl font-bold text-[var(--maroon-deep)] opacity-20 leading-none mb-4">404</p>
      <h1 className="text-2xl font-bold text-[var(--maroon-deep)] mb-2">Page not found</h1>
      <p className="text-sm text-[var(--muted-warm)] mb-8 max-w-xs">
        That page doesn&apos;t exist. It may have moved or been removed.
      </p>
      <div className="flex flex-col sm:flex-row gap-3">
        <Link
          href={menuHref}
          className="btn-amber h-11 px-6 rounded-xl text-sm font-semibold flex items-center justify-center"
        >
          Browse Menu
        </Link>
        <Link
          href="/login"
          className="h-11 px-6 rounded-xl text-sm font-semibold border-2 border-[var(--maroon-deep)] text-[var(--maroon-deep)] flex items-center justify-center hover:bg-[var(--hover-warm)] transition-colors"
        >
          Staff Login
        </Link>
      </div>
    </div>
  );
}
