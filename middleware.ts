import { createServerClient } from '@supabase/ssr'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import {
  IS_DEMO_SHOP, ADMIN_SHOP_COOKIE, SHOP_HEADER, ROLE_HEADER,
  authRole, belongsToThisShop, isPlatformAdmin, staffShopFor,
} from '@/lib/demoShop'

// ── Page routes that require a logged-in staff user ──────────────────────────
const PROTECTED_PAGES = ['/dashboard', '/counter', '/orders', '/menu', '/reports', '/staff', '/settings', '/serving', '/tables', '/admin']

// Roles that have actual access. Anything else (e.g. a freshly self-signed-up
// "pending" account, or a missing role) gets NO access until the owner assigns one.
const VALID_ROLES = ['owner', 'section_manager', 'snacks_staff']

// ── API allowlist: endpoints reachable WITHOUT authentication ────────────────
// This is intentionally the ONLY way an unauthenticated request can touch /api.
// Everything not listed here is default-denied unless the caller is authenticated.
// Scope: the public customer self-order flow (/order) + signed server webhooks.
function isPublicApi(pathname: string, method: string): boolean {
  // Customer-facing reads
  if (pathname === '/api/menu' && method === 'GET') return true            // browse menu
  if (pathname === '/api/settings' && method === 'GET') return true        // shop name / UPI id for the bill
  // Customer order placement + per-device order history
  if (pathname === '/api/orders' && method === 'POST') return true         // place a self-order
  if (pathname.startsWith('/api/orders/session/') && method === 'GET') return true // past tickets for this device
  // Customer token status (single-token reads only — never the staff collection)
  if (pathname.startsWith('/api/tokens/') && method === 'GET') return true // /api/tokens/[id] + /by-number/[n]
  // A table QR: the customer menu looks up that one table (label, still active?)
  if (pathname.startsWith('/api/tables/') && method === 'GET') return true
  // Self-handling / secret-gated auth utilities
  if (pathname === '/api/auth/logout') return true
  if (pathname === '/api/auth/session' && method === 'POST') return true    // self-authenticates via Bearer access token
  if (pathname === '/api/auth/signup' && method === 'POST') return true     // public staff self-signup (creates a pending account)
  if (pathname === '/api/users/me' && method === 'GET') return true        // returns { user: null } when signed out
  if (pathname === '/api/admin/setup-auth' && method === 'POST') return true // route self-gates with ADMIN_SETUP_SECRET
  // Demo deployment only: keep the shared demo shop healthy / repair its public logins.
  if (IS_DEMO_SHOP && pathname === '/api/demo/ensure' && method === 'POST') return true
  return false
}

// ── API endpoints restricted to the owner role ──────────────────────────────
function isOwnerOnlyApi(pathname: string, method: string): boolean {
  if (pathname === '/api/analytics') return true
  if (pathname.startsWith('/api/staff')) return true
  if (pathname === '/api/menu/upload') return true
  if (pathname === '/api/menu' && method !== 'GET') return true            // create/edit/delete menu
  if (pathname === '/api/settings' && method !== 'GET') return true        // change shop config / UPI id
  if (pathname === '/api/orders' && method === 'GET') return true          // full order ledger
  if (pathname.startsWith('/api/tables') && method !== 'GET') return true   // add / rename / remove tables
  return false
}

// ── API endpoints for the platform admin only (every shop) ─────────────────
function isPlatformAdminApi(pathname: string): boolean {
  return pathname.startsWith('/api/admin/shops')
}

/** Incoming headers minus any client-supplied shop/role, plus the verified ones. */
function forwardHeaders(request: NextRequest, shop?: string, role?: string): Headers {
  const h = new Headers(request.headers)
  h.delete(SHOP_HEADER)
  h.delete(ROLE_HEADER)
  if (shop) h.set(SHOP_HEADER, shop)
  if (role) h.set(ROLE_HEADER, role)
  return h
}

