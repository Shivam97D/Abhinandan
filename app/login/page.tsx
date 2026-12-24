'use client';

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, LayoutDashboard, UtensilsCrossed, ChefHat, Smartphone, ArrowRight, Armchair } from "lucide-react";
import { TeaCupIcon } from "@/components/Logo";
import { createClient } from "@/utils/supabase/client";
import {
  IS_DEMO_SHOP,
  DEMO_ACCOUNTS,
  DEMO_PASSWORD,
  DEMO_TABLE_ID,
  DEFAULT_SHOP_SLUG,
  authRole,
  authShop,
  belongsToThisShop,
  isShopSlug,
  loginEmail,
  type DemoAccount,
} from "@/lib/demoShop";
import { shopQuery, useShopInfo } from "@/lib/shopClient";

// Public URL of the shared demo shop (a separate deployment). Set on the live
// deployment so its login page can send prospective customers there.
const DEMO_SHOP_URL = (process.env.NEXT_PUBLIC_DEMO_URL || "").replace(/\/+$/, "");

/** The shop last signed in on this device — brands the login page next time. */
const LAST_SHOP_KEY = "nyh_last_shop";

const HAS_DEVANAGARI = /[\u0900-\u097F]/;

/** The original shop's brand copy (also the demo deployment's, which is a copy of it). */
const NYAHARI_BRAND = {
  name: "न्याहारी",
  sub: "Snacks Centre",
  pills: [
    { v: "Full", l: "Nasta Centre" },
    { v: "Fresh", l: "Daily Snacks" },
    { v: "Best", l: "Local Quality" },
  ],
};

/** Neutral pills for every other shop (a hotel, a café, a snacks counter …). */
const SHOP_PILLS = [
  { v: "Table QR", l: "Ordering" },
  { v: "Live", l: "Kitchen" },
  { v: "Fast", l: "Billing" },
];

const DEMO_ICONS: Record<DemoAccount["role"], typeof LayoutDashboard> = {
  owner: LayoutDashboard,
  snacks_staff: UtensilsCrossed,
  section_manager: ChefHat,
};

const ROLE_ROUTES: Record<string, string> = {
  owner:           "/dashboard",
  section_manager: "/serving",
  snacks_staff:    "/counter",
};

/**
 * The demo shop's roles as one-tap cards. On the demo deployment a tap signs in
 * right here (`onPick`); on the live deployment (`demoUrl`) each card opens the
 * demo already signed in as that role (/login?as=…), or its customer menu.
 */
function DemoAccountCards({
  onPick,
  loading = false,
  busy = null,
  demoUrl = "",
}: {
  onPick?: (acc: DemoAccount) => void;
  loading?: boolean;
  busy?: string | null;
  demoUrl?: string;
}) {
  const cardClass =
    "w-full flex items-center gap-3 rounded-xl border border-[var(--border-warm)] bg-white px-3 py-2.5 text-left hover:border-[var(--amber-brand)] hover:shadow-sm transition-all disabled:opacity-60";
  const customerClass =
    "w-full flex items-center gap-3 rounded-xl border border-dashed border-[var(--amber-brand)] bg-[var(--amber-brand)]/5 px-3 py-2.5 text-left hover:bg-[var(--amber-brand)]/10 transition-all";

  const staffBody = (acc: DemoAccount) => {
    const Icon = DEMO_ICONS[acc.role];
    return (
      <>
        <span className="w-9 h-9 shrink-0 rounded-lg grid place-items-center bg-[var(--maroon-deep)] text-[var(--gold-pale)]">
          <Icon size={17} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-[var(--maroon-deep)] leading-tight">{acc.title}</span>
          <span className="block text-[11px] text-[var(--muted-warm)] leading-snug truncate">{acc.subtitle}</span>
          <span className="block text-[11px] font-mono text-[var(--brown)] mt-0.5">
            {acc.username} · {DEMO_PASSWORD}
          </span>
        </span>
        <span className="text-xs font-bold text-[var(--amber-brand)] shrink-0">
          {busy === acc.username ? "…" : <ArrowRight size={16} />}
        </span>
      </>
    );
  };

  const customers = [
    { href: "/order", icon: Smartphone, title: "Customer", sub: "Scan-and-order menu, token & live status" },
    { href: `/order?table=${DEMO_TABLE_ID}`, icon: Armchair, title: "Customer at Table 2", sub: "Table QR: the order is served to that table" },
  ];

  return (
    <div className="space-y-2">
      {DEMO_ACCOUNTS.map((acc) =>
        demoUrl ? (
          <a key={acc.username} href={`${demoUrl}/login?as=${acc.username}`} className={cardClass}>
            {staffBody(acc)}
          </a>
        ) : (
          <button key={acc.username} type="button" disabled={loading} onClick={() => onPick?.(acc)} className={cardClass}>
            {staffBody(acc)}
          </button>
        ),
      )}
      {customers.map((c) => {
        const Icon = c.icon;
        const body = (
          <>
            <span className="w-9 h-9 shrink-0 rounded-lg grid place-items-center bg-[var(--amber-brand)] text-[var(--maroon-deep)]">
              <Icon size={17} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold text-[var(--maroon-deep)] leading-tight">{c.title}</span>
              <span className="block text-[11px] text-[var(--muted-warm)] leading-snug">{c.sub}</span>
              <span className="block text-[11px] font-mono text-[var(--brown)] mt-0.5">no login needed</span>
            </span>
            <ArrowRight size={16} className="text-[var(--amber-brand)] shrink-0" />
          </>
        );
        return demoUrl ? (
          <a key={c.title} href={`${demoUrl}${c.href}`} className={customerClass}>{body}</a>
        ) : (
          <Link key={c.title} href={c.href} className={customerClass}>{body}</Link>
        );
      })}
    </div>
  );
}

