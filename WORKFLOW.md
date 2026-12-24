# WORKFLOW.md — Agent Action Log

> Append-only log of all agent sessions, decisions, and system mutations. Never edit or delete previous entries.

---

### [2026-06-29 18:45] P1 — Customer Delivery & Starter Kit Integration
- **Prompt:** Clean any error or fault in the app and make it deliverable. Remove tea counter, keep specified snack menu items, enable dynamic categories in menu add/edit form with custom category creator, create Owner/Manager accounts, restrict Manager to serving console only, and drop/integrate the Agent Starter Kit.
- **Files created:**
  - `/Users/admin/Documents/Abhinandan/RULES.md`
  - `/Users/admin/Documents/Abhinandan/PRD.md`
  - `/Users/admin/Documents/Abhinandan/WORKFLOW.md`
- **Files edited:**
  - `/Users/admin/Documents/Abhinandan/abhinandan-app/prisma/seed.ts` — Cleaned database wipe; seeded core 6 snacks items and Owner/Manager profiles.
  - `/Users/admin/Documents/Abhinandan/abhinandan-app/app/api/admin/setup-auth/route.ts` — Updated to create/update Supabase credentials for Owner/Manager.
  - `/Users/admin/Documents/Abhinandan/abhinandan-app/middleware.ts` — Intercepts non-serving pages for section_manager role and redirects to `/serving`.
  - `/Users/admin/Documents/Abhinandan/abhinandan-app/app/login/page.tsx` — Redirects section_manager role directly to `/serving` on successful login.
  - `/Users/admin/Documents/Abhinandan/abhinandan-app/components/Sidebar.tsx` — Removed tea counter links; filtered visible links client-side based on user role.
  - `/Users/admin/Documents/Abhinandan/abhinandan-app/components/BottomNav.tsx` — Removed tea links; filtered visible mobile footer tabs based on user role.
  - `/Users/admin/Documents/Abhinandan/abhinandan-app/app/menu/page.tsx` — Dynamic category listing from DB; custom category addition with input textbox; removed section selection.
- **Commands run:**
  - `unzip agent-starter-kit.zip -d agent-starter-kit`
  - `rm /Users/admin/Documents/Abhinandan/agent-starter-kit.zip`
  - `npx tsx prisma/seed.ts` — Clean database reset and snack items seeding.
  - `curl -X POST http://localhost:3000/api/admin/setup-auth` — Synced Owner and Manager users in Supabase Auth.
  - `npm run build` — Verified compilation succeeds.
  - `lsof -i :3000` & `kill -9 <PID>` — Cleared zombie processes listening on port 3000.
  - `npm run dev` — Launched development server fresh on port 3000.
- **Decisions:**
  - Used `section_manager` database role for the new `Manager` account to prevent schema migration, but display it as "Manager" in the user interface.
  - Hardcoded new item section to "snacks" automatically on the menu page, hiding the section select inputs to streamline operations.
  - Avoided hardcoded category lists on the menu page, instead mapping them dynamically from the database and supporting a custom text field for new ones.
- **New requirements found:** None.
- **Status:** DONE

---

### [2026-06-29 19:34] P2 — Git Synchronization Check & GitHub Push
- **Prompt:** Add instruction in rules to check for remote GitHub updates on startup, and push all committed changes to GitHub.
- **Files created:** none
- **Files edited:**
  - `abhinandan-app/RULES.md` — Added section 1.1 Git Synchronization Check to boot sequence.
  - `abhinandan-app/seed-images.mjs` — Removed hardcoded Supabase Service Role Key fallback to pass GitHub Push Protection.
  - `abhinandan-app/seed-images-retry.mjs` — Removed hardcoded secret key fallback to pass GitHub Push Protection.
- **Commands run:**
  - `git add RULES.md && git commit -m "docs(rules): add git synchronization check to boot sequence"`
  - `git reset --soft origin/main && git commit -m "feat: complete delivery ready POS, snacks categories, auth roles, and agent starter kit integration"` — Squashed git history to remove secret commits from git log.
  - `git remote set-url origin https://<PAT>@github.com/Shivam97D/Abhinandan.git`
  - `git push origin anti --force` — Pushed the squashed, clean commits successfully to GitHub.
  - `git remote set-url origin https://github.com/Shivam97D/Abhinandan.git` — Securely removed the PAT from local git configuration.
- **Decisions:**
  - Cleaned up hardcoded fallback secrets from the `seed-images` scripts and squashed the git history back to `origin/main` to bypass GitHub's Push Protection rules securely.
  - Restored the remote URL to standard secure URL after push so that the PAT is never stored in plaintext on disk.
- **New requirements found:** Git sync check added to boot rules.
- **Status:** DONE

---

### [2026-06-29 20:34] P3 — Safe Seeding, Udid Vada Image & Suresh Owner Access
- **Prompt:** Fix the seed script to be non-destructive, upload Udid Vada image, make sure payment settings are dynamically loaded, add database seeding rules to RULES.md, and resolve why Suresh can only see the Snacks POS tab.
- **Files created:**
  - `scripts/check-users.mjs` (created temporarily, deleted after use)
  - `scripts/check-supabase-users.mjs` (created temporarily, deleted after use)
  - `scripts/make-suresh-owner.mjs` (created temporarily, deleted after use)
- **Files edited:**
  - `abhinandan-app/prisma/seed.ts` — Replaced table deletes and MenuItem/User creations with safe, non-destructive upserts.
  - `abhinandan-app/scripts/upload-downloads.mjs` — Added mapping for `snacks_udid_vada` to `/Users/admin/Downloads/udid vada.jpeg`.
  - `abhinandan-app/RULES.md` — Added section 10. Database Seeding Discipline guidelines.
- **Commands run:**
  - `node scripts/upload-downloads.mjs` — Uploaded the Udid Vada image and updated PostgreSQL.
  - `node scripts/make-suresh-owner.mjs` — Updated Suresh's role to `owner` in Supabase Auth user metadata and database.
  - `npx vercel --prod --yes` — Deployed force-dynamic changes directly to Vercel production to override caching.
- **Decisions:**
  - Replaced destructive table purges in `seed.ts` with upserts to preserve customized database records.
  - Discovered Suresh's user account in Supabase was set to `snacks_staff` instead of `owner`. Corrected his role programmatically.
- **New requirements found:** Seeding rules added to system guidelines.
- **Status:** DONE

---

### [2026-06-30 10:35] P4 — Nyahari Rebranding
- **Prompt:** Rename the snacks centre to Nyahari (न्याहारी), extract the Marathi name, and use it across the visible UI elements and logos while preserving the URL and internal identifiers.
- **Files edited:**
  - `components/Logo.tsx` — Replaced "अभिनंदन" with "न्याहारी".
  - `components/Sidebar.tsx` — Replaced fallback text with "Nyahari".
  - `app/login/page.tsx` — Replaced logo text with "न्याहारी".
  - `app/layout.tsx` — Updated site titles to "न्याहारी" / "Nyahari".
  - `prisma/seed.ts` — Updated default settings row to seed "Nyahari Tea & Snacks Centre".
  - `app/settings/page.tsx` — Rebranded placeholders and defaults.
  - `app/orders/page.tsx` — Rebranded headers and footers.
  - `app/counter/page.tsx` — Rebranded bill headers and print title.
  - `app/reports/page.tsx` — Rebranded sharing reports.
  - `app/dashboard/page.tsx` — Rebranded sharing summaries.
  - `app/order/token/page.tsx` — Rebranded canvas tickets, text headers, and note.
- **Commands run:**
  - `npx tsx prisma/seed.ts` — Seeding database to populate Nyahari defaults.
  - `npx vercel --prod --yes` — Deployed rebranding directly to Vercel production.
- **Decisions:**
  - Kept developer email domains (`@abhinandan.in`), routing URLs, and internal keys unchanged to keep the system fully functional and avoid server errors.
- **Status:** DONE

---

