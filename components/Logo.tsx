"use client";
import { useEffect, useState, type SVGProps } from "react";
import Link from "next/link";
import { fetchMe, type ShopInfo } from "@/lib/shopClient";

export function TeaCupIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...props}
    >
      <path d="M22 10c-2 3 2 5 0 8" opacity="0.7" />
      <path d="M32 8c-2 3 2 5 0 8" opacity="0.7" />
      <path d="M42 10c-2 3 2 5 0 8" opacity="0.7" />
      <path d="M12 24h36l-3 24a6 6 0 0 1-6 5H21a6 6 0 0 1-6-5L12 24z" />
      <path d="M48 30c6 0 8 4 8 8s-2 8-8 8" />
      <path d="M8 56h44" />
    </svg>
  );
}

type LogoProps = {
  variant?: "light" | "dark";
  size?: number;
  withCup?: boolean;
  href?: string;
  /**
   * Whose name to show. Customer pages pass the shop from their URL; leave it
   * out on staff pages to show the signed-in account's shop.
   */
  shop?: ShopInfo | null;
};

const HAS_DEVANAGARI = /[\u0900-\u097F]/;

/** The shop's display name: its local-language name if it has one. */
export function shopDisplayName(shop: ShopInfo | null | undefined): string {
  return shop?.localName || shop?.name || "";
}

/** Browser-tab title for a shop: "न्याहारी · Nyahari Snacks Centre" (just the name when there's no separate local name). */
export function shopTabTitle(shop: ShopInfo | null | undefined): string {
  const display = shopDisplayName(shop);
  const name = shop?.name || "";
  if (!display) return "";
  return name && name !== display ? `${display} · ${name}` : display;
}

export function Logo({ variant = "dark", size = 32, withCup = true, href, shop }: LogoProps) {
  const color = variant === "light" ? "text-[var(--gold-pale)]" : "text-[var(--maroon-deep)]";
  const [ownShop, setOwnShop] = useState<ShopInfo | null>(null);
  useEffect(() => {
    if (shop !== undefined) return;
    let live = true;
    fetchMe().then((d) => { if (live) setOwnShop(d.shop ?? null); });
    return () => { live = false; };
  }, [shop]);
  const shown = shop !== undefined ? shop : ownShop;
  const label = shopDisplayName(shown);
  const deva = HAS_DEVANAGARI.test(label);

  // Keep the browser tab in step with the shop shown (the static metadata title
  // is shop-neutral). Runs on the client only, and only when the title changes.
  const tabTitle = shopTabTitle(shown);
  useEffect(() => {
    if (tabTitle && document.title !== tabTitle) document.title = tabTitle;
  }, [tabTitle]);
  const inner = (
    <div className={`flex items-center gap-2 min-w-0 ${color}`}>
      {withCup && <TeaCupIcon style={{ width: size, height: size, flexShrink: 0 }} />}
      <span
        // Padding (offset by negative margin) gives Devanagari marks above the
        // headline (ॉ, े, ी) room inside the clipped box, so they aren't cut off.
        className="font-bold leading-none truncate py-[0.25em] -my-[0.25em]"
        style={{
          fontFamily: deva ? "var(--font-deva, 'Noto Serif Devanagari', serif)" : undefined,
          fontSize: size * (deva ? 0.85 : 0.72),
          minHeight: size * 0.85,
        }}
      >
        {label || "\u00A0"}
      </span>
    </div>
  );
  if (href) return <Link href={href} className={`flex items-center ${color} hover:opacity-90 transition-opacity`}>{inner}</Link>;
  return inner;
}
