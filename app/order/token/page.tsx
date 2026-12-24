'use client';

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Share2, Loader2, Flame, Sparkles, CheckCircle2, Check, Clock } from "lucide-react";
import { Logo, TeaCupIcon } from "@/components/Logo";
import { createClient } from "@/utils/supabase/client";
import QRCode from "react-qr-code";
import { DEFAULT_SHOP_SLUG, IS_DEMO_SHOP, rt } from "@/lib/demoShop";
import { readCustomerParams, shopQuery, type ShopInfo } from "@/lib/shopClient";


// ─── Live clock hook ──────────────────────────────────────────────────────────
function useLiveClock() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const tick = () =>
      setTime(
        new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })
      );
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return time;
}


// ─── Audio ────────────────────────────────────────────────────────────────────
function playSynthSound(type: string) {
  if (typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    if (type === "smooth-served") {
      const osc1 = ctx.createOscillator(), gain1 = ctx.createGain();
      osc1.type = "sine"; osc1.frequency.setValueAtTime(523.25, now);
      gain1.gain.setValueAtTime(0.15, now); gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
      osc1.connect(gain1); gain1.connect(ctx.destination); osc1.start(now); osc1.stop(now + 0.6);
      const osc2 = ctx.createOscillator(), gain2 = ctx.createGain();
      osc2.type = "sine"; osc2.frequency.setValueAtTime(659.25, now + 0.08);
      gain2.gain.setValueAtTime(0.15, now + 0.08); gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.7);
      osc2.connect(gain2); gain2.connect(ctx.destination); osc2.start(now + 0.08); osc2.stop(now + 0.7);
    }
  } catch (e) { console.error("Audio error:", e); }
}

// ─── Types ────────────────────────────────────────────────────────────────────
type OrderItem = { qty: number; price: number; menuItem: { name: string } };
type TokenData = {
  id: string;
  tokenNumber: number;
  status: string;
  createdAt?: string;
  order: {
    id: string;
    total: number;
    paymentMethod: string | null;
    createdAt?: string;
    /** Dine-in table this order is served to (null = counter / takeaway). */
    tableLabel?: string | null;
    items: OrderItem[];
  };
};

/** The shop details this page prints (from /api/settings?shop=). */
type ShopDetails = {
  shopName: string;
  location: string;
  website: string;
  upiId: string;
  upiMerchantName: string;
};

// ShopSettings.shopName's database default: a shop that never set its name.
const UNSET_SHOP_NAME = "Abhinandan Tea & Snacks Centre";

// ─── In-app browser detection ────────────────────────────────────────────────
// Custom URL schemes (tez://, phonepe://, paytmmp://, upi://) are frequently
// blocked by webviews embedded inside chat/social apps — a tap silently does
// nothing, which is exactly the "payment error" symptom customers report.
function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|MicroMessenger|TikTok/i.test(ua) || /; ?wv\)/i.test(ua);
}

// ─── Payment label helper ─────────────────────────────────────────────────────
function paymentLabel(method: string | null | undefined, source?: string): { label: string; badge: string } {
  const m = (method || "").toLowerCase();
  if (m === "cash" || m === "counter_cash") return { label: "Counter — Cash Paid ✓", badge: "bg-green-50 text-green-700 border-green-200" };
  if (m === "upi" && source === "counter")  return { label: "Counter — UPI Paid ✓",  badge: "bg-green-50 text-green-700 border-green-200" };
  if (m === "upi")                           return { label: "App — UPI Paid ✓",      badge: "bg-blue-50 text-blue-700 border-blue-200" };
  if (m === "counter_pending")              return { label: "Pay at Counter",         badge: "bg-orange-50 text-orange-700 border-orange-200" };
  return { label: "Payment Pending",         badge: "bg-gray-50 text-gray-600 border-gray-200" };
}

// ─── Status config (hero + badge) ───────────────────────────────────────────
type StatusCfg = {
  dot: string;
  label: string;
  banner: string;
  heroTitle: string;
  heroDesc: string;
  heroBg: string;
  heroIconEl: React.ReactNode;
};

