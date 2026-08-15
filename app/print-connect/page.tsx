'use client';

import { useEffect, useRef, useState } from "react";
import { Printer, Wifi, WifiOff, Loader2, CheckCircle2, Lock } from "lucide-react";
import { Logo } from "@/components/Logo";
import { createClient } from "@/utils/supabase/client";
import { usePrinter } from "@/hooks/usePrinter";
import { PRINT_BRIDGE_CHANNEL, type PrintJob } from "@/lib/printBridge";

// A dedicated "printer bridge" page — meant to be left open on a spare device
// (typically an Android phone, wired or paired to the thermal printer) when
// the POS itself is run from a device that can't do WebUSB/Bluetooth (iPhone
// Safari has neither). The POS hands off every bill it can't print locally to
// this page over realtime; this page just prints whatever it receives.
const UNLOCK_KEY = "print-connect-unlocked";
const STATION_PIN = process.env.NEXT_PUBLIC_PRINT_BRIDGE_PIN || "2580";

type LogEntry = { id: string; tokenNumber: number | string; total: number; ok: boolean; at: Date };

export default function PrintConnectPage() {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(UNLOCK_KEY) === "true") setUnlocked(true);
  }, []);

  const tryUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === STATION_PIN) {
      localStorage.setItem(UNLOCK_KEY, "true");
      setUnlocked(true);
      setPinError(false);
    } else {
      setPinError(true);
      setPinInput("");
    }
  };

  const { printer, busy, msg, canUsb, canBt, connect, testPrint, disconnect, print } = usePrinter();
  const [log, setLog] = useState<LogEntry[]>([]);
  const printerNameRef = useRef<string | null>(null);
  printerNameRef.current = printer?.name || null;

  // Once a printer is connected, announce presence on the shared channel (so
  // the POS's status dot lights up) and print every job that arrives.
  useEffect(() => {
    if (!unlocked || !printer) return;
    const supabase = createClient();
    const channel = supabase.channel(PRINT_BRIDGE_CHANNEL, {
      config: { presence: { key: `printer-${Math.random().toString(36).slice(2)}` } },
    });
    channel
      .on("broadcast", { event: "job" }, ({ payload }) => {
        const job = payload as PrintJob;
        print(job)
          .then((ok) => setLog((prev) => [{ id: job.jobId, tokenNumber: job.tokenNumber, total: job.total, ok, at: new Date() }, ...prev.slice(0, 19)]))
          .catch(() => setLog((prev) => [{ id: job.jobId, tokenNumber: job.tokenNumber, total: job.total, ok: false, at: new Date() }, ...prev.slice(0, 19)]));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          void channel.track({ role: "printer", name: printerNameRef.current || "Printer", at: Date.now() });
        }
      });
    return () => { supabase.removeChannel(channel); };
  }, [unlocked, printer, print]);

  if (!unlocked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--gold-bg)] p-6">
        <form onSubmit={tryUnlock} className="w-full max-w-xs bg-white rounded-2xl shadow-xl p-6 flex flex-col items-center gap-4">
          <Lock size={28} className="text-[var(--maroon-deep)]" />
          <h1 className="font-bold text-lg text-[var(--maroon-deep)]">Print Station</h1>
          <p className="text-xs text-[var(--muted-warm)] text-center">Enter the station PIN to connect this device to the printer.</p>
          <input
            type="password" inputMode="numeric" autoFocus value={pinInput}
            onChange={(e) => { setPinInput(e.target.value); setPinError(false); }}
            className="w-full h-12 px-4 text-center tracking-[0.3em] text-lg font-bold border border-[var(--border-warm)] rounded-lg outline-none focus:border-[var(--amber-brand)]"
            placeholder="••••"
          />
          {pinError && <p className="text-xs text-red-600">Incorrect PIN</p>}
          <button type="submit" className="w-full h-11 rounded-xl btn-amber font-bold text-sm">Unlock</button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--gold-bg)] flex flex-col">
      <header className="heritage-texture px-4 py-3 flex items-center justify-between" style={{ background: "var(--maroon-deep)" }}>
        <Logo variant="light" size={22} />
        <span className="text-xs font-bold text-[var(--gold-pale)] opacity-70">Print Station</span>
      </header>

      <div className="flex-1 p-5 flex flex-col items-center gap-4 max-w-md mx-auto w-full">
        <div className="w-full flex items-center gap-3 p-4 rounded-xl"
          style={{ background: printer ? "#ECFDF5" : "#FEF2F2", border: `1px solid ${printer ? "#A7F3D0" : "#FECACA"}` }}>
          {printer ? <Wifi size={20} className="text-green-600 shrink-0" /> : <WifiOff size={20} className="text-red-500 shrink-0" />}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold" style={{ color: printer ? "#047857" : "#B91C1C" }}>
              {printer ? "Connected — listening for bills" : "Not connected"}
            </p>
            <p className="text-[11px] text-[var(--muted-warm)] truncate">
              {printer ? `${printer.kind === "usb" ? "USB" : "Bluetooth"} · ${printer.name}` : "Connect the printer below"}
            </p>
          </div>
        </div>

        {msg && (
          <p className="w-full text-xs px-3 py-2 rounded-lg break-words" style={{ background: msg.ok ? "#ECFDF5" : "#FEF2F2", color: msg.ok ? "#047857" : "#B91C1C" }}>
            {msg.ok ? "✓ " : "⚠ "}{msg.text}
          </p>
        )}

        <div className="w-full space-y-2">
          {printer ? (
            <>
              <button onClick={testPrint} disabled={busy}
                className="w-full h-12 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
                style={{ background: "var(--maroon-deep)" }}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />} Print test slip
              </button>
              <button onClick={disconnect} disabled={busy}
                className="w-full h-11 rounded-xl text-sm font-semibold border border-[var(--border-warm)] text-[var(--muted-warm)]">
                Disconnect
              </button>
            </>
          ) : (
            <>
              {canUsb && (
                <button onClick={() => connect("usb")} disabled={busy}
                  className="w-full h-12 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
                  style={{ background: "linear-gradient(135deg, var(--amber-brand) 0%, #C4821A 100%)", color: "var(--maroon-deep)" }}>
                  {busy ? <Loader2 size={16} className="animate-spin" /> : "🔌"} Connect USB printer
                </button>
              )}
              {canBt && (
                <button onClick={() => connect("bluetooth")} disabled={busy}
                  className="w-full h-12 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 disabled:opacity-50"
                  style={{ background: "#2563eb" }}>
                  {busy ? <Loader2 size={16} className="animate-spin" /> : "📶"} Connect Bluetooth printer
                </button>
              )}
              {!canUsb && !canBt && (
                <p className="text-sm text-center text-[var(--muted-warm)] py-4">
                  This browser doesn&apos;t support direct printer connections. Use Chrome on Android.
                </p>
              )}
            </>
          )}
        </div>

        {printer && (
          <p className="text-[11px] text-[var(--muted-warm)] text-center leading-relaxed">
            Leave this tab open on this device. It will keep printing every confirmed bill automatically — no need to touch this screen.
          </p>
        )}

        {log.length > 0 && (
          <div className="w-full mt-2">
            <p className="text-[10px] font-bold text-[var(--muted-warm)] uppercase tracking-wide mb-2">Recent prints</p>
            <div className="space-y-1.5">
              {log.map((l) => (
                <div key={l.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-white border border-[#EDE8E0] text-xs">
                  <span className="font-semibold text-[var(--ink)]">#{String(l.tokenNumber).padStart(3, "0")}</span>
                  <span className="text-[var(--muted-warm)]">₹{l.total}</span>
                  {l.ok
                    ? <CheckCircle2 size={14} className="text-green-500" />
                    : <span className="text-red-500 font-bold text-[10px]">FAILED</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
