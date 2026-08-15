// ─── Demo mode: shared config & credential-scrubbed constants ────────────────
// Demo mode lets a prospective customer explore the whole app filled with
// realistic dummy data, WITHOUT any real backend call and WITHOUT exposing the
// live shop's operational credentials (UPI id, phone, GST/FSSAI, email, etc.).
//
// Activation is a single non-httpOnly cookie so BOTH the server middleware and
// the client runtime can read it. Everything in demo is faked client-side:
//   • utils/supabase/client → returns a no-op stub (no realtime leak)
//   • window.fetch → intercepted and answered from the in-memory demo store
//   • middleware → lets demo users into protected pages without real auth

export const DEMO_COOKIE = "nyahari_demo";

/** True only in the browser when the demo cookie is present. */
export function isDemo(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").some((c) => c === `${DEMO_COOKIE}=1`);
}

/** Turn demo mode on (client). Cookie is session-length + path=/ so every route sees it. */
export function enableDemo(): void {
  if (typeof document === "undefined") return;
  // 12h max-age is plenty for a walkthrough and self-expires.
  document.cookie = `${DEMO_COOKIE}=1; path=/; max-age=43200; samesite=lax`;
}

/** Turn demo mode off (client) and forget it everywhere. */
export function disableDemo(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${DEMO_COOKIE}=; path=/; max-age=0; samesite=lax`;
  try {
    localStorage.removeItem("owner_session_token");
  } catch {
    /* ignore */
  }
}

// ─── Scrubbed shop settings shown in demo ────────────────────────────────────
// The Nyahari brand name / city stay (it's a product showcase), but every real
// operational credential is replaced with an obviously-fake demo placeholder.
export const DEMO_SETTINGS = {
  id: "default",
  shopName: "Nyahari Snacks Centre",
  location: "Pune, Maharashtra",
  phone: "+91 90000 00000",
  email: "hello@demo.nyahari.app",
  gstNumber: "27DEMO0000X1Z5",
  fssaiNumber: "10000000000000",
  website: "www.nyahari.app",
  upiId: "demo@upi",
  upiMerchantName: "Nyahari Demo",
  teaPricePerCup: 12,
  morningStart: "07:00",
  morningEnd: "14:00",
  eveningStart: "14:00",
  eveningEnd: "22:00",
  tokenResetTime: "07:00",
  smsOnTokenReady: true,
  dailyReportWhatsapp: true,
  manualUpiConfirm: true,
  updatedAt: new Date().toISOString(),
};

/** The logged-in "owner" the demo pretends to be. No sessionToken → the
 *  single-device session guard treats it as exempt and never logs it out. */
export const DEMO_USER = {
  id: "demo_owner",
  name: "Suresh Patil",
  role: "owner",
  section: null as string | null,
  phone: "+91 90000 00000",
  supabaseId: "demo-owner-supabase-id",
  sessionToken: null as string | null,
};
