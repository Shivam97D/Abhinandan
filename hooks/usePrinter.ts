'use client';

import { useEffect, useRef, useState } from "react";
import {
  connectUsb, connectBluetooth, getGrantedUsb, buildReceipt,
  usbSupported, bluetoothSupported, type ConnectedPrinter, type ReceiptData,
} from "@/lib/escpos";

// Shared thermal-printer connection logic — used by the POS counter (when the
// printer is wired to the same device) and by /print-connect (a dedicated
// bridge device holding the printer for setups where the POS itself can't do
// WebUSB, e.g. an iPhone).
export function usePrinter() {
  const [printer, setPrinter] = useState<ConnectedPrinter | null>(null);
  // Always-current printer for callbacks registered once (e.g. realtime
  // handlers) whose closures would otherwise see a stale null.
  const printerRef = useRef<ConnectedPrinter | null>(null);
  printerRef.current = printer;

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [canUsb, setCanUsb] = useState(false);
  const [canBt, setCanBt] = useState(false);

  useEffect(() => {
    setCanUsb(usbSupported());
    setCanBt(bluetoothSupported());
    // Reconnect a previously-granted USB printer silently (no prompt).
    getGrantedUsb().then((p) => { if (p) setPrinter(p); }).catch(() => {});
  }, []);

  const testTicket = (): Uint8Array => buildReceipt({
    shopName: "Nyahari", sub: "Snacks Centre", tokenNumber: 0,
    billNo: "PRINTER-TEST", dateTime: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
    items: [{ name: "Printer connected OK", qty: 1, price: 0 }], total: 0, payLabel: "TEST",
    footer: "Ready to print bills",
  });

  const connect = async (kind: "usb" | "bluetooth") => {
    setBusy(true); setMsg(null);
    try {
      const p = kind === "usb" ? await connectUsb() : await connectBluetooth();
      await p.print(testTicket()); // verify it actually prints
      setPrinter(p);
      setMsg({ ok: true, text: `Connected to ${p.name} — a test slip was printed. Bills now print directly.` });
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      if (/cancel|no device selected|chooser|user gesture/i.test(text)) setMsg(null);
      else if (kind === "bluetooth") {
        setMsg({ ok: false, text: `${text}. Browsers only support Bluetooth LE printers, not Bluetooth Classic. If this printer is Classic Bluetooth, use the USB connection instead.` });
      } else setMsg({ ok: false, text });
    } finally {
      setBusy(false);
    }
  };

  const testPrint = async () => {
    if (!printerRef.current) return;
    setBusy(true); setMsg(null);
    try { await printerRef.current.print(testTicket()); setMsg({ ok: true, text: "Test slip printed." }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
    finally { setBusy(false); }
  };

  const disconnect = () => { setPrinter(null); setMsg(null); };

  // Print a bill on the locally-connected printer. Returns false (no throw)
  // when nothing is connected, so callers can fall back (remote bridge / browser dialog).
  const print = async (data: ReceiptData): Promise<boolean> => {
    const p = printerRef.current;
    if (!p) return false;
    await p.print(buildReceipt(data));
    return true;
  };

  return { printer, printerRef, busy, msg, setMsg, canUsb, canBt, connect, testPrint, disconnect, print };
}