const STATUS_CFG: Record<string, StatusCfg> = {
  awaiting_payment: {
    dot: "bg-orange-400",
    label: "Awaiting Payment",
    banner: "border-orange-300 bg-orange-50 text-orange-700",
    heroTitle: "Show This at the Counter!",
    heroDesc: "Your order is placed. Walk to the counter, show this token and pay there.",
    heroBg: "bg-orange-50",
    heroIconEl: <div className="w-20 h-20 rounded-full bg-orange-100 grid place-items-center"><span className="text-4xl">🧾</span></div>,
  },
  pending: {
    dot: "bg-green-400",
    label: "Order Confirmed",
    banner: "border-green-300 bg-green-50 text-green-700",
    heroTitle: "Order Confirmed!",
    heroDesc: "Paid! Your order is in the queue. We'll start preparing it shortly.",
    heroBg: "bg-green-50",
    heroIconEl: <div className="w-20 h-20 rounded-full bg-green-100 grid place-items-center"><CheckCircle2 size={52} className="text-[var(--success-brand)]" /></div>,
  },
  preparing: {
    dot: "bg-red-400 animate-pulse",
    label: "Being Prepared",
    banner: "border-red-300 bg-red-50 text-red-700",
    heroTitle: "Preparing Your Order!",
    heroDesc: "Our kitchen is making your delicious snacks right now.",
    heroBg: "bg-red-50",
    heroIconEl: <div className="w-20 h-20 rounded-full bg-red-100 grid place-items-center"><Flame size={52} className="text-red-500 animate-pulse" /></div>,
  },
  ready: {
    dot: "bg-amber-400 animate-bounce",
    label: "Ready for Pickup! 🎉",
    banner: "border-amber-300 bg-amber-50 text-amber-700",
    heroTitle: "Ready — Come Collect! 🎉",
    heroDesc: "Your order is ready at the counter. Please collect it now!",
    heroBg: "bg-amber-50",
    heroIconEl: <div className="w-20 h-20 rounded-full bg-amber-100 grid place-items-center animate-bounce"><Sparkles size={52} className="text-[var(--amber-brand)]" /></div>,
  },
  served: {
    dot: "bg-gray-400",
    label: "Served",
    banner: "border-gray-300 bg-gray-50 text-gray-600",
    heroTitle: "Order Served!",
    heroDesc: "Enjoy your food. Thank you for ordering! 🙏",
    heroBg: "bg-gray-50",
    heroIconEl: <div className="w-20 h-20 rounded-full bg-gray-100 grid place-items-center"><Check size={40} className="text-gray-500" /></div>,
  },
};

function statusIcon(s: string) {
  if (s === "preparing") return <Flame size={18} className="text-red-500 animate-pulse" />;
  if (s === "ready")     return <Sparkles size={18} className="text-amber-500" />;
  if (s === "served")    return <Check size={18} className="text-gray-500" />;
  if (s === "pending")   return <CheckCircle2 size={18} className="text-green-600" />;
  return <Clock size={18} className="text-orange-500" />;
}

// ─── Bill ref number ──────────────────────────────────────────────────────────
function billRef(orderId: string) {
  return `ABH-${orderId.slice(-8).toUpperCase()}`;
}

