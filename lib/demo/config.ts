// ─── Demo shop: credential-scrubbed constants ────────────────────────────────
// The public demo is a real, shared shop running on its own deployment and its
// own `demo` database schema (see lib/demoShop.ts and lib/demo/shop.ts). These
// are the shop settings it is restored to every day. The Nyahari brand name and
// city stay (it's a product showcase), but every operational credential is an
// obviously-fake placeholder. The UPI id is deliberately not a routable UPI
// handle, and the demo never renders a payable UPI link or QR.

export const DEMO_SETTINGS = {
  id: "default",
  shopName: "Nyahari Snacks Centre",
  location: "Pune, Maharashtra",
  phone: "+91 90000 00000",
  email: "hello@demo.nyahari.app",
  gstNumber: "27DEMO0000X1Z5",
  fssaiNumber: "DEMO-FSSAI-0000",
  website: "www.nyahari.app",
  upiId: "nyahari.demo@not-a-real-upi",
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

/** Used only by the superseded in-browser demo (lib/demo/handler.ts). */
export const DEMO_USER = {
  id: "demo_owner",
  name: "Vikram Joshi",
  role: "owner",
  section: null as string | null,
  phone: "+91 90000 00000",
  supabaseId: "demo-owner-supabase-id",
  sessionToken: null as string | null,
};
