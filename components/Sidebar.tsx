'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, UtensilsCrossed, ClipboardList,
  BookOpen, BarChart3, Users, Settings, LogOut, Menu, X, ChefHat,
  Armchair, Building2, ChevronDown, Loader2, Store,
} from "lucide-react";
import { Logo } from "./Logo";
import { useLogout } from "@/hooks/useLogout";
import { createClient } from "@/utils/supabase/client";
import { authRole } from "@/lib/demoShop";
import { DemoSidebarCard } from "@/lib/demo/runtime";
import { useMe, type MeResponse, type ShopInfo } from "@/lib/shopClient";

const items = [
  { href: "/dashboard",        label: "Dashboard",       icon: LayoutDashboard, roles: ["owner"] },
  { href: "/counter",          label: "Snacks POS",      icon: UtensilsCrossed, roles: ["owner", "snacks_staff"] },
  { href: "/serving",          label: "Serving Console",  icon: ChefHat,         roles: ["owner", "section_manager"] },
  { href: "/orders",           label: "Orders",          icon: ClipboardList,   roles: ["owner"] },
  { href: "/menu",             label: "Menu",            icon: BookOpen,        roles: ["owner"] },
  { href: "/tables",           label: "Tables",          icon: Armchair,        roles: ["owner"] },
  { href: "/reports",          label: "Reports",         icon: BarChart3,       roles: ["owner"] },
  { href: "/staff",            label: "Staff",           icon: Users,           roles: ["owner"] },
  { href: "/settings",         label: "Settings",        icon: Settings,        roles: ["owner"] },
];

function NavLinks({ pathname, onNavigate, role }: { pathname: string; onNavigate?: () => void; role: string }) {
  const filtered = items.filter(it => it.roles.includes(role));
  return (
    <>
      {filtered.map((it) => {
        const active = pathname === it.href;
        const Icon = it.icon;
        return (
          <Link
            key={it.href}
            href={it.href}
            onClick={onNavigate}
            className={`flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all ${
              active
                ? "bg-[var(--amber-brand)] text-[var(--maroon-deep)] shadow-sm"
                : "text-[var(--gold-pale)]/75 hover:bg-white/8 hover:text-[var(--gold-pale)]"
            }`}
          >
            <Icon size={16} strokeWidth={active ? 2.2 : 1.5} />
            {it.label}
          </Link>
        );
      })}
    </>
  );
}

function UserFooter({ name, role }: { name: string; role: string }) {
  const logout = useLogout();
  const displayRole = role === "owner" ? "Owner" : role === "section_manager" ? "Manager" : role;
  return (
    <div className="p-4 border-t border-white/10 flex items-center gap-3 shrink-0">
      <div className="w-8 h-8 rounded-full bg-[var(--amber-brand)] text-[var(--maroon-deep)] grid place-items-center font-bold text-sm shrink-0 uppercase">
        {name ? name[0] : "A"}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate text-[var(--gold-pale)] capitalize">{name || "Nyahari"}</p>
        <p className="text-[11px] text-[var(--gold-pale)]/40">{displayRole}</p>
      </div>
      <button
        onClick={async (e) => {
          e.preventDefault();
          await logout();
        }}
        className="text-[var(--gold-pale)]/40 hover:text-[var(--gold-pale)] transition-colors p-1.5 rounded-lg hover:bg-white/10 flex items-center justify-center"
        title="Sign out"
      >
        <LogOut size={15} />
      </button>
    </div>
  );
}