// ─── The Bill Card (shared by page and print) ─────────────────────────────────
function BillCard({
  tokenNumber, tokenData, currentStatus, isCounter, isServed, shopName, footerLine,
}: {
  tokenNumber: string;
  tokenData: TokenData | null;
  currentStatus: string;
  isCounter: boolean;
  isServed: boolean;
  shopName: string;
  footerLine: string;
}) {
  const cfg = STATUS_CFG[currentStatus] || STATUS_CFG.pending;
  const tableLabel = tokenData?.order.tableLabel || null;
  const statusLabel = currentStatus === "ready" && tableLabel ? "Ready to Serve 🎉" : cfg.label;
  const items = tokenData?.order.items || [];
  const total = tokenData?.order.total || 0;
  const orderId = tokenData?.order.id || "";
  const createdAt = tokenData?.order.createdAt || tokenData?.createdAt;
  const dateStr = createdAt
    ? new Date(createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "—";
  const timeStr = createdAt
    ? new Date(createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true })
    : "—";
  const pay = paymentLabel(tokenData?.order.paymentMethod, isCounter ? "counter" : "app");
  const liveClock = useLiveClock();

  return (
    <div
      id="bill-card"
      className={`w-full max-w-sm mx-auto rounded-2xl overflow-hidden shadow-lg transition-all duration-500 ${
        isServed ? "opacity-40 grayscale pointer-events-none" : ""
      }`}
      style={{ border: `2px solid ${isCounter ? "#E8920A" : "#4A1414"}`, background: "#fff" }}
    >
      {/* ── Bill header strip: label + token number ── */}
      <div
        className="px-5 py-4 flex items-center justify-between"
        style={{ background: isCounter ? "#E8920A" : "#4A1414" }}
      >
        <div>
          <p className="text-[10px] uppercase tracking-widest font-bold text-white/70 leading-none mb-0.5">
            {isCounter ? "Pay at Counter" : "Show to Counter Staff"}
          </p>
          <p className="text-white text-xs font-semibold">{shopName || "\u00A0"}</p>
          {tableLabel && (
            <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-white text-sm font-bold">
              🪑 {tableLabel}
            </p>
          )}
        </div>
        <div className="text-right">
          {/* Live ticking clock — proves bill is live, not a screenshot */}
          {liveClock && (
            <p className="text-[11px] font-mono font-bold text-white/85 mb-1 tabular-nums">
              🕐 {liveClock}
            </p>
          )}
          <p className="text-[10px] text-white/60 uppercase tracking-widest mb-0.5">Token</p>
          <p
            className="font-bold leading-none"
            style={{ fontSize: "2.6rem", fontFamily: "serif", color: "white" }}
          >
            #{tokenNumber}
          </p>
        </div>
      </div>

      {/* ── Bill meta row: ref no, date, time ── */}
      <div className="flex items-center justify-between px-5 py-2.5 border-b border-dashed border-[#E8D5C4] bg-[#FBF5EC]">
        <div>
          <p className="text-[9px] text-[#9C7A6A] uppercase tracking-widest">Bill No.</p>
          <p className="text-xs font-mono font-bold text-[#4A1414]">{orderId ? billRef(orderId) : "—"}</p>
        </div>
        <div className="text-right">
          <p className="text-[9px] text-[#9C7A6A] uppercase tracking-widest">Date & Time</p>
          <p className="text-xs font-semibold text-[#4A1414]">{dateStr} · {timeStr}</p>
        </div>
      </div>

      {/* ── Items table ── */}
      <div className="px-5 pt-3 pb-1">
        {/* header row */}
        <div className="grid grid-cols-12 gap-1 mb-1 pb-1.5 border-b border-[#E8D5C4]">
          <p className="col-span-5 text-[9px] text-[#9C7A6A] uppercase tracking-widest font-semibold">Item</p>
          <p className="col-span-2 text-[9px] text-[#9C7A6A] uppercase tracking-widest font-semibold text-center">Qty</p>
          <p className="col-span-2 text-[9px] text-[#9C7A6A] uppercase tracking-widest font-semibold text-right">Rate</p>
          <p className="col-span-3 text-[9px] text-[#9C7A6A] uppercase tracking-widest font-semibold text-right">Amount</p>
        </div>

        {items.length === 0 ? (
          <p className="text-xs text-[#9C7A6A] py-2 text-center">Order placed</p>
        ) : (
          items.map((item, i) => (
            <div key={i} className="grid grid-cols-12 gap-1 py-1.5 border-b border-[#F2E6D9] last:border-none">
              <p className="col-span-5 text-xs font-semibold text-[#2D0A0A] leading-tight">{item.menuItem.name}</p>
              <p className="col-span-2 text-xs text-[#6B4F3A] text-center">{item.qty}</p>
              <p className="col-span-2 text-xs text-[#6B4F3A] text-right">₹{item.price}</p>
              <p className="col-span-3 text-xs font-bold text-[#2D0A0A] text-right">₹{item.price * item.qty}</p>
            </div>
          ))
        )}
      </div>

      {/* ── Total row ── */}
      <div
        className="mx-4 mt-1 mb-3 rounded-xl px-4 py-3 flex items-center justify-between"
        style={{ background: isCounter ? "#FFF3DC" : "#F9F0F0" }}
      >
        <p className="text-sm font-bold text-[#4A1414]">Total Amount</p>
        <p className="text-xl font-bold" style={{ color: isCounter ? "#E8920A" : "#4A1414", fontFamily: "serif" }}>
          ₹{total}
        </p>
      </div>

      {/* ── Payment status ── */}
      <div className="px-4 pb-3">
        <div className={`flex items-center justify-between rounded-lg border px-3 py-2 ${pay.badge}`}>
          <p className="text-xs font-bold">{pay.label}</p>
          <div className={`flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-full border ${cfg.banner}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
            {statusLabel}
          </div>
        </div>
      </div>

      {/* ── Footer ── */}
      <div className="px-4 pb-4 pt-1 text-center">
        <div className="border-t border-dashed border-[#E8D5C4] pt-3">
          <p className="text-[10px] text-[#9C7A6A]">
            {shopName ? `Thank you for visiting ${shopName}! 🙏` : "Thank you for visiting! 🙏"}
          </p>
          {footerLine && <p className="text-[9px] text-[#C4A882] mt-0.5">{footerLine}</p>}
        </div>
      </div>
    </div>
  );
}

// ─── Main content ─────────────────────────────────────────────────────────────
function TokenContent() {
  const searchParams = useSearchParams();
  // Which shop this order belongs to (?shop=, default: the original shop) and
  // the table QR it came from (?table=, carried back to the menu link).
  const { shop, table } = readCustomerParams(searchParams.toString());
  const tokenNumber = searchParams.get("token") || "—";
  const orderId     = searchParams.get("orderId") || "";
  const method      = searchParams.get("method") || "upi";

  const [tokenData, setTokenData] = useState<TokenData | null>(null);
  const [loading, setLoading]     = useState(true);
  const [status, setStatus]       = useState<string>("");
  const [sharing, setSharing]     = useState(false);
  const [inAppBrowser, setInAppBrowser] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  useEffect(() => { setInAppBrowser(isInAppBrowser()); }, []);

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(label);
      setTimeout(() => setCopiedLabel(null), 1500);
    } catch {
      window.prompt("Copy this manually:", text);
    }
  };

  // Shop details + UPI configuration loader (this shop's settings)
  const [shopInfo, setShopInfo] = useState<ShopInfo | null>(null);
  const [upiSettings, setUpiSettings] = useState<ShopDetails | null>(null);
  useEffect(() => {
    fetch(`/api/settings${shopQuery(shop)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.shop) setShopInfo(d.shop as ShopInfo);
        if (d.settings) {
          setUpiSettings({
            shopName: d.settings.shopName || "",
            location: d.settings.location || "",
            website: d.settings.website || "",
            upiId: d.settings.upiId || "",
            upiMerchantName: d.settings.upiMerchantName || "",
          });
        }
      })
      .catch(() => {});
  }, [shop]);

  // The shop's own name (Settings), else its registered name.
  const settingsName = upiSettings?.shopName && upiSettings.shopName !== UNSET_SHOP_NAME ? upiSettings.shopName : "";
  const shopName = settingsName || shopInfo?.name || "";
  const shopWebsite = upiSettings ? upiSettings.website || (shop === DEFAULT_SHOP_SLUG ? "nyahari.in" : "") : "";
  const footerLine = [upiSettings?.location || "", shopWebsite].filter(Boolean).join(" · ");

  // Loud repeating ringtone engine for Ready stage
  const [isRinging, setIsRinging] = useState(false);
  const [ringInterval, setRingInterval] = useState<ReturnType<typeof setInterval> | null>(null);

  const startRinging = () => {
    if (typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      const playBeep = () => {
        const now = ctx.currentTime;
        // C5 Tone
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = "sine";
        osc1.frequency.setValueAtTime(523.25, now);
        gain1.gain.setValueAtTime(0.18, now);
        gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.6);

        // E5 Tone
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(659.25, now + 0.08);
        gain2.gain.setValueAtTime(0.18, now + 0.08);
        gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.7);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.08);
        osc2.stop(now + 0.7);
      };

      playBeep();
      const intervalId = setInterval(playBeep, 1600);
      setRingInterval(intervalId);
      setIsRinging(true);
    } catch (e) {
      console.error("Audio error:", e);
    }
  };

  const stopRinging = () => {
    if (ringInterval) {
      clearInterval(ringInterval);
      setRingInterval(null);
    }
    setIsRinging(false);
  };

  useEffect(() => {
    return () => {
      if (ringInterval) clearInterval(ringInterval);
    };
  }, [ringInterval]);

  useEffect(() => {
    if (!tokenNumber || tokenNumber === "—") { setLoading(false); return; }
    fetch(`/api/tokens/by-number/${encodeURIComponent(tokenNumber)}${shopQuery(shop)}`)
      .then((r) => r.json())
      .then((d) => { if (d.token) { setTokenData(d.token); setStatus(d.token.status); } })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [tokenNumber, shop]);

  // Realtime status updates
  useEffect(() => {
    if (!tokenData?.id) return;
    const supabase = createClient();
    const channel = supabase
      .channel(rt("tokens", shop))
      .on("broadcast", { event: "token_update" }, ({ payload }) => {
        if (payload.tokenId === tokenData.id) {
          setStatus((prev) => {
            if (payload.status === "ready" && prev !== "ready") {
              startRinging();
            } else if (payload.status === "served") {
              stopRinging();
              if (prev !== "served") {
                playSynthSound("smooth-served");
              }
            }
            return payload.status;
          });
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [tokenData?.id, ringInterval, shop]); // Include ringInterval to avoid stale closures in broadcast listener

  // Automatically silence/stop ringing if state transitions to served
  useEffect(() => {
    if (status === "served") {
      stopRinging();
    }
  }, [status, ringInterval]);


  const isCounter     = method === "counter";
  const currentStatus = status || (isCounter ? "awaiting_payment" : "pending");
  const isServed      = currentStatus === "served";

  // Dynamic override for customer paying via UPI awaiting verification
  const isUpiAwaiting = (method === "upi" || tokenData?.order.paymentMethod === "upi") && currentStatus === "awaiting_payment";
  
  const tableLabel = tokenData?.order.tableLabel || null;

  const baseCfg = STATUS_CFG[currentStatus] || STATUS_CFG.pending;
  const statusCfg: StatusCfg = isUpiAwaiting ? {
    dot: "bg-blue-400 animate-pulse",
    label: "Awaiting Confirmation",
    banner: "border-blue-300 bg-blue-50 text-blue-700",
    heroTitle: IS_DEMO_SHOP ? "Waiting for Payment" : "Complete UPI Payment",
    heroDesc: IS_DEMO_SHOP
      ? "Demo shop: no real money moves. The POS counter confirms this payment to send the order to the kitchen."
      : "Please scan the QR code below or tap to pay with your mobile UPI app, then wait for confirmation.",
    heroBg: "bg-blue-50/50",
    heroIconEl: <div className="w-20 h-20 rounded-full bg-blue-100 grid place-items-center"><span className="text-4xl">📱</span></div>,
  } : baseCfg;
  // Shop name in the "served" thank-you; table orders are brought to the table.
  const cfg: StatusCfg =
    !isUpiAwaiting && currentStatus === "ready" && tableLabel
      ? {
          ...statusCfg,
          label: "Ready to Serve 🎉",
          heroTitle: "Ready — Coming to Your Table! 🎉",
          heroDesc: `Your order is ready and will be served at ${tableLabel} shortly.`,
        }
      : !isUpiAwaiting && currentStatus === "served" && shopName
        ? { ...statusCfg, heroDesc: `Enjoy your food. Thank you for ordering from ${shopName}! 🙏` }
        : statusCfg;

  // Only ever the shop's own UPI id: no id set yet → no pay links at all.
  const merchantUpi = upiSettings?.upiId || "";
  const upiReady = !!merchantUpi;
  const merchantName = upiSettings?.upiMerchantName || shopName || "Shop";

  // App-specific UPI deep links
  const totalAmount = tokenData?.order.total || 0;
  const tn = encodeURIComponent(`Token #${tokenNumber}${shopName ? ` ${shopName}` : ""}`.slice(0, 50));
  const pa = encodeURIComponent(merchantUpi);
  const pn = encodeURIComponent(merchantName);

  // UPI apps commonly reject amounts without exactly two decimal places.
  const amt = totalAmount.toFixed(2);
  const gpayUrl = `tez://upi/pay?pa=${pa}&pn=${pn}&am=${amt}&cu=INR&tn=${tn}`;
  const phonepeUrl = `phonepe://pay?pa=${pa}&pn=${pn}&am=${amt}&cu=INR&tn=${tn}`;
  const paytmUrl = `paytmmp://pay?pa=${pa}&pn=${pn}&am=${amt}&cu=INR&tn=${tn}`;
  const genericUpiUrl = `upi://pay?pa=${pa}&pn=${pn}&am=${amt}&cu=INR&tn=${tn}`;


  // ── Canvas share ─────────────────────────────────────────────────────────
  const triggerDownload = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `bill-${tokenNumber}.png`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    const text = shopName ? `My order token #${tokenNumber} at ${shopName}` : `My order token #${tokenNumber}`;
    setSharing(true);
    try {
      const items = tokenData?.order.items || [];
      const total = tokenData?.order.total || 0;
      const createdAt = tokenData?.order.createdAt || tokenData?.createdAt;
      const dateStr = createdAt ? new Date(createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "";
      const timeStr = createdAt ? new Date(createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }) : "";
      const oId = tokenData?.order.id || orderId;
      const ref = oId ? billRef(oId) : "—";
      const pLabel = paymentLabel(tokenData?.order.paymentMethod, isCounter ? "counter" : "app").label;

      const W = 680, HEADER = 130, META = 60, COL_H = 36, ITEMS_H = Math.max(items.length, 1) * COL_H + 50, TOTAL_H = 80, PAY_H = 60, FOOTER_H = 70;
      const H = HEADER + META + ITEMS_H + TOTAL_H + PAY_H + FOOTER_H + 40;
      const canvas = document.createElement("canvas");
      canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext("2d")!;

      // Background
      ctx.fillStyle = "#FDFAF4"; ctx.fillRect(0, 0, W, H);

      // Header
      ctx.fillStyle = isCounter ? "#E8920A" : "#4A1414";
      ctx.fillRect(0, 0, W, HEADER);
      ctx.fillStyle = "rgba(255,255,255,0.15)";
      ctx.fillRect(0, 0, W, 4);

      // Shop name
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = "bold 13px sans-serif"; ctx.textAlign = "left";
      ctx.fillText(shopName.toUpperCase(), 32, 36);
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.font = "11px sans-serif";
      ctx.fillText(isCounter ? "Pay at Counter" : "Show to Counter Staff", 32, 56);
      if (upiSettings?.location) ctx.fillText(upiSettings.location, 32, 74);
      if (tableLabel) {
        ctx.fillStyle = "white";
        ctx.font = "bold 18px sans-serif";
        ctx.fillText(`🪑 ${tableLabel}`, 32, 106);
      }

      // Token number
      ctx.fillStyle = "white"; ctx.textAlign = "right";
      ctx.font = "10px sans-serif";
      ctx.fillText("TOKEN", W - 32, 36);
      ctx.font = "bold 72px serif";
      ctx.fillText(`#${tokenNumber}`, W - 32, 110);

      // Meta row
      let y = HEADER;
      ctx.fillStyle = "#FBF5EC"; ctx.fillRect(0, y, W, META);
      ctx.strokeStyle = "#E8D5C4"; ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(0, y + META); ctx.lineTo(W, y + META); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#9C7A6A"; ctx.font = "9px sans-serif"; ctx.textAlign = "left";
      ctx.fillText("BILL NO.", 32, y + 22);
      ctx.fillStyle = "#2D0A0A"; ctx.font = "bold 11px monospace";
      ctx.fillText(ref, 32, y + 40);
      ctx.fillStyle = "#9C7A6A"; ctx.font = "9px sans-serif"; ctx.textAlign = "right";
      ctx.fillText("DATE & TIME", W - 32, y + 22);
      ctx.fillStyle = "#2D0A0A"; ctx.font = "bold 11px sans-serif";
      ctx.fillText(`${dateStr}  ${timeStr}`, W - 32, y + 40);
      y += META;

      // Items header
      const PAD = 32;
      ctx.fillStyle = "#F5EEE3"; ctx.fillRect(0, y, W, 36);
      ctx.fillStyle = "#9C7A6A"; ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "left";  ctx.fillText("ITEM",   PAD, y + 22);
      ctx.textAlign = "center"; ctx.fillText("QTY",  W * 0.62, y + 22);
      ctx.textAlign = "right";  ctx.fillText("RATE", W * 0.77, y + 22);
      ctx.fillText("AMOUNT", W - PAD, y + 22);
      y += 36;

      // Items
      items.forEach((item, i) => {
        ctx.fillStyle = i % 2 === 0 ? "#FFFFFF" : "#FDFAF4"; ctx.fillRect(0, y, W, COL_H);
        ctx.fillStyle = "#2D0A0A"; ctx.font = "bold 12px sans-serif"; ctx.textAlign = "left";
        ctx.fillText(item.menuItem.name, PAD, y + 22);
        ctx.fillStyle = "#6B4F3A"; ctx.font = "12px sans-serif";
        ctx.textAlign = "center"; ctx.fillText(String(item.qty), W * 0.62, y + 22);
        ctx.textAlign = "right";  ctx.fillText(`₹${item.price}`, W * 0.77, y + 22);
        ctx.fillStyle = "#2D0A0A"; ctx.font = "bold 12px sans-serif";
        ctx.fillText(`₹${item.price * item.qty}`, W - PAD, y + 22);
        y += COL_H;
      });
      if (items.length === 0) {
        ctx.fillStyle = "#9C7A6A"; ctx.font = "12px sans-serif"; ctx.textAlign = "center";
        ctx.fillText("Order placed", W / 2, y + 22); y += COL_H;
      }

      // Separator dashed
      y += 8;
      ctx.strokeStyle = "#E8D5C4"; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke();
      ctx.setLineDash([]); y += 8;

      // Total
      ctx.fillStyle = isCounter ? "#FFF3DC" : "#F9F0F0"; ctx.fillRect(PAD, y, W - PAD * 2, 56); y += 8;
      ctx.fillStyle = "#4A1414"; ctx.font = "bold 14px sans-serif"; ctx.textAlign = "left";
      ctx.fillText("TOTAL AMOUNT", PAD + 12, y + 28);
      ctx.fillStyle = isCounter ? "#E8920A" : "#4A1414"; ctx.font = "bold 28px serif"; ctx.textAlign = "right";
      ctx.fillText(`₹${total}`, W - PAD - 12, y + 32);
      y += 60;

      // Payment
      ctx.fillStyle = "#4A1414"; ctx.font = "bold 11px sans-serif"; ctx.textAlign = "left";
      ctx.fillText(`Payment: ${pLabel}`, PAD, y + 16);
      ctx.fillStyle = "#9C7A6A"; ctx.font = "10px sans-serif";
      ctx.fillText(`Status: ${cfg.label}`, PAD, y + 34);
      y += 48;

      // Footer
      ctx.strokeStyle = "#E8D5C4"; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke();
      ctx.setLineDash([]); y += 16;
      ctx.fillStyle = "#9C7A6A"; ctx.font = "11px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`Thank you for visiting! 🙏${shopWebsite ? `  |  ${shopWebsite}` : ""}`, W / 2, y + 16);

      canvas.toBlob(async (blob) => {
        if (!blob) throw new Error("blob fail");
        const file = new File([blob], `bill-${tokenNumber}.png`, { type: "image/png" });
        const shareData = { files: [file], title: `Bill #${tokenNumber}`, text };
        if (navigator.canShare && navigator.canShare(shareData)) {
          try { await navigator.share(shareData); } catch { triggerDownload(blob); }
        } else { triggerDownload(blob); }
        setSharing(false);
      }, "image/png");
    } catch (err) {
      console.error("Share error:", err);
      if (navigator.share) navigator.share({ title: "My Bill", text, url: window.location.href }).catch(() => {});
      else { navigator.clipboard.writeText(text); alert("Bill link copied!"); }
      setSharing(false);
    }
  };

  return (
    <div className="min-h-screen max-w-lg mx-auto relative" style={{ background: "var(--gold-bg)" }}>
      {/* Floating Ringing Alert for Ready status pickup */}
      {isRinging && (
        <div className="fixed top-4 right-4 z-50 animate-bounce">
          <button
            onClick={stopRinging}
            className="flex items-center gap-2 px-4 py-2.5 bg-red-600 text-white rounded-full shadow-2xl font-bold text-xs border border-red-500 hover:bg-red-700 active:scale-95 transition-all"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span>
            </span>
            <span>🔔 Order Ready! Tap to stop sound</span>
          </button>
        </div>
      )}

      {/* Top bar */}
      <div
        className="heritage-texture border-b border-white/10 px-4 py-3 flex items-center justify-between"
        style={{ background: "var(--maroon-deep)" }}
      >
        <Logo variant="light" size={22} shop={shopInfo} />
        <span className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border ${cfg.banner}`}>
          {statusIcon(currentStatus)}
          {cfg.label}
        </span>
      </div>

      {/* ── Status Hero — animates live with Supabase realtime ── */}
      <div
        key={currentStatus}
        className={`px-4 pt-8 pb-6 flex flex-col items-center text-center transition-all duration-500 ${cfg.heroBg}`}
      >
        <div className="mb-4 transition-all duration-300">
          {loading
            ? <div className="w-20 h-20 rounded-full bg-[var(--gold-pale)] grid place-items-center"><Loader2 size={36} className="text-[var(--amber-brand)] animate-spin" /></div>
            : cfg.heroIconEl
          }
        </div>
        <h1 className="font-display text-2xl text-[var(--maroon-deep)] font-bold leading-tight">
          {loading ? "Loading your order…" : cfg.heroTitle}
        </h1>
        <p className="text-sm text-[var(--muted-warm)] mt-1.5 max-w-xs">
          {loading ? "" : cfg.heroDesc}
        </p>
        {/* Live status badge pill */}
        {!loading && (
          <div className={`mt-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold border ${cfg.banner}`}>
            <span className={`w-2 h-2 rounded-full ${cfg.dot}`} />
            {cfg.label}
          </div>
        )}
        {/* Dine-in: the table this order is served to */}
        {!loading && tableLabel && (
          <div className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border-2 border-[var(--amber-brand)] text-[var(--maroon-deep)] shadow-sm">
            <span className="text-xl leading-none" aria-hidden>🪑</span>
            <span className="font-bold text-base">{tableLabel}</span>
            <span className="text-[11px] font-semibold text-[var(--muted-warm)]">· served to your table</span>
          </div>
        )}
      </div>

      <div className="px-4 py-5 flex flex-col items-center gap-5">
        {/* Demo shop: explain the payment step instead of showing payable UPI links/QR */}
        {IS_DEMO_SHOP && isUpiAwaiting && tokenData && (
          <div className="w-full max-w-sm bg-white border-2 border-blue-500/30 rounded-2xl p-5 shadow-lg flex flex-col items-center gap-3 text-center">
            <div className="flex items-center gap-2 px-3 py-1 bg-blue-50 border border-blue-100 rounded-full text-blue-700 font-bold text-xs">
              <Loader2 size={13} className="animate-spin" />
              <span>Awaiting payment confirmation…</span>
            </div>
            <div>
              <p className="text-[10px] font-bold text-[var(--muted-warm)] uppercase tracking-wide">Amount Due</p>
              <p className="font-display text-3xl font-black text-[var(--maroon-deep)]">₹{tokenData.order.total}</p>
            </div>
            <p className="text-xs text-[var(--ink)] leading-relaxed">
              In the real shop the customer pays here with <b>GPay, PhonePe, Paytm</b> or the shop&apos;s UPI QR.
              This is the <b>demo shop</b>, so no payment is taken.
            </p>
            <div className="w-full text-left text-[11px] leading-relaxed text-[#1E3A8A] bg-blue-50 border border-blue-100 rounded-xl p-3">
              <b>Next step:</b> sign in as <b>POS Counter</b> (on another device or tab), find token <b>#{tokenNumber}</b> in the queue
              and tap <b>UPI Received</b>. This screen updates by itself as the kitchen prepares your order.
            </div>
          </div>
        )}

        {/* No UPI id set up for this shop yet: pay at the counter instead. */}
        {!IS_DEMO_SHOP && isUpiAwaiting && tokenData && upiSettings && !upiReady && (
          <div className="w-full max-w-sm bg-white border-2 border-[var(--amber-brand)]/40 rounded-2xl p-5 shadow-lg text-center">
            <p className="text-[10px] font-bold text-[var(--muted-warm)] uppercase tracking-wide">Amount Due</p>
            <p className="font-display text-3xl font-black text-[var(--maroon-deep)]">₹{tokenData.order.total}</p>
            <p className="mt-2 text-sm text-[var(--ink)]">Please pay at the counter. Your token is confirmed as soon as the staff mark it paid.</p>
          </div>
        )}

        {/* Customer UPI Payment Scannable Card */}
        {!IS_DEMO_SHOP && isUpiAwaiting && tokenData && upiReady && (
          <div className="w-full max-w-sm bg-white border-2 border-blue-500/30 rounded-2xl p-5 shadow-lg flex flex-col items-center gap-4 text-center">
            {/* Spinning loader payment confirming status */}
            <div className="flex items-center gap-2 px-3 py-1 bg-blue-50 border border-blue-100 rounded-full text-blue-700 font-bold text-xs">
              <Loader2 size={13} className="animate-spin" />
              <span>Confirming Payment…</span>
            </div>

            <div>
              <p className="text-[10px] font-bold text-[var(--muted-warm)] uppercase tracking-wide">Amount Due</p>
              <p className="font-display text-3xl font-black text-[var(--maroon-deep)]">₹{tokenData.order.total}</p>
            </div>

            {/* In-app browser warning — deep links & the QR frequently fail inside
                chat-app webviews (WhatsApp/Instagram/Facebook), which is the most
                common cause of "payment app won't open" reports. */}
            {inAppBrowser && (
              <div className="text-[11px] text-[#A16207] bg-yellow-50 border border-yellow-200 rounded-xl p-3 w-full text-left">
                ⚠️ <b>Opened inside another app?</b> Payment apps often can&apos;t launch from here. Tap the ⋮ menu above and choose &quot;Open in Chrome/Safari&quot;, or use Copy UPI ID below.
              </div>
            )}

            {/* Click to pay / Try Again (deep link) */}
            <div className="w-full flex flex-col gap-2">
              {/* Google Pay */}
              <a
                href={gpayUrl}
                className="w-full h-11 rounded-xl font-bold text-sm border border-blue-200 hover:border-blue-400 bg-white text-gray-800 flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all"
              >
                <span className="font-sans font-black tracking-tight text-blue-600"><span className="text-red-500">G</span>Pay</span>
                <span>Pay via Google Pay</span>
              </a>

              {/* PhonePe */}
              <a
                href={phonepeUrl}
                className="w-full h-11 rounded-xl font-bold text-sm bg-[#5f259f] hover:bg-[#4f1e84] text-white flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all"
              >
                <span>Pay via PhonePe</span>
              </a>

              {/* Paytm */}
              <a
                href={paytmUrl}
                className="w-full h-11 rounded-xl font-bold text-sm bg-[#002e6e] hover:bg-[#002252] text-white flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all"
              >
                <span className="text-[#00b9f1]">Pay via Paytm</span>
              </a>

              {/* Other UPI */}
              <a
                href={genericUpiUrl}
                className="w-full h-9 rounded-xl font-bold text-xs border border-dashed border-gray-300 hover:bg-gray-50/50 text-gray-500 flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
              >
                <span>Other UPI Apps</span>
              </a>
            </div>

            {/* Failed payment warning message */}
            <div className="text-[11px] text-[#A16207] bg-yellow-50/70 border border-yellow-200 rounded-xl p-3 w-full text-left">
              💡 <b>Failed payment?</b> Try using the specific GPay/PhonePe buttons above, or scan the QR code below.
            </div>

            {/* Scannable Shop QR fallback — only useful from a SECOND device;
                this phone can't scan its own screen. Higher error-correction
                (Q) survives screenshots and gallery re-scans better than the
                library default. */}
            <div className="bg-white border border-blue-100 rounded-xl p-3 shadow-inner">
              <QRCode
                value={genericUpiUrl}
                size={120}
                level="Q"
              />
            </div>
            <p className="text-[10px] text-[var(--muted-warm)] -mt-2">
              Scan with a <b>different</b> phone&apos;s camera — this screen can&apos;t scan itself.
            </p>

            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[var(--ink)]">{merchantName}</p>
              <p className="text-[9px] font-mono text-[var(--muted-warm)]">{merchantUpi}</p>
            </div>

            {/* Manual fallback — always works, regardless of app/OS quirks */}
            <div className="w-full grid grid-cols-2 gap-2">
              <button
                onClick={() => copyToClipboard(merchantUpi, "upi")}
                className="h-9 rounded-lg border border-blue-200 text-xs font-bold text-blue-700 hover:bg-blue-50/50 transition-colors"
              >
                {copiedLabel === "upi" ? "✓ Copied!" : "📋 Copy UPI ID"}
              </button>
              <button
                onClick={() => copyToClipboard(amt, "amt")}
                className="h-9 rounded-lg border border-blue-200 text-xs font-bold text-blue-700 hover:bg-blue-50/50 transition-colors"
              >
                {copiedLabel === "amt" ? "✓ Copied!" : "📋 Copy Amount"}
              </button>
            </div>

            {/* Retry button */}
            <a
              href={genericUpiUrl}
              className="w-full h-9 rounded-lg border border-blue-200 text-xs font-bold text-blue-700 flex items-center justify-center gap-1.5 hover:bg-blue-50/50 transition-colors"
            >
              🔄 Try Payment Again
            </a>

            <div className="text-[9px] text-[var(--muted-warm)]/75 leading-normal mt-1 pt-2 border-t border-dashed border-gray-100 w-full">
              Staff will confirm your token immediately upon hearing the payment voice alert. If payment failed, you can still pay cash at the counter.
            </div>
          </div>
        )}

        {/* Bill card */}
        {loading ? (
          <div className="flex flex-col items-center py-10 gap-3">
            <Loader2 size={28} className="text-[var(--amber-brand)] animate-spin" />
            <p className="text-sm text-[var(--muted-warm)]">Loading bill…</p>
          </div>
        ) : (
          <BillCard
            tokenNumber={tokenNumber}
            tokenData={tokenData}
            currentStatus={currentStatus}
            isCounter={isCounter}
            isServed={isServed}
            shopName={shopName}
            footerLine={footerLine}
          />
        )}

        {/* Action buttons */}
        <div className="flex flex-col gap-3 w-full max-w-sm">
          <Link
            href={`/order${shopQuery(shop, { table })}`}
            className="flex items-center justify-center gap-2 h-12 rounded-xl font-bold text-sm text-white shadow-md hover:scale-[1.02] active:scale-95 transition-all"
            style={{ background: "linear-gradient(135deg, var(--success-brand) 0%, #145c30 100%)", boxShadow: "0 4px 14px rgba(26,107,58,0.25)" }}
          >
            ← Order More
          </Link>
          <button
            onClick={handleShare}
            disabled={sharing}
            className="flex items-center justify-center gap-2 h-12 rounded-xl border-2 border-[var(--maroon-deep)] text-[var(--maroon-deep)] font-semibold hover:bg-[var(--hover-warm)] transition-all text-sm active:scale-95 disabled:opacity-50"
          >
            {sharing ? <><Loader2 size={15} className="animate-spin" /> Preparing…</> : <><Share2 size={15} /> Share Bill</>}
          </button>
        </div>

        {orderId && (
          <p className="text-[10px] text-[var(--muted-warm)]/50 font-mono">Ref: {orderId}</p>
        )}
      </div>
    </div>
  );

}

export default function TokenScreen() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-[var(--gold-bg)] grid place-items-center">
        <div className="text-center">
          <TeaCupIcon className="w-12 h-12 text-[var(--amber-brand)] mx-auto animate-pulse" />
          <p className="text-[var(--muted-warm)] mt-2 text-sm">Loading bill…</p>
        </div>
      </div>
    }>
      <TokenContent />
    </Suspense>
  );
}