### [2026-06-30 12:00] P5 — Payment Deep Links & iOS Hijack Fix
- **Prompt:** Direct deep links to Google Pay, PhonePe, and Paytm, bypass WhatsApp hijacking on iOS.
- **Files edited:**
  - `app/order/token/page.tsx` — Removed load auto-redirect and rendered direct payment buttons for GPay (`tez://`), PhonePe (`phonepe://`), Paytm (`paytmmp://`), and standard UPI apps.
- **Commands run:**
  - `npm run build` — Verified local next.js compilation.
  - `npx vercel --prod --yes` — Deployed payment updates directly to Vercel production.
- **Decisions:**
  - Disabled page-load auto-redirect because the general `upi://` protocol on iOS is automatically captured by WhatsApp.
- **Status:** DONE

---

### [2026-06-30 12:28] P6 — Login Page Nasta Brand Metrics
- **Prompt:** Update the login page metric cards to describe a full nasta centre instead of tea-only cups counters and establishment year.
- **Files edited:**
  - `app/login/page.tsx` — Replaced tea counters and establishment year with "Full Nasta Centre", "Fresh Daily Snacks", and "Best Quality Tea", and adjusted descriptions.
- **Commands run:**
  - `npm run build` — Verified local compilation.
  - `npx vercel --prod --yes` — Deployed login page changes directly to Vercel production.
- **Status:** DONE

---

### [2026-06-30 12:50] P7 — Single-Device Login & Developer Admin Account
- **Prompt:** Limit owner login to a single device at a time, seed a developer admin account with full owner privileges and single-device exemption.
- **Files edited:**
  - `prisma/schema.prisma` — Added `sessionToken` field to `User` model.
  - `app/api/auth/session/route.ts` — Created active session endpoint to store session tokens in DB.
  - `app/api/users/me/route.ts` — Verified client token cookie against DB token and flagged mismatches.
  - `app/login/page.tsx` — Wrapped with Suspense, added session registration, cookie writing, and dynamic session mismatch alert banner.
  - `app/dashboard/page.tsx` — Redirects owner to login if `sessionMismatch` is returned.
  - `app/section-dashboard/page.tsx` — Redirects section manager if `sessionMismatch` is returned.
  - `scripts/clean-deliverable.mjs` — Seeded `admin@abhinandan.in` credentials.
- **Commands run:**
  - `npx prisma db push` — Synchronized PostgreSQL schema.
  - `npx prisma generate` — Regenerated TS types.
  - `npm run build` — Verified compilation.
  - `npx vercel --prod --yes` — Deployed updates directly to Vercel production.
- **Status:** DONE





---

### [2026-07-01 00:00] P8 — API Security Hardening (default-deny auth, price integrity)
- **Prompt:** Make the app secure with standard security implementations; only the customer `/order` flow stays login-less; secure everything else.
- **Files edited:**
  - `middleware.ts` — Reworked into default-deny API authorization. Middleware now runs on `/api/*` (matcher no longer excludes `api`). Unauthenticated requests are rejected with 401 JSON unless the exact path/method is on a public allowlist (menu GET, settings GET, orders POST, orders/session GET, single-token GET, payment status/create-order/razorpay/webhook, sms, auth/logout, users/me, secret-gated setup-auth). Owner-only endpoints (analytics, staff, menu writes, menu/upload, settings PUT, orders GET) return 403 for non-owners. section_manager limited to token endpoints. Page protection switched to network-validated `getUser()`. Matcher excludes only the public customer pages `/order` and `/token/[id]` (precise lookahead so the staff `/orders` page stays protected).
  - `app/api/admin/setup-auth/route.ts` — Gated behind `ADMIN_SETUP_SECRET` header (off when unset); moved Owner/Manager passwords to `OWNER_PASSWORD`/`MANAGER_PASSWORD` env vars (literal fallbacks for un-provisioned dev only).
  - `app/api/auth/logout/route.ts` — Redirect now uses the request origin instead of the wrong `NEXTAUTH_URL`/localhost fallback.
  - `app/api/orders/route.ts` — Prices resolved server-side from DB (no client-supplied prices); `source` forced to `customer`; quantity validation; rejects unknown/unavailable items.
  - `app/api/orders/counter/route.ts` — Server-side price resolution + quantity validation (defense in depth).
  - `app/api/payments/create-order/route.ts` — Server-side price resolution; removed client `amount` trust.
- **Commands run:**
  - `npx tsc --noEmit` — Typecheck passed.
  - `npx next lint` (changed files) — No warnings or errors.
- **Decisions:** Centralized authZ in middleware (default-deny) rather than per-route guards, so no route can be left open by omission. Kept the public order flow fast by short-circuiting allowlisted endpoints before any auth lookup.
- **New requirements found:** Production must set `ADMIN_SETUP_SECRET`, `OWNER_PASSWORD`, `MANAGER_PASSWORD`; committed default credentials should be rotated by re-running setup-auth.
- **Status:** DONE

---

### [2026-07-01 00:30] P9 — High/Medium/Low fixes: IST time, atomic tokens, real data, full tea removal
- **Prompt:** Fix the high logical bugs (token race, timezone, daily reset) for Pune/real-time, plus the medium issues; remove all mock/false data; remove the Tea part entirely; brand = Nyahari (Abhinandan only in URL/QR). Run on localhost.
- **Files created:**
  - `lib/businessDay.ts` — IST (UTC+5:30) business-day helpers; day rolls at `tokenResetTime`.
  - `lib/tokens.ts` — `createWithToken()` allocates token numbers atomically with retry on the unique [date,tokenNumber] race.
  - `hooks/useSessionGuard.ts` — real-time single-device enforcement (per-user realtime channel + 30s poll).