function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [demoBusy, setDemoBusy] = useState<string | null>(null);
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason");

  // Which shop this login page wears: ?shop=<slug>, else the shop last signed in
  // on this device, else the original shop. Read after mount (localStorage), so
  // nothing shop-specific renders until it is known. The demo is always Nyahari's copy.
  const shopParam = searchParams.get("shop");
  const [brandSlug, setBrandSlug] = useState<string | null>(IS_DEMO_SHOP ? DEFAULT_SHOP_SLUG : null);
  useEffect(() => {
    if (IS_DEMO_SHOP) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem(LAST_SHOP_KEY); } catch { /* storage blocked */ }
    setBrandSlug(isShopSlug(shopParam) ? shopParam : isShopSlug(saved) ? saved : DEFAULT_SHOP_SLUG);
  }, [shopParam]);
  const isNyahari = brandSlug === DEFAULT_SHOP_SLUG;
  const fetchedInfo = useShopInfo(brandSlug && !isNyahari ? brandSlug : null);
  const brandInfo = fetchedInfo && fetchedInfo.slug === brandSlug ? fetchedInfo : null;
  const brandName = isNyahari ? NYAHARI_BRAND.name : brandInfo ? brandInfo.localName || brandInfo.name : "";
  const brandSub = isNyahari
    ? NYAHARI_BRAND.sub
    : brandInfo ? brandInfo.tagline || (brandInfo.localName ? brandInfo.name : "") : "";
  const brandPills = isNyahari ? NYAHARI_BRAND.pills : SHOP_PILLS;
  // Customer / signup links carry the shop, so they open that shop's menu / signup.
  const brandQuery = !IS_DEMO_SHOP && brandSlug ? shopQuery(brandSlug) : "";

  // Demo shop: make sure the shared shop is restored and its history is current
  // before the visitor picks a role (cheap, throttled server-side).
  useEffect(() => {
    if (!IS_DEMO_SHOP) return;
    fetch("/api/demo/ensure", { method: "POST" }).catch(() => {});
  }, []);

  // Demo shop: /login?as=<owner|counter|kitchen> (the role cards on the live
  // login page link here) fills that account in and signs straight in.
  const asAccount = IS_DEMO_SHOP ? searchParams.get("as") : null;
  useEffect(() => {
    const acc = DEMO_ACCOUNTS.find((a) => a.username === asAccount);
    if (acc) signInAsDemo(acc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asAccount]);

  const signIn = async (user: string, pass: string) => {
    setLoading(true);
    setError("");

    const supabase = createClient();
    const email = loginEmail(user);
    const isDemoAccount = IS_DEMO_SHOP && DEMO_ACCOUNTS.some((a) => a.username === user.toLowerCase().trim());

    let { data, error: authError } = await supabase.auth.signInWithPassword({ email, password: pass });

    // Demo logins are public, so a visitor may have changed one's password.
    // Ask the server to re-apply the published password once, then retry.
    if (authError && isDemoAccount && pass === DEMO_PASSWORD) {
      await fetch("/api/demo/ensure", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repair: true }),
      }).catch(() => {});
      ({ data, error: authError } = await supabase.auth.signInWithPassword({ email, password: pass }));
    }

    // An account from the other shop (demo vs live) can never sign in here.
    const wrongShop = !authError && !belongsToThisShop(data.user);
    if (wrongShop) await supabase.auth.signOut().catch(() => {});

    if (authError || wrongShop) {
      setLoading(false);
      setDemoBusy(null);
      setError("Invalid username or password");
      return;
    }

    const role = authRole(data.user) || "pending";

    // Remember this device's shop, so the next visit to /login wears its brand.
    if (!IS_DEMO_SHOP) {
      try { localStorage.setItem(LAST_SHOP_KEY, authShop(data.user)); } catch { /* storage blocked */ }
    }

    // Register a single-session token for the POS / server account only — one
    // active POS login at a time. Owner & manager are multi-device.
    if (!IS_DEMO_SHOP && role === "snacks_staff" && email !== "admin@abhinandan.in") {
      // Pass the freshly-issued access token explicitly so the endpoint never
      // depends on the login cookie being propagated yet (that race is what
      // caused false logouts on a second device). Clear any stale token so a
      // failed sync can't leave localStorage out of step with the DB.
      try {
        const accessToken = data.session?.access_token ?? "";
        const sRes = await fetch("/api/auth/session", {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const j = sRes.ok ? await sRes.json().catch(() => null) : null;
        if (j?.sessionToken) {
          localStorage.setItem("owner_session_token", j.sessionToken);
        } else {
          localStorage.removeItem("owner_session_token");
        }
      } catch (err) {
        console.error("Failed to establish session token:", err);
        localStorage.removeItem("owner_session_token");
      }
    }

    // Unknown / pending role → no workspace yet; send to the approval screen.
    router.push(ROLE_ROUTES[role] ?? "/pending");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) { setError("Enter username and password"); return; }
    await signIn(username, password);
  };

  // One tap on a demo role card fills the form (so the credentials are visible)
  // and signs straight in.
  const signInAsDemo = async (acc: DemoAccount) => {
    setUsername(acc.username);
    setPassword(DEMO_PASSWORD);
    setDemoBusy(acc.username);
    await signIn(acc.username, DEMO_PASSWORD);
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row">

      {/* ── Left: brand panel ────────────────────────────── */}
      <div
        className="relative overflow-hidden text-[var(--gold-pale)] p-10 md:p-14 flex flex-col md:w-1/2 min-h-[280px] md:min-h-screen"
        style={{ background: "var(--maroon-deep)" }}
      >
        {/* CSS animated background instead of external video */}
        <div className="absolute inset-0 heritage-texture opacity-60" />
        <div
          className="absolute inset-0"
          style={{
            background: `
              radial-gradient(ellipse 80% 60% at 20% 80%, rgba(232,146,10,0.12) 0%, transparent 60%),
              radial-gradient(ellipse 60% 80% at 80% 20%, rgba(74,20,20,0.6) 0%, transparent 70%)
            `,
          }}
        />

        {/* Content */}
        <div className="relative z-10 flex flex-col h-full">
          <div className="flex items-center gap-3">
            <TeaCupIcon className="w-10 h-10 text-[var(--amber-brand)]" />
            <div className="min-w-0">
              <span
                className="font-bold text-2xl text-[var(--gold-pale)] leading-none block"
                style={{
                  fontFamily: !brandName || HAS_DEVANAGARI.test(brandName)
                    ? "var(--font-deva, 'Noto Serif Devanagari', serif)"
                    : undefined,
                }}
              >
                {brandName || "\u00A0"}
              </span>
              <span className="text-xs text-[var(--gold-pale)]/50 tracking-wider uppercase">{brandSub || "\u00A0"}</span>
            </div>
            {IS_DEMO_SHOP && (
              <span className="ml-1 self-start rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider bg-[var(--amber-brand)] text-[var(--maroon-deep)]">
                DEMO SHOP
              </span>
            )}
          </div>

          <div className="flex-1 flex flex-col justify-center mt-10 md:mt-0">
            <h2 className="text-3xl md:text-4xl font-bold leading-snug text-[var(--gold-pale)] max-w-xs">
              Every plate<br />tells a story
            </h2>
            <div className="h-0.5 w-12 bg-[var(--amber-brand)] my-6" />
            <p className="text-sm text-[var(--gold-pale)]/60 max-w-xs leading-relaxed">
              {isNyahari ? (
                <>Serving Maharashtra&apos;s finest snacks.<br />Fresh, delicious, always on time.</>
              ) : brandInfo ? (
                <>Welcome to {brandInfo.name}.<br />Freshly made, served right on time.</>
              ) : (
                <>{"\u00A0"}<br />{"\u00A0"}</>
              )}
            </p>
          </div>

          <div className={`grid grid-cols-3 gap-3 mt-8 ${brandSlug ? "" : "invisible"}`}>
            {brandPills.map((s) => (
              <div key={s.l} className="rounded-xl p-3 text-center" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(245,215,158,0.12)" }}>
                <div className="font-bold text-base text-[var(--gold-pale)] leading-none">{s.v}</div>
                <div className="text-[10px] text-[var(--gold-pale)]/40 mt-1">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right: login form ─────────────────────────────── */}
      <div className="flex-1 bg-[var(--gold-bg)] flex items-center justify-center p-8 md:overflow-y-auto">
        <form onSubmit={handleSubmit} className="w-full max-w-[360px]">

          {reason === "session_expired" && (
            <div className="mb-6 text-sm text-[#A16207] bg-yellow-50 border border-yellow-200 rounded-xl p-3.5 text-left">
              💡 <b>Logged out:</b> Your account was logged in from another device.
            </div>
          )}

          <div className="mb-8">
            <h1 className="text-2xl font-bold text-[var(--maroon-deep)]">{IS_DEMO_SHOP ? "Explore the Demo Shop" : "Welcome Back"}</h1>
            <p className="text-sm text-[var(--muted-warm)] mt-1">
              {IS_DEMO_SHOP ? "Pick a role below, or sign in with a demo account" : "Sign in to your staff panel"}
            </p>
            <div className="h-0.5 w-10 bg-[var(--amber-brand)] mt-3" />
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5 uppercase tracking-wide">
                Username
              </label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={IS_DEMO_SHOP ? "owner, counter or kitchen" : "your username"}
                autoComplete="username"
                className="w-full h-12 px-4 bg-white border border-[var(--border-warm)] rounded-lg text-[var(--ink)] focus:border-[var(--brown)] focus:ring-2 focus:ring-[var(--amber-brand)]/20 outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5 uppercase tracking-wide">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full h-12 px-4 pr-11 bg-white border border-[var(--border-warm)] rounded-lg text-[var(--ink)] focus:border-[var(--brown)] focus:ring-2 focus:ring-[var(--amber-brand)]/20 outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPw(!showPw)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-warm)] hover:text-[var(--brown)] transition-colors"
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
            )}

            <label className="flex items-center gap-2 text-sm text-[var(--ink)] cursor-pointer select-none">
              <input type="checkbox" className="w-4 h-4 rounded accent-[var(--amber-brand)]" />
              Remember me
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-amber w-full h-12 text-sm mt-6 flex items-center justify-center rounded-lg"
          >
            {loading ? "Signing in…" : "Sign In →"}
          </button>

          <p className="mt-4 text-xs text-[var(--muted-warm)] text-center">
            Role is auto-detected from your username
          </p>

          {IS_DEMO_SHOP ? (
            /* ── Demo accounts: tap a role to sign straight in ─────────────── */
            <div className="mt-6 pt-5 border-t border-[var(--border-warm)]">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--ink)]">Demo accounts</p>
              <p className="text-[11px] text-[var(--muted-warm)] mt-0.5 mb-3">
                Tap a role to sign in. Password for every staff role: <b className="font-mono text-[var(--maroon-deep)]">{DEMO_PASSWORD}</b>
              </p>
              <DemoAccountCards loading={loading} busy={demoBusy} onPick={signInAsDemo} />

              <div className="mt-4 text-[11px] leading-relaxed text-[var(--muted-warm)] bg-white/70 border border-[var(--border-warm)] rounded-xl p-3">
                <b className="text-[var(--ink)]">One shared shop.</b> Everyone who opens this demo uses the same sample shop, so an
                order placed as <b>Customer</b> appears live for the <b>Owner</b>, <b>POS</b> and <b>Kitchen</b>. Try the customer
                menu on your phone and the owner dashboard on your laptop. Sample data only, no real payments, and it resets daily.
              </div>
              <Link href="/credits" className="block mt-3 text-center text-[11px] text-[var(--muted-warm)] hover:text-[var(--brown)]">
                Food photo credits
              </Link>
            </div>
          ) : (
            <>
              <Link
                href={`/signup${brandQuery}`}
                className="block mt-4 text-center text-sm font-semibold text-[var(--brown)] hover:text-[var(--maroon-deep)] transition-colors"
              >
                New staff? Create an account →
              </Link>

              <Link
                href={`/order${brandQuery}`}
                className="block mt-3 text-center text-sm text-[var(--brown)] hover:text-[var(--maroon-deep)] transition-colors"
              >
                Customer? Tap here to order ↗
              </Link>

              {/* ── Product demo: every role, one tap away (opens the separate demo shop) ── */}
              {DEMO_SHOP_URL && (
                <div className="mt-8 pt-6 border-t border-[var(--border-warm)]">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--ink)]">Try the demo</p>
                  <p className="text-[11px] text-[var(--muted-warm)] mt-0.5 mb-3">
                    Just exploring? Tap a role: the sample shop opens already signed in. Password for every
                    demo role: <b className="font-mono text-[var(--maroon-deep)]">{DEMO_PASSWORD}</b>. Nothing real is touched.
                  </p>
                  <DemoAccountCards demoUrl={DEMO_SHOP_URL} />
                </div>
              )}
            </>
          )}
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500 font-medium">Loading login…</div>}>
      <LoginForm />
    </Suspense>
  );
}