/** Platform admin only: which shop's console this is, a switcher, and "All shops". */
function AdminShopPanel({ me, pathname, onNavigate }: { me: MeResponse; pathname: string; onNavigate?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const current = me.shop?.slug ?? "";
  const listed: ShopInfo[] = me.shops ?? [];
  const options = me.shop && !listed.some((s) => s.slug === me.shop?.slug) ? [me.shop, ...listed] : listed;

  const switchTo = async (slug: string) => {
    if (!slug || slug === current) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/admin/shops/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Couldn't switch shop");
      }
      window.location.href = "/dashboard";
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't switch shop");
      setBusy(false);
    }
  };

  const onAdmin = pathname === "/admin";
  return (
    <div className="mx-3 mt-3 rounded-xl p-2.5 shrink-0 border border-white/10 bg-white/5">
      <label htmlFor={onNavigate ? "shop-switch-mobile" : "shop-switch"}
        className="flex items-center gap-1.5 px-0.5 mb-1.5 text-[10px] font-bold tracking-wider uppercase text-[var(--gold-pale)]/50">
        <Store size={11} /> Shop console
      </label>
      <div className="relative">
        <select
          id={onNavigate ? "shop-switch-mobile" : "shop-switch"}
          value={current}
          disabled={busy || options.length === 0}
          onChange={(e) => switchTo(e.target.value)}
          className="w-full h-8 pl-2.5 pr-7 rounded-lg appearance-none cursor-pointer outline-none bg-white/10 border border-white/15 text-xs font-semibold text-[var(--gold-pale)] focus:border-[var(--amber-brand)] disabled:opacity-60 disabled:cursor-wait"
        >
          {options.map((s) => (
            <option key={s.slug} value={s.slug} className="bg-white text-[var(--ink)]">
              {s.name}
            </option>
          ))}
        </select>
        <span className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--gold-pale)]/60">
          {busy ? <Loader2 size={13} className="animate-spin" /> : <ChevronDown size={13} />}
        </span>
      </div>
      {err && <p className="mt-1 px-0.5 text-[10px] text-red-300">{err}</p>}
      <Link
        href="/admin"
        onClick={onNavigate}
        className={`mt-2 flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
          onAdmin
            ? "bg-[var(--amber-brand)] text-[var(--maroon-deep)] shadow-sm"
            : "text-[var(--gold-pale)]/75 hover:bg-white/8 hover:text-[var(--gold-pale)]"
        }`}
      >
        <Building2 size={14} strokeWidth={onAdmin ? 2.2 : 1.5} />
        All shops
      </Link>
    </div>
  );
}

/** Small "which shop am I in" line under the logo (platform admin only). */
function AdminShopLine({ shop }: { shop?: ShopInfo }) {
  if (!shop) return null;
  return (
    <p className="mt-1.5 text-[10px] leading-tight text-[var(--gold-pale)]/50 truncate" title={`${shop.name} (${shop.slug})`}>
      Viewing: <span className="font-semibold text-[var(--gold-pale)]/80">{shop.name}</span>
    </p>
  );
}

export function Sidebar() {
  const [open, setOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<{ name: string; role: string } | null>(null);
  const pathname = usePathname();
  const me = useMe();
  const isAdmin = !!me?.isPlatformAdmin;

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUserProfile({
          name: data.user.user_metadata?.name || "Owner",
          role: authRole(data.user) || "owner"
        });
      }
    });
  }, []);

  const currentRole = userProfile?.role || "owner";
  const currentName = userProfile?.name || "Owner";

  return (
    <>
      {/* ── Mobile hamburger button ── */}
      <button
        className="lg:hidden fixed top-3 left-3 z-50 w-10 h-10 rounded-xl bg-[var(--maroon-deep)] shadow-lg flex items-center justify-center border border-white/10"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
      >
        <Menu size={18} className="text-[var(--gold-pale)]" />
      </button>

      {/* ── Mobile overlay ── */}
      {open && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        />
      )}

      {/* ── Mobile drawer ── */}
      <aside
        className={`lg:hidden fixed inset-y-0 left-0 z-50 w-72 flex flex-col bg-[var(--maroon-deep)] heritage-texture text-[var(--gold-pale)] shadow-2xl transition-transform duration-300 ease-in-out ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <Logo variant="light" size={22} />
            {isAdmin && <AdminShopLine shop={me?.shop} />}
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-[var(--gold-pale)]/50 hover:text-[var(--gold-pale)] hover:bg-white/10 transition-colors"
          >
            <X size={18} />
          </button>
        </div>
        {isAdmin && me && <AdminShopPanel me={me} pathname={pathname} onNavigate={() => setOpen(false)} />}
        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          <NavLinks pathname={pathname} onNavigate={() => setOpen(false)} role={currentRole} />
        </nav>
        <DemoSidebarCard />
        <UserFooter name={currentName} role={currentRole} />
      </aside>

      {/* ── Desktop sidebar ── */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-[var(--maroon-deep)] heritage-texture text-[var(--gold-pale)] h-screen sticky top-0 z-30">
        <div className="px-6 py-5 border-b border-white/10">
          <Logo variant="light" size={24} />
          {isAdmin && <AdminShopLine shop={me?.shop} />}
        </div>
        {isAdmin && me && <AdminShopPanel me={me} pathname={pathname} />}
        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          <NavLinks pathname={pathname} role={currentRole} />
        </nav>
        <DemoSidebarCard />
        <UserFooter name={currentName} role={currentRole} />
      </aside>
    </>
  );
}