function makeClient(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )
  return { supabase, getResponse: () => response }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const method = request.method

  // Next.js fires ~8 concurrent nav prefetches on page load. Running getUser()
  // (which refreshes the Supabase token) on all of them at once races the refresh-
  // token rotation and CLEARS the session — after which every authed API call 401s.
  // Prefetches don't need auth; the real navigation re-validates. Let them pass.
  // NOTE: restricted to non-API routes so a forged prefetch header can never
  // bypass API authorization (API routes are never prefetched anyway).
  const purpose = request.headers.get('purpose') || request.headers.get('sec-purpose') || ''
  const isPrefetch = request.headers.get('next-router-prefetch') === '1' || purpose.includes('prefetch')
  if (isPrefetch && !pathname.startsWith('/api')) return NextResponse.next({ request })

  // ── API routes: default-deny, JSON responses ──────────────────────────────
  if (pathname.startsWith('/api')) {
    // Public allowlist short-circuits before any auth lookup (keeps the
    // customer order flow fast — no network round-trip to Supabase).
    if (isPublicApi(pathname, method)) {
      return NextResponse.next({ request: { headers: forwardHeaders(request) } })
    }

    // Everything else requires a network-validated user OF THIS SHOP. A demo-shop
    // account is treated as signed-out on the live deployment (and vice versa), so
    // the publicly listed demo logins can never reach the real shop's data.
    const { supabase, getResponse } = makeClient(request)
    const { data: { user: authUser } } = await supabase.auth.getUser()
    const user = belongsToThisShop(authUser) ? authUser : null

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    // Role comes from app_metadata (service-role controlled). user_metadata is
    // editable by the user themselves and is never trusted for access.
    const role = authRole(user) ?? ''
    // Pending / unassigned accounts have no API access at all.
    if (!VALID_ROLES.includes(role)) {
      return NextResponse.json({ error: 'Account pending role assignment' }, { status: 403 })
    }

    if (isOwnerOnlyApi(pathname, method) && role !== 'owner') {
      return NextResponse.json({ error: 'Forbidden — owner access required' }, { status: 403 })
    }

    if (isPlatformAdminApi(pathname) && !isPlatformAdmin(user)) {
      return NextResponse.json({ error: 'Forbidden — platform admin only' }, { status: 403 })
    }

    // The Manager (section_manager) is confined to the serving console: token
    // endpoints, the session-token utility and the list of the shop's dining
    // tables (read-only, so the console knows whether the shop serves at tables).
    if (role === 'section_manager') {
      const managerAllowed =
        pathname.startsWith('/api/tokens') ||
        pathname === '/api/auth/session' ||
        (pathname === '/api/tables' && method === 'GET')
      if (!managerAllowed) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
      }
    }

    // Hand the route its shop + role (lib/shopRoute.ts reads them). Any cookies
    // the auth refresh set are carried over to the forwarded response.
    const shop = staffShopFor(user, request.cookies.get(ADMIN_SHOP_COOKIE)?.value)
    const res = NextResponse.next({ request: { headers: forwardHeaders(request, shop, role) } })
    getResponse().cookies.getAll().forEach((c) => res.cookies.set(c))
    return res
  }

  // ── Page routes: redirect-based protection ────────────────────────────────
  const { supabase, getResponse } = makeClient(request)
  // getUser() validates the session against the Supabase Auth server (not just
  // a local JWT decode) so route protection cannot be spoofed with a stale token.
  const { data: { user: authUser } } = await supabase.auth.getUser()
  const user = belongsToThisShop(authUser) ? authUser : null

  const isProtected = PROTECTED_PAGES.some(p => pathname.startsWith(p))

  if (isProtected && !user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (user) {
    const role = authRole(user) ?? ''
    // The all-shops overview is for the platform admin only.
    if (pathname.startsWith('/admin') && !isPlatformAdmin(user)) {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
    if (!VALID_ROLES.includes(role)) {
      // Pending / unassigned account: only the /pending screen is allowed.
      if (pathname !== '/pending' && (isProtected || pathname === '/login')) {
        return NextResponse.redirect(new URL('/pending', request.url))
      }
    } else if (role === 'section_manager') {
      // Manager may only use /serving — bounce any other protected page back.
      const isTryingOtherProtected = PROTECTED_PAGES.some(p => p !== '/serving' && pathname.startsWith(p))
      if (isTryingOtherProtected) {
        return NextResponse.redirect(new URL('/serving', request.url))
      }
      if (pathname === '/login' || pathname === '/pending') {
        return NextResponse.redirect(new URL('/serving', request.url))
      }
    } else {
      // owner / snacks_staff
      if (pathname === '/login' || pathname === '/pending') {
        return NextResponse.redirect(new URL(role === 'snacks_staff' ? '/counter' : '/dashboard', request.url))
      }
    }
  }

  return getResponse()
}

export const config = {
  // Run on everything except static assets and the public customer pages.
  // `order(?:/|$)` excludes /order and /order/token but NOT the staff /orders
  // page; `token/` excludes the customer /token/[id] status page; `photos/` is
  // the public menu photo folder (no auth needed for static images).
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.json|icons|photos/|order(?:/|$)|token/).*)'],
}