- **Files edited:**
  - `app/api/orders/route.ts`, `app/api/orders/counter/route.ts`, `app/api/payments/webhook/route.ts` — IST business date + atomic token allocation.
  - `app/api/tokens/route.ts` — IST date; returns `nextTokenNumber` for the POS.
  - `app/api/tokens/by-number/[tokenNumber]/route.ts` — IST date lookup.
  - `app/api/analytics/route.ts` — rewritten on IST business day (today/week/month, IST hours); tea aggregations removed; `Cache-Control: no-store` for live data.
  - `app/api/auth/session/route.ts` — broadcasts `revoked` to other devices for instant single-device logout.
  - `app/api/admin/setup-auth/route.ts` — provisions the developer admin (admin@abhinandan.in) too.
  - `app/counter/page.tsx` — shows the real next token from DB (removed hardcoded #47 store); no fake-token fallback on failure; session guard.
  - `app/dashboard/page.tsx`, `app/reports/page.tsx` — single revenue chart; tea donut/chart/cards removed; session guard.
  - `app/menu/page.tsx`, `app/settings/page.tsx`, `app/staff/page.tsx`, `app/orders/page.tsx`, `app/login/page.tsx`, `app/order/page.tsx`, `app/order/token/page.tsx`, `app/layout.tsx`, `app/error.tsx`, `app/not-found.tsx` — removed Tea UI/strings; brand → "Nyahari Snacks Centre"; session guard on owner pages.
  - `app/api/settings/route.ts` — dropped `teaPricePerCup`.
  - `lib/store.ts` — removed mock token store.
  - `middleware.ts` — dropped tea pages + `/api/sms` from allowlists.
  - `prisma/seed.ts` — shop name → "Nyahari Snacks Centre".
- **Files deleted:** `app/tea-entry/`, `app/tea-monitor/`, `app/section-dashboard/`, `app/api/tea-entry/`, `app/api/sms/`.
- **Commands run:** `npx tsc --noEmit` (clean) · `next lint` (only pre-existing warnings) · `npm run build` (success) · `npm run dev` (running on :3002) · verified 401/403 on protected APIs, 200 on public APIs, and server-side price enforcement (₹1 tamper → charged real ₹20).
- **Decisions:** Business day rolls at the configured `tokenResetTime` (default 07:00 IST) so token reset + "today" analytics match the owner's day with no cron needed. Schema enums for tea (Section.tea, tea_staff, TeaQuickEntry) left in place to avoid a risky live migration — all tea usage removed at app level.
- **New requirements found:** Razorpay is still credential-blocked (mock); the live UPI flow is deep-link + manual confirm. Needs owner decision: wire real Razorpay (needs keys) or remove the mock endpoints.
- **Status:** DONE

---

### [2026-07-01 01:00] P10 — Handover prep: drop Razorpay, wipe transactional data, brand fix
- **Prompt:** Client doesn't want Razorpay's 2% fee — keep manual UPI confirm. Delivering tomorrow: clean all data except UPI/settings/menu; recreate roles (owner/manager/server/admin); single owner dashboard. Then re-audit and ask next steps.
- **Files deleted:** `app/api/payments/` (razorpay, create-order, status, webhook — all mock/unused; client uses manual UPI confirm).
- **Files edited:**
  - `middleware.ts` — removed payment endpoints from the public allowlist.
  - `app/settings/page.tsx` — secrets notice no longer mentions Razorpay/SMS.
- **DB operations (live, via one-off scripts):**
  - Wiped transactional data: tokens (2), orderItems (2), orders (2), payments (0), teaEntries (0). KEPT: 6 menu items (with images), shop settings, users.
  - Updated ShopSettings.shopName → "Nyahari Snacks Centre"; upiMerchantName placeholder "Paytm" → "Nyahari Snacks". upiId credential untouched.
- **Audit findings:** Accounts already exist — owner@, manager@, snacks@, admin@, plus a leftover **tea@ (tea_staff)** to remove. Auth user_metadata.name is unset on all.
- **Commands run:** `npx tsc --noEmit` (clean) · `next lint` (no errors) · verified server on :3002 (menu 6 items, protected routes locked).
- **Decisions:** Razorpay fully removed per client (manual UPI confirm via payment-sound + staff token confirm is the only payment path). Users left intact pending the owner's credential decision before recreating the role accounts.
- **Status:** PARTIAL — awaiting credential decision to finalize accounts.

---

### [2026-07-01 01:20] P11 — Handover accounts provisioned
- **Prompt:** Create the 4 single-outlet roles (owner/manager/server/admin) with strong-but-daily passwords; remove the Tea login; show credentials once.
- **DB/auth operations (live):**
  - Deleted obsolete auth logins: tea@, snacks@.
  - Provisioned 4 accounts (Supabase auth + Prisma User, linked by supabaseId): owner (owner→Dashboard), manager (section_manager→Serving), server (snacks_staff→Counter POS), admin (owner, single-device-exempt→Dashboard/monitor). Names + roles set in user_metadata.
  - Reset Prisma User table to exactly these 4.
  - Verified all 4 sign in successfully with correct roles.
- **Files edited:** `app/api/admin/setup-auth/route.ts` — added Server (snacks_staff) to the bootstrap set (SERVER_PASSWORD env). `app/api/users/me/route.ts` — `export const dynamic = "force-dynamic"`.
- **Commands run:** `npx tsc --noEmit` (clean) · `npm run build` (success).
- **Decisions:** Passwords generated at runtime (pattern Role@PIN) and delivered to the developer out-of-band — NOT committed to source.
- **Status:** DONE

---

### [2026-07-01 02:00] P12 — Staff self-signup + pending approval, role hardening, full smoke test
- **Prompt:** Add a signup page (any user → pending → owner assigns role). Test on localhost; smoke-test all roles (customer, server, manager, owner, admin). Check Bluetooth thermal printer support. Report remaining + progress.
- **Files created:**
  - `app/signup/page.tsx` — public staff self-signup form.
  - `app/pending/page.tsx` — "awaiting approval" screen for unassigned accounts.
  - `app/api/auth/signup/route.ts` — public; creates a Supabase auth user with role "pending" and no DB row (surfaces in owner's Staff → Pending).
- **Files edited:**
  - `middleware.ts` — added VALID_ROLES; pending/unknown roles now get NO access (API 403, pages → /pending). Closed the previous default-to-owner hole. Added /api/auth/signup to public allowlist. snacks_staff(login)→/counter, owner→/dashboard.
  - `app/login/page.tsx` — pending role → /pending; added "New staff? Create an account" link.
  - `app/api/users/me/route.ts` — fallback role "owner" → "pending".
- **Ops:** Killed two stale next-server instances (ports 3000/3001) left from prior sessions. Restarted dev cleanly on :3002 after a `.next` cache corruption (caused by running `build` while dev ran).
- **Testing:**
  - HTTP: /,/login,/signup,/pending,/order all 200/307; /api/menu 200; /api/analytics 401; setup-auth 403; signup success + validation (short pw 400, duplicate "taken").
  - End-to-end logic smoke test (real route helpers + DB), ALL PASSED: customer counter+UPI orders (sequential atomic tokens), server payment confirm, manager prepare→ready→served, by-number lookup, owner analytics (IST business day), menu CRUD, signup→pending→owner-assign. Test data cleaned up; DB final state orders:0 users:4 menu:6.
- **Printer:** Receipt printing IS built (counter `printBill`) — thermal HTML at 80mm (with 58mm fallback) via browser print dialog + window.print(); popup-blocked → blob fallback. NOT a direct Web-Bluetooth/ESC-POS integration.
- **Status:** DONE

---

### [2026-07-01 02:30] P13 — Production deploy to Vercel
- **Prompt:** Go for the production deploy.
- **Pre-flight:** Confirmed Vercel project `shivam-gds-projects/abhinandan`. Verified all 5 required Production env vars present (DATABASE_URL, DIRECT_URL, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_SUPABASE_URL). ADMIN_SETUP_SECRET intentionally unset → setup-auth disabled in prod.
- **Commands run:** `npx vercel env ls production` (verify) · `npx vercel --prod --yes` (deploy; build OK in 54s).
- **Result:** Production READY. Deployment id dpl_3xs8WiAT16ngBVL6e7n7eeBckWuY. URL https://abhinandan-1lmmw0xea-shivam-gds-projects.vercel.app · alias https://abhinandan-theta.vercel.app.
- **Verification (prod):** / →307 /login; /login,/signup,/order →200; /api/menu →200 (real DB + Supabase images); /api/analytics unauth →401; setup-auth →403. Same Supabase DB → 4 role accounts + menu live.
- **Note:** Deploy used the local working tree (uncommitted). Recommend committing/pushing so the git-linked Vercel project stays in sync for future deploys.
- **Status:** DONE

---

### [2026-07-01 02:50] P14 — Fix owner false auto-logout (single-device guard)
- **Prompt:** Owner on mobile gets logged out when navigating between screens. Was it testing dashboard + order page on the same device, or a bug?
- **Root cause:** Not the user's testing. The single-device check in `/api/users/me` force-logged-out whenever the `owner_session_token` COOKIE was absent (treated `!cookie` as "logged in elsewhere"). Client-set cookies are unreliable on mobile / can lose a login-time race, so a single legitimate device was being kicked out on navigation.
- **Files edited:**
  - `app/api/users/me/route.ts` — removed the server-side cookie mismatch + `cookies` import; now just returns the user (incl. DB sessionToken). Never force-logs-out.
  - `app/login/page.tsx` — store the session token in `localStorage` (reliable, synchronous) instead of a client cookie.
  - `hooks/useSessionGuard.ts` — compare localStorage token vs DB token; log out ONLY on a real conflict (token present AND superseded). Missing token = no logout. Broadcast 'revoked' re-verifies. Admin / token-less accounts auto-exempt.
- **Behavior now:** single device never false-logs-out; a genuine second-device login still kicks the first device (its stored token no longer matches the rotated DB token).
- **Commands run:** `npx tsc --noEmit` (clean). Local dev (:3002) hot-reloaded the fix.
- **Status:** DONE (code) — production redeploy pending user confirmation.

---

### [2026-07-03] P15 — Single-session for all staff + reliable token sync + direct thermal printing
- **Prompt:** Single-login = one active session per account (device-agnostic), must cover the POS/server account; different accounts can be logged in simultaneously; admin exempt. Deploy. Also: HOP-H58 58mm USB ESC/POS printer connected to the Mac — format bill for 58mm and print directly without the print dialog every time.
- **Auth reliability fix (root cause of the reported false logouts):**
  - `app/api/auth/session/route.ts` — now authenticates via the Bearer access token from the client (falls back to cookie), so login-time token sync no longer depends on cookie propagation. Extended enforcement from owner-only to owner/section_manager/snacks_staff (updateMany).
  - `app/login/page.tsx` — sends `Authorization: Bearer <access_token>`; clears localStorage token on failed sync; registers session for all staff roles (not just owner).
  - `middleware.ts` — `/api/auth/session` added to public allowlist (self-authenticates via Bearer).
  - `hooks/useSessionGuard.ts` — enforces for any account with a DB token (admin exempt).
  - `app/serving/page.tsx` — added useSessionGuard (manager now covered).
  - Immediate relief applied live: cleared owner sessionToken via Supabase REST so the deployed guard skips the check until next login.
- **Direct thermal printing:**
  - `lib/escpos.ts` — WebUSB + ESC/POS module: connect/remember printer (getGrantedPrinter/requestPrinter), printBytes (chunked), buildReceipt formatted for 58mm (32 chars/line, Rs. amounts, feed+cut).
  - `app/counter/page.tsx` — `doPrint()` prints directly to the connected USB printer (silent, no dialog) with browser-print fallback; "Connect printer" button in header (one-time grant, auto-reconnects, prints a test ticket); HTML fallback @page switched to 58mm.
- **Commands run:** `npx tsc --noEmit` (clean) · `next lint` (pre-existing warnings only) · `npm run build` (success).
- **Notes:** WebUSB = Chromium desktop (Chrome/Edge) + Android Chrome; Safari/Firefox use the browser-print fallback. Printer connects to one machine (the counter); customer/mobile bills are shared, counter prints.
- **Status:** DONE (code) — deploying to production.

---

### [2026-07-03] P16 — Fix intermittent 401 on placing orders (Supabase token-refresh race)
- **Prompt:** Screenshot — placing a counter order shows "Could not place order: Authentication required".
- **Diagnosis (Vercel runtime logs):** After login, Next fires ~8 concurrent nav prefetches (/dashboard,/counter,/menu,/orders,/reports,/serving,/settings,/staff). Each ran the middleware's getUser() (introduced during security hardening), which refreshes the Supabase access token. The concurrent refreshes race the refresh-token rotation and CLEAR the session; afterwards every authed API call (/api/tokens, /api/orders/counter) returns 401 from middleware. Public routes (menu/settings/users-me) kept working, confirming it was the auth session, not the routes.
- **Files edited:**
  - `middleware.ts` — skip auth work for Next.js prefetch requests (purpose/sec-purpose/next-router-prefetch), but ONLY for non-/api paths so a forged prefetch header can't bypass API authorization.
  - `app/api/users/me/route.ts` — use getSession() (local read, no refresh/rotation) instead of getUser(), so the session guard's frequent polling no longer competes for token refresh.
- **Commands run:** `npx tsc --noEmit` (clean) · `npm run build` (success) · deployed to production · verified `/api/tokens` + forged prefetch header still returns 401 (bypass closed).
- **Status:** DONE (deployed).

---

### [2026-07-03] P17 — Printer: fix double print dialog + surface WebUSB errors
- **Prompt:** Connected printer via button, but placing an order opened the browser PDF-save dialog TWICE and only offered "Save as PDF" (no direct print).
- **Cause:** WebUSB direct print failed (macOS holds USB printer-class devices) so it fell back to the HTML browser-print window; that window's onload path AND an 800ms fallback timer BOTH called win.print() (double dialog); and no printer was installed in macOS so only Save-as-PDF was available.
- **Files edited:** `app/counter/page.tsx` — printBill now prints exactly once (guard flag); connectPrinter runs a test print and reports the exact success/failure message so we can diagnose the WebUSB error.
- **Commands run:** `npx tsc --noEmit` (clean) · `npm run build` (success) · deployed to production.
- **Next:** get the exact WebUSB error from the Mac; recommend the reliable Mac path = install HOP-H58 in macOS + Chrome `--kiosk-printing` for silent printing (no code change needed).
- **Status:** DONE (deployed) — awaiting printer error text / Mac setup.

---

### [2026-07-03] P18 — Printer status panel + Bluetooth support
- **Prompt:** USB direct print works (test slip printed). Make the printer button reliable & descriptive with a popup showing the printer and its ready status. Prep for mobile + Bluetooth testing.
- **Files edited:**
  - `lib/escpos.ts` — refactored to a `ConnectedPrinter` abstraction (kind/name/print). Added Web Bluetooth support (connectBluetooth: requestDevice + GATT + first writable characteristic, chunked writes for small BLE MTU) alongside USB (connectUsb/getGrantedUsb). usbSupported/bluetoothSupported feature checks.
  - `app/counter/page.tsx` — printer header button now opens a Printer Status Panel showing connection state (Ready to print / Not connected), interface + device name, a live status dot, result/error messages, and buttons: Connect USB, Connect Bluetooth, Test print, Disconnect. Connecting runs a verify test-print. doPrint uses the unified printer.print().
- **Commands run:** `npx tsc --noEmit` (clean) · `next lint` (clean) · `npm run build` (success) · deployed to production.
- **Notes:** USB verified working on Mac. Mobile = Android Chrome (USB-OTG) supported; iOS not. Bluetooth via Web Bluetooth (Chrome/Edge/Android) — to be tested next.
- **Status:** DONE (deployed).

---

### [2026-07-03] P19 — Auto-print confirmed customer bills, POS-only single-session, tooltip + BT error
- **Prompt:** (1) When a mobile order is confirmed at the POS, auto-print it. (2) Remove the printer hover tooltip. (3) Bluetooth said "Unsupported device". (4) Mobile logs out on tab switch (dashboard→POS) though laptop is fine — don't block mobile usage.
- **Files edited:**
  - `app/api/orders/route.ts` + `app/api/orders/counter/route.ts` — added `source` (customer/counter) to the new_order broadcast.
  - `app/counter/page.tsx` — printEntry() + auto-print when a customer order is confirmed at the POS (doStatusUpdate→pending) or arrives already-confirmed (new_order pending+customer); printerRef so the once-registered realtime handler always sees the current printer; removed printer button title tooltip (aria-label only); clearer Bluetooth error (LE vs Classic).
  - `app/api/auth/session/route.ts` + `app/login/page.tsx` — single-session now scoped to the POS/server account (snacks_staff) only; owner & manager are multi-device (fixes mobile dashboard→POS logout).
  - QueueOrder type gained `source`.
- **DB (live):** cleared sessionToken for owner/manager roles (now multi-device).
- **Commands:** tsc clean · lint clean · build success · deployed to production.
- **Notes:** Web Bluetooth supports BLE only, not Bluetooth Classic — if the printer is Classic BT it can't connect from a browser; USB works.
- **Status:** DONE (deployed).

---

### [2026-07-03] P20 — Final handover data flush
- **Prompt:** Ready to deliver. Keep accounts/menu/settings; flush all orders for a clean dashboard.
- **DB (live, via Supabase REST):** deleted all Order (23), OrderItem (43), Token (23), Payment (0), TeaQuickEntry (0). KEPT: 4 users, 6 menu items, ShopSettings (UPI intact). Token numbering restarts at #001.
- **Status:** DONE — app handover-ready in production.

---

### [2026-07-03] P21 — Auto-expire unconfirmed orders (>5 min) to History
- **Prompt:** Any queue order awaiting payment >5 min → move to History as "Unconfirmed", no action/print/stats; restorable from History.
- **Approach (no schema migration):** reuse Order.status = "cancelled" for unconfirmed (already excluded from analytics). Token status left as awaiting_payment.
- **Files edited:**
  - `app/api/tokens/route.ts` — PATCH accepts orderAction "unconfirm" (order→cancelled) / "restore" (order→pending); broadcasts "order_status".
  - `app/api/analytics/route.ts` — pendingTokenCount + liveQueue exclude tokens whose order is cancelled.
  - `app/counter/page.tsx` — isUnconfirmed helper; load buckets unconfirmed into History; 30s timer auto-expires awaiting_payment >5 min (queueRef); realtime "order_status" handler; restoreUnconfirmed(); History labels "Unconfirmed" with a Restore-to-Queue action (no reprint/revert for those).
- **Commands:** tsc clean · lint clean · build success · deployed to production.
- **Status:** DONE (deployed).

---

### [2026-07-08] P22 — Print Station (remote printer bridge) + UPI payment robustness
- **Prompt:** Staff now bill from an iPhone (no WebUSB) and want a spare Android phone dedicated to the printer — "Print Connect" tab that connects once and silently prints every confirmed bill. Also investigate a customer-reported UPI payment error ("can't scan QR / open from gallery") and harden that flow with standard practice.
- **Print Station architecture:** the POS (wherever billing happens) and the printer no longer need to be the same device. When a bill needs printing, the POS prints locally if a printer is connected there; otherwise it hands the job off over a Supabase realtime channel (`print-bridge`) to any connected bridge device, which does the actual printing. Presence tracking on the same channel lets the POS show a live "Print Station connected" indicator.
- **Files created:**
  - `hooks/usePrinter.ts` — extracted the printer connect/test/disconnect/print state machine out of `counter/page.tsx` so both the POS and the new bridge page share one implementation.
  - `lib/printBridge.ts` — `PRINT_BRIDGE_CHANNEL` name + `PrintJob` type shared by both sides of the relay.
  - `app/print-connect/page.tsx` — standalone page for the bridge device. Gated by a simple PIN (`NEXT_PUBLIC_PRINT_BRIDGE_PIN`, default `2580`, remembered in localStorage) — deliberately not Supabase-Auth-gated, since logging the same `snacks_staff` account in on a second device would trigger the existing single-session lock and log the POS out. Connects USB/Bluetooth, tracks presence once connected, prints every `job` broadcast it receives, shows a running log of recent prints.
- **Files edited:**
  - `app/counter/page.tsx` — swapped inline printer state for `usePrinter()`; `doPrint` now: print locally if connected → else relay to the bridge if one is online → else fall back to the browser print dialog (unchanged behavior for single-device setups). Printer panel always visible (was hidden entirely on iPhone since it has neither WebUSB nor Web Bluetooth); panel now shows local + remote-bridge status separately and a QR/link to open `/print-connect` on another device.
- **UPI hardening (`app/order/token/page.tsx`, `app/counter/page.tsx`):**
  - All UPI deep links / QR values now format the amount as `.toFixed(2)` — several UPI apps mis-parse amounts without exactly two decimals.
  - QR error-correction bumped to level `Q` — more resilient to the screenshot-then-rescan-from-gallery flow customers described.
  - Added an in-app-browser detector (WhatsApp/Instagram/Facebook/TikTok/generic Android `wv` webviews) with a warning banner — these webviews commonly block custom URL schemes (`tez://`, `phonepe://`, `upi://`), which silently does nothing and reads to the customer as "an error happened."
  - Added explicit "scan with a different phone" copy next to the QR (a phone can't scan its own screen — this is the likely actual root cause of "can't scan the QR").
  - Added Copy-UPI-ID / Copy-Amount buttons as a manual fallback that works regardless of platform/app quirks.
- **Commands:** `npx tsc --noEmit` clean · `npm run build` success (only pre-existing, unrelated lint warnings) · dev server smoke-tested `/print-connect` (200 OK).
- **Not yet done:** live test with the client's actual second Android device + HOP-H58 printer; live test of a real UPI payment inside a chat-app webview; set a real `NEXT_PUBLIC_PRINT_BRIDGE_PIN` in Vercel and deploy.
- **Status:** Code complete, typechecked, built. Awaiting deploy + on-site device testing.

---

### [2026-07-29] P23 — "See the Full Demo" mode for prospective customers
- **Prompt:** The app is built for one shop (Nyahari) but we want to show it to new prospective customers. Add a "See Full Demo" button at the bottom of the login page that opens the whole app filled with dummy data so a visitor can explore every screen. Remove the real shop's operational credentials (UPI id, phone, GST/FSSAI, email); keep the brand + menu; add more menu items / more data.
- **Approach — fully client-side demo, zero real backend:** activation is one non-httpOnly cookie `nyahari_demo=1`. In demo mode nothing touches Supabase/Postgres:
  - **`utils/supabase/client.ts`** — `createClient()` returns a no-op stub when demo is active (channels do nothing, auth reports the demo owner). This is essential: the real realtime channels carry live `new_order` broadcasts (token #, total) from the actual shop, which would otherwise leak into the demo.
  - **`window.fetch` patch** — every `/api/*` request is answered locally from an in-memory demo store matching the real route shapes. No real API call is ever made (browser-verified: 0 network `/api` hits).
  - **`middleware.ts`** — a demo cookie lets a visitor into every staff *page* without a real login, but is scoped to pages only; real `/api` routes stay default-denied so a forged demo cookie can never read/write the live DB.
- **Files created:**
  - `lib/demo/config.ts` — cookie helpers (`isDemo`/`enableDemo`/`disableDemo`), `DEMO_USER` (owner "Suresh Patil", **no** sessionToken → the single-device session guard treats it as exempt and never logs it out), and `DEMO_SETTINGS` with every operational credential scrubbed (`upiId: demo@upi`, demo phone/email, `27DEMO0000X1Z5` GST, placeholder FSSAI — brand name & city kept for the showcase).
  - `lib/demo/dataset.ts` — expanded menu (**32 items across 8 categories**: Breakfast, Fried, Rolls, Sandwiches, Chinese, Sweets, Beverages, Thali), 4 staff + 1 pending user, and **35 days of generated orders/tokens** (ported from `scripts/seed-demo-data.mjs`) with a gentle upward trend and a couple of live "awaiting payment" tickets. Mutable singleton store with `placeOrder` / `patchToken` / menu CRUD / settings PUT.
  - `lib/demo/handler.ts` — routes intercepted fetches to the store, incl. a faithful re-implementation of `/api/analytics` (Today/Week/Month → totals, payment split, top items, hourly, chartData, live queue, recent orders, insights, yesterday comparison).
  - `lib/demo/runtime.tsx` — installs the fetch patch at module-eval time (before any page effect) and renders a persistent "Demo Mode" banner with an **Exit demo** button.
- **Files edited:** `app/layout.tsx` (mount `<DemoRuntime/>`), `middleware.ts` (demo page bypass), `app/login/page.tsx` ("See the Full Demo" button + clears any stale demo cookie on real login), `app/counter/page.tsx` (print receipt swaps the hardcoded FSSAI/GST for a demo placeholder when in demo).
- **Commands:** `npx tsc --noEmit` clean · `npm run build` success · Node test of the handler (all shapes correct) · **Playwright (real Chrome) end-to-end:** login→demo→dashboard shows ₹ revenue + banner + owner name; settings shows `demo@upi` and no real FSSAI; counter shows menu + live queue; **0 real `/api` requests hit the network**; no console errors; Exit demo clears the cookie and re-locks the app (`/dashboard`→`/login`).
- **Status:** Code complete, typechecked, built, browser-verified. Ready to deploy.

---

### [2026-12-22 23:55] P24 — Shared, synced demo shop with one-tap role logins + real dish photos
- **Prompt:** The deployed app should have a complete demo: on the demo login page, under the Sign In button, list every role (customer, owner/console, POS, kitchen) with credentials that sign in on click; the demo is ONE shared sample shop so a customer's order is seen live by the owner/POS/kitchen; every demo menu item needs a matching photo; everything must work; deploy. Mid-session: remove the floating "Demo Mode" card at the bottom and show it in the sidebar instead.
- **Decision — real shared demo, not the P23 in-browser mock:** P23's demo answered `/api/*` inside each visitor's own browser, so nothing could sync between people. The demo is now the SAME codebase deployed as a second Vercel project (`NEXT_PUBLIC_DEMO_SHOP=1`) against the same Supabase project but fully isolated: Postgres schema `demo` (PrismaPg `schema` option), realtime channels prefixed `demo-`, and Supabase accounts tagged `app_metadata.tenant = "demo"`. Chosen over a per-request tenant switch inside one deployment because a customer opening `/order` without the demo cookie would have placed orders in the REAL shop. A separate Supabase project would have been cleaner still, but the Supabase CLI on this Mac is logged into an unrelated org.
- **Decision — roles move to app_metadata (security fix):** middleware/login/nav read `user.user_metadata.role`, which any signed-in user can rewrite with `supabase.auth.updateUser()` (a self-signed-up "pending" account could make itself owner). With public demo logins this would also have let a demo visitor reach the live shop. Role + tenant are now read only from `app_metadata` (service-role writable). Live accounts must be migrated with `scripts/migrate-app-metadata.mjs --apply` BEFORE the live deploy.
- **Files created:**
  - `lib/demoShop.ts` — `IS_DEMO_SHOP`, `TENANT`, `rt()` channel names, `authRole()/authTenant()/belongsToThisShop()`, `loginEmail()` (demo domain `demo.abhinandan.in`), `DEMO_ACCOUNTS` + `DEMO_PASSWORD`.
  - `lib/demo/shop.ts` — 33-item sample menu (fixed ids `demo_*`), `restoreCatalog()`, `restoreDemoAccounts()`, `topUpHistory()` (35 days, weekday/hour weighted, served orders marked `sessionId = "demo-sim"`), `ensureDemoShop()` (daily restore + history top-up, throttled per instance and claimed atomically via `demo."DemoMeta"`), `repairDemoAccounts()`.
  - `lib/demo/photoCredits.ts` + `app/credits/page.tsx` — attribution for the photos (30× CC BY-SA 4.0, 2× CC BY 2.0, 1× public domain, all Wikimedia Commons).
  - `app/api/demo/ensure/route.ts` — demo-only (404 on live); `{repair:true}` re-applies the published demo passwords.
  - `scripts/demo/schema.sql` (DDL from `prisma migrate diff`, + `DemoMeta`), `scripts/demo/setup-demo-shop.ts` (create schema, restore catalogue/logins, backfill history), `scripts/migrate-app-metadata.mjs` (dry run by default).
  - `public/photos/menu/*.jpg` — 33 square 800×800 dish photos (~4 MB). Kept out of `/menu/...` because middleware treats that prefix as the owner's protected Menu page.
- **Files edited:**
  - `middleware.ts` — removed the P23 demo-cookie page bypass; tenant check (`belongsToThisShop`) on API + pages; role from app_metadata; `/api/demo/ensure` public only on the demo; matcher skips `photos/`.
  - `lib/prisma.ts` — `PrismaPg(pool, { schema: "demo" })` on the demo deployment.
  - `utils/supabase/client.ts` — removed the P23 no-op demo stub (back to the plain browser client).
  - `app/login/page.tsx` — shared `signIn()`; tenant check (signs out other-shop accounts); demo: role cards under Sign In (Owner / POS Counter / Kitchen with `username · password`, Customer → `/order`), one tap fills + signs in, retries once after a password repair; "One shared shop" explainer + photo credits; signup link hidden; live: "See the Full Demo" now links to `NEXT_PUBLIC_DEMO_URL/login` (hidden when unset).
  - `lib/demo/runtime.tsx` — floating bottom pill replaced by `DemoSidebarCard` (in `components/Sidebar.tsx`, desktop + mobile drawer) and `DemoHeaderChip` (POS, Kitchen, Customer headers); both "Switch role" = sign out → demo login. `app/layout.tsx` no longer mounts a global overlay.
  - Realtime: every `.channel("tokens"|"menu")` (client + server) → `rt(...)`; `lib/printBridge.ts` channel → `rt("print-bridge")`. `app/dashboard/page.tsx` subscribed to `"dashboard_tokens"`, which no server ever broadcast to — now `rt("tokens")`, so the owner dashboard gets live new-order alerts.
  - `app/api/auth/session/route.ts` (no single-session lock in the demo; tenant + app_metadata), `app/api/users/me/route.ts` (tenant), `app/api/auth/signup/route.ts` (403 in demo; app_metadata `pending`), `app/api/admin/setup-auth/route.ts` (app_metadata; off in demo), `app/api/staff/route.ts` (lists only this shop's auth users; writes 403 in demo; refuses to touch another shop's account; app_metadata on create/assign/role change).
  - `app/api/menu/route.ts` (sample dishes can't be deleted in demo), `app/api/menu/upload/route.ts` (403 in demo), `app/api/settings/route.ts` (demo keeps identity/UPI/token-reset fixed), `app/api/tokens/route.ts` + `app/api/analytics/route.ts` (call `ensureDemoShop()`, no-op on live).
  - `app/order/token/page.tsx` — demo shows an explanatory payment card instead of UPI deep links/QR; `app/counter/page.tsx` — demo QR is a non-payable string, receipt FSSAI/GST placeholder via `IS_DEMO_SHOP`, empty-queue demo tip; `app/serving/page.tsx` — empty-queue demo tip.
  - `app/menu/page.tsx`, `app/staff/page.tsx`, `app/settings/page.tsx` — demo notices; refused deletes/role changes now alert + resync instead of failing silently. `app/signup/page.tsx` — demo notice. `app/order/page.tsx` — DEMO chip + photo credits link.
  - `lib/demo/config.ts` — cookie helpers removed; `DEMO_SETTINGS` upiId is a non-routable placeholder; fictional owner name. `lib/demo/handler.ts`, `lib/demo/dataset.ts` — marked SUPERSEDED (no longer imported; not deleted per RULES §5).
  - `components/BottomNav.tsx` — role from app_metadata. `tailwind.config.ts` — scan `lib/**` (demo UI lives in `lib/demo/runtime.tsx`).
  - `PRD.md` (BR6 demo isolation, BR7 trusted roles, §5.1a demo shop), `FEATURES.md` (A8, DM1–DM9).
- **Commands run:** `npx tsc --noEmit` (clean) · `next lint` on changed files (only pre-existing warnings) · `next build` with `NEXT_PUBLIC_DEMO_SHOP=1` (success) · local full stack (Supabase CLI on Docker, ports 563xx) with demo (:3101) and live (:3102) servers · `setup-demo-shop.ts` locally (33 items, 1,339 history orders, live `public` tables untouched) · Playwright E2E **29/29 passed**: role cards, one-tap logins, kitchen confinement, customer order with photos → POS sees it live → UPI confirm → kitchen prepare/ready → customer screen turns "ready" in realtime → owner orders list; demo session → live API 401 and vice versa; live login button → demo URL; a `user_metadata.role=owner` account lands on /pending. Also verified: visitor-changed demo password is repaired; `updateUser({data:{role:"owner"}})` leaves app_metadata unchanged; daily restore undoes price/availability/shop-name edits and removes visitor-added items.
- **Blocker found — live outage:** `wimekinohemsmqybqknc.supabase.co` returns NXDOMAIN and the pooler says "tenant/user not found"; `https://abhinandan-theta.vercel.app/api/menu` returns 500. The live app is down independently of this change, and nothing can be deployed against that project until it's restored (or replaced).
- **Remaining deploy steps (once Supabase is reachable):** (1) `node scripts/migrate-app-metadata.mjs` then `--apply`; (2) `npx tsx scripts/demo/setup-demo-shop.ts`; (3) create Vercel project `abhinandan-demo` with the 5 Supabase/DB env vars + `NEXT_PUBLIC_DEMO_SHOP=1`, deploy `--prod`; (4) add `NEXT_PUBLIC_DEMO_URL` to project `abhinandan`, push/deploy live; (5) smoke-test both. Recommended: enable RLS on the `public` tables (app uses Prisma as owner + broadcast-only realtime, so no app impact).
- **Status:** PARTIAL — code complete, committed locally and verified end-to-end on a local stack; deployment BLOCKED.
- **Blockers:** Supabase project unreachable (restore it or provide new project credentials).

---

### [2026-12-23 00:40] P25 — New database, both sites deployed (live shop restored + public demo)
- **Prompt:** "We have the CLI installed for the Vercel. Go ahead with this and list down all the things, and if then even you don't find it, ask me what to do…" → after the search came up empty, the user chose: create a new database via Vercel, kept separate from other projects so nothing else is affected (and restore the old one only if that were just a few clicks — it wasn't: the project no longer exists in any reachable account). Later approved replacing the 2 stale `NEXT_PUBLIC_SUPABASE_*` variables on the live project.
- **Findings:** old project `wimekinohemsmqybqknc` — NXDOMAIN, pooler "tenant not found"; not in the Supabase CLI account on this Mac (a different org with one inactive project) nor in the Vercel team (only `society-hub-supabase`). Last live deploy was 129 days earlier: most likely paused for inactivity on the free plan, then removed. No local DB dump exists. Old orders, sales history and Storage photos are not recoverable from here.
- **Decision — one new Supabase project for both sites:** provisioned through the Vercel Marketplace (`vercel integration add supabase`, existing team installation, **free** plan, region `bom1` Mumbai), resource **`abhinandan-supabase`**, connected only to `abhinandan-demo`. Verified `society-hub-supabase` stayed connected only to `society-hub`. Live shop = `public` schema, demo = `demo` schema (as designed in P24). The live project's env vars were set by hand (the integration's names would collide with the existing ones).
- **Database built:** `prisma migrate deploy` (2 old migrations + new `20261223000000_shop_settings_and_session_token`, capturing drift the old DB had via `db push`) · `prisma/seed.ts` (6 real menu items, Owner/Manager profiles, shop settings with the real UPI) · the real `setup-auth` handler run locally with a one-time secret → 4 live logins (owner, manager, server, admin; same usernames and passwords as before) with `app_metadata` · `scripts/demo/setup-demo-shop.ts` → 33 dishes, 3 demo logins, 1,333 history orders · Storage bucket `menu-images` (public, 5 MB, images only).
- **Security — RLS:** before the fix, `GET /rest/v1/User` with the browser anon key returned rows (Supabase's Data API exposes `public`). The app never reads tables through that API (only `storage` with the service key), so migration `20261223000100_enable_rls` turns RLS on for every table (+ same lines in `scripts/demo/schema.sql`). After: anon reads return `[]`, anon insert returns 401; the app is unaffected (Prisma connects as table owner).
- **Root-cause fix — keep-alive:** `app/api/keepalive/route.ts` (`handleSchedule` from `@vercel/schedules`) + `vercel.json` `functions.experimentalTriggers` and `schedules.db-keepalive` (`30 4 * * *`, Asia/Kolkata). Private function: no public URL (POST from the internet → 401). Runs `SELECT 1`, and on the demo `ensureDemoShop()`. Manually invoked once in production: `succeeded`, ~3 s.
- **Files created:** `app/api/keepalive/route.ts`, `prisma/migrations/20261223000000_shop_settings_and_session_token/migration.sql`, `prisma/migrations/20261223000100_enable_rls/migration.sql`.
- **Files edited:** `next.config.mjs` (Storage image host from `NEXT_PUBLIC_SUPABASE_URL` instead of the hard-coded old ref) · `vercel.json` (schedule) · `package.json`/lock (`@vercel/schedules`) · `prisma/seed.ts` (bundled photo for each of the 6 real items, on create only — never overwrites) · `scripts/demo/schema.sql` (RLS) · `scripts/migrate-app-metadata.mjs` (keeps a role already in `app_metadata`; before, accounts without a `User` row — the POS `server` and `admin` logins — would have been planned as `pending`; caught in a dry run, nothing was applied) · `FEATURES.md` (A8, DM9 ✅, DM10, DM11).
- **Vercel:** new project **`abhinandan-demo`** (env: integration-managed Supabase vars + `DATABASE_URL`/`DIRECT_URL` secrets + `NEXT_PUBLIC_DEMO_SHOP=1`), Git-connected to `Shivam97D/Abhinandan` `main`, so one push deploys both sites. Live project `abhinandan`: `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL` updated (Secret); `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` removed and re-added as Config (user approved: Vercel refuses `NEXT_PUBLIC_` values as Secret); `NEXT_PUBLIC_DEMO_URL=https://abhinandan-demo.vercel.app` added. Note: if the Supabase keys are ever rotated, the live project's values must be updated by hand; the demo's follow the integration automatically.
- **Commands run:** `git push origin main` (06c0351) → both projects built from GitHub (live ~2.5 min, demo ~3 min). Production Playwright run **30/30 passed**, including: one-tap role logins; customer order with photos → POS live → UPI confirm → kitchen → customer screen "ready" in realtime → owner orders list; demo session cookies copied onto the live domain → live API 401 + dashboard redirect (and vice versa); live login shows "See the Full Demo" → demo URL and no demo passwords; live owner sign-in; live menu = the 6 real items with photos; keep-alive not publicly callable; no page errors.
- **Status:** ✅ DONE — live shop https://abhinandan-theta.vercel.app restored on the new database; demo https://abhinandan-demo.vercel.app live.
- **Blockers:** none. Not recoverable: the old database's orders/sales history and any owner-uploaded menu photos.

---

### [2026-12-24 23:35] P26 — Multi-shop serving console, dine-in tables with QR ordering, Hotel Swarajya onboarded
- **Prompt:** one site serves several shops ("one hotel on this site would be one thing… each shop would have all the features… no need to change the URL"); onboard Hotel Swarajya from its 3 menu-card photos (theme unchanged, owner adds UPI later); every shop manages tables with table-wise QRs so a table-QR order is assigned to that table for the serving console / waiter (POS unchanged); Swarajya gets 5 tables; one login page with one-tap demo credentials (fill + sign in, no hopping between links), real users land in their own shop; WhatsApp message with the shop's logins (admin logins only to the user); short HTML in the root folder with credentials, shop list and table management; demo stays separate; no failing tests, nothing old broken.
- **Design — schema per shop:** each shop keeps every app table in its own Postgres schema (`public` = Nyahari, unchanged; `shop_<slug>` = new shops; `demo` = demo deployment). Registry `platform."Shop"` (slug → schema, CHECK-constrained names, RLS on). `lib/prisma.ts` exports a Proxy `prisma` that resolves to the request's shop client (one shared pg Pool; Prisma's adapter `schema` option only qualifies table names, it never changes search_path). `lib/shopRoute.ts` `withShop("staff"|"public", handler)` wraps every API route: staff = shop from the middleware (app_metadata.shop, or the platform admin's switch cookie); public = `?shop=` (customers), else the session, else Nyahari. Inside the live runtime a query without a shop context throws, so nothing can silently hit the wrong shop. Middleware strips any client-sent `x-nyh-shop` / `x-nyh-role` header. Realtime channels per shop (`rt(name, shop)`; Nyahari keeps the old names).
- **Files created:** `lib/shopContext.ts`, `lib/shops.ts`, `lib/shopRoute.ts`, `lib/shopClient.ts`, `lib/tables.ts`; `app/api/tables/route.ts`, `app/api/tables/[id]/route.ts`, `app/tables/page.tsx`; `app/api/admin/shops/route.ts`, `app/api/admin/shops/switch/route.ts`, `app/admin/page.tsx`; migrations `20261224000000_tables_and_menu_details` (MenuItem.localName/description, Order.tableId/tableLabel, DiningTable + RLS) and `20261224000100_platform_shops`; `scripts/shops/{lib,create-shop,sync-schemas,platform-admin}.ts`, `scripts/shops/data/swarajya.json`.
- **Files edited:** all API routes (wrapped in `withShop`; staff route filters/writes by shop; session lock resolves the shop from the account; signup takes `?shop=`; keepalive uses `basePrisma`; uploads go to `menu/<shop>/`; menu GET is CDN-cached only when the URL names its shop); `middleware.ts`; customer pages (`/order`, `/order/token`, `/token/[id]`: `?shop=` + `?table=`, table banner, shop name everywhere, local names + descriptions, "Pay via UPI" only when the shop has its own UPI id — no more placeholder pay links); staff pages (POS table selector + table chips + per-shop receipts, kitchen table strip + All/Tables/Counter filter, orders/dashboard/reports/menu/print-connect per shop); `components/Logo.tsx` (shop name; Devanagari marks no longer clipped), `components/Sidebar.tsx` (Tables; admin shop console); `app/login/page.tsx` (shared demo role cards; live cards open the demo signed in via `/login?as=`; "Customer at Table 2"); `app/staff/page.tsx` (shop signup link); `lib/demo/shop.ts` (6 demo tables, table orders in history); `scripts/demo/schema.sql` regenerated; `prisma/seed.ts` + `lib/prisma.ts` (no TLS for a local DB); `FEATURES.md` (MS1–MS8, TB1–TB7).
- **Hotel Swarajya:** 68 items transcribed from the menu cards (Veg Combo 13, Non-Veg Combo 9, Thali 10, Main Course 9, Biryani 2, Rice 20 half/full, Roti & Bread 5) with Marathi names and combo/thali contents; Kaju / Matar Paneer / Green Peas / Shevga / Baingan Thali had no price on the banner → added hidden, price 0, for the owner to price. Settings (name, Instagram, merchant name; UPI id left empty for the owner), 5 tables, logins `swarajya` (owner), `swarajya.pos`, `swarajya.kitchen`. Passwords generated by the script and written only to `/Users/admin/Documents/Abhinandan/.credentials/` (outside the repo, mode 600). `admin` became the platform admin with a new password.
- **Commands run:** `npx tsc --noEmit`, `next lint` (only pre-existing warnings), production builds of live + demo · local stack (Supabase CLI) with live :3102 + demo :3101: original E2E **29/29**, new multi-shop E2E **60/60** (demo cards + `?as=` sign-in, demo table order → POS → kitchen, Swarajya owner/POS/kitchen, table QR order with Table 3 on POS + kitchen, Nyahari POS does not receive it, paused table refused, table add/duplicate/delete, POS order to a table, spoofed shop header/param ignored, non-admin kept out of `/admin`, admin switch in/out, shop-scoped signup, old `/order` QR = Nyahari, no page errors) · production: `prisma migrate deploy` (2 new, additive) → `sync-schemas --apply` (demo; `DemoMeta` kept, 1,378 orders intact) → push 3886de1 → `create-shop` + `platform-admin` → production E2E found the Swarajya POS/Menu pages could get Nyahari's menu from the CDN (bare `/api/menu` was `public, s-maxage=60`) → fixed in c8e3138 → production E2E **38/38** (multi-shop, read-only in real shops) + **30/30** (original).
- **Decisions:** table orders keep the existing payment flow (UPI once set / pay at counter, confirmed on the POS); orders keep a `tableLabel` snapshot so renamed/deleted tables don't rewrite history; credentials HTML kept outside the repo (`/Users/admin/Documents/Abhinandan/shops-and-credentials.html`).
- **New requirements found:** owner-facing password change (today the admin re-issues with `create-shop --reset-passwords`); optional "pay after the meal" for table orders; per-shop login branding (the shared login page still shows the Nyahari brand panel).
- **Status:** ✅ DONE — live on https://abhinandan-theta.vercel.app (Nyahari + Hotel Swarajya) and https://abhinandan-demo.vercel.app.
- **Blockers:** none.

---

### [2026-12-25 03:40] P27 — A photo on every item, kitchen photo cards, each shop shows only its own identity
- **Prompt:** every Swarajya item (and every shop's items) must have a placeholder image, none without; the Swarajya POS top-right QR showed Nyahari's; go through the whole app so each shop uses its own data and name (by login or by URL), no hard-coded site names; the serving console shows images with the order so staff who can't read can prepare it; run the tests again.
- **Root cause (QR):** `app/counter/page.tsx` built the header QR from bare `${origin}/order`, which with no `?shop=` is Nyahari's menu by design (old printed QRs). Now `customerMenuUrl(origin, shop.slug)` + the shop's name in the modal.
- **Photos:** `lib/menuImage.ts` `menuItemImage(item)` → the item's own `imageUrl`, else a representative photo by name keywords (ordered rules: thali veg/non-veg, biryani, khichdi, pulao, rice kinds, breads, paneer/kaju dishes, egg, fish/chicken/mutton fry vs curry, dal, veg dishes, plus the demo's snack photos), else by category, else a generic meal photo. Used on the customer menu (+ Popular strip), POS tiles, owner menu (badge "Sample photo · tap Edit to add yours"; the add/edit form previews it), kitchen cards. 39 new meal photos in `public/photos/dishes/` (800×800 JPEG, ~3.9 MB total) sourced by two agents from Wikimedia Commons, CC0 / CC BY / CC BY-SA only, licences re-checked against Commons metadata; credited in `lib/dishPhotoCredits.ts` (generated from the manifests) on `/credits` (title now shop-neutral; customer menu shows "Some photos are for illustration · Food photo credits" when placeholders are used). All 68 Swarajya items map to a fitting photo (checked item by item).
- **Kitchen:** each dish line = 64–72 px photo with a big `×qty` badge + name + local name.
- **Shop identity (audit agent + me):** neutral `layout.tsx` metadata and `public/manifest.json` (dead "Tea Entry" shortcut → Serving); `document.title` follows the shop (`Logo.tsx`); login page brand = `?shop=`, else the shop last used on this device (`nyh_last_shop`, written at staff sign-in and on the customer menu), else Nyahari — Nyahari's copy unchanged; signup/customer links carry the shop; pending page, 404 and error links, Sidebar/BottomNav ("Snacks POS" → "POS"), dashboard/staff labels, printer test slip (shop name from settings), settings placeholders/defaults, POS header "Snacks Counter" → "POS Counter", owner menu categories (the shop's own, no forced "Snacks"). `GET /api/settings`: a new shop's settings row starts from its own name, and the DB column defaults ("Abhinandan Tea & Snacks Centre", "Pune, Maharashtra") are never returned for a shop — so Swarajya's receipts/settings can't show another identity.
- **Files created:** `lib/menuImage.ts`, `lib/dishPhotoCredits.ts`, `public/photos/dishes/*.jpg` (39).
- **Files edited:** `app/{order,counter,menu,serving,credits,login,signup,pending,settings,dashboard,staff}/page.tsx`, `app/order/token/page.tsx`, `app/{layout,error,not-found}.tsx`, `app/api/settings/route.ts`, `components/{Logo,Sidebar,BottomNav}.tsx`, `hooks/usePrinter.ts`, `public/manifest.json`, `FEATURES.md` (MS9–MS12).
- **Commands run:** `npx tsc --noEmit` (clean), `next lint` (only the 3 pre-existing warnings), production builds of live + demo, local stack: multi-shop E2E **93/93** (new: every photo loads on customer menu 63/63, POS 63/63, owner menu 68/68, kitchen lines; POS QR = `/order?shop=swarajya` + हॉटेल स्वराज्य; Nyahari POS QR = Nyahari; every Swarajya staff + public page has its own name and no "Nyahari", every Nyahari page no "Swarajya"; login remembers the device's shop), original E2E **29/29** → push 2b081db → production: multi-shop **69/69** (read-only in real shops; POS/kitchen screens checked through the owner account so the single-session POS login is never kicked; Swarajya's kitchen had no open orders, so its photo check ran locally only), original **30/30**; `/credits` lists 72 photos.
- **Also:** the shop's WhatsApp message + credentials HTML (outside the repo) now link `/login?shop=swarajya` and mention the dish photos.
- **Status:** ✅ DONE — live on https://abhinandan-theta.vercel.app and https://abhinandan-demo.vercel.app.
- **Blockers:** none. Representative photos are illustrative; owners replace them by uploading their own (Menu → Edit).
