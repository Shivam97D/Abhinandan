// ── Direct thermal printing (ESC/POS) over USB (WebUSB) or Bluetooth (Web Bluetooth) ─
// Targets 58mm printers such as the HOP-H58. The browser talks straight to the
// printer, so bills print silently — no OS print dialog. USB access is granted
// once and remembered; Bluetooth is connected on demand.
// Support: Chromium desktop (Chrome/Edge) + Android Chrome. Not iOS Safari/Firefox.

export type PrinterKind = "usb" | "bluetooth";
export type ConnectedPrinter = {
  kind: PrinterKind;
  name: string;
  print: (data: Uint8Array) => Promise<void>;
};

// ── WebUSB ────────────────────────────────────────────────────────────────
interface UsbEndpoint { endpointNumber: number; direction: "in" | "out"; type: string }
interface UsbAltInterface { endpoints: UsbEndpoint[] }
interface UsbInterface { interfaceNumber: number; alternate: UsbAltInterface }
interface UsbConfiguration { interfaces: UsbInterface[] }
interface UsbDevice {
  opened: boolean;
  configuration: UsbConfiguration | null;
  productName?: string;
  open(): Promise<void>;
  selectConfiguration(n: number): Promise<void>;
  claimInterface(n: number): Promise<void>;
  transferOut(endpoint: number, data: Uint8Array): Promise<{ status: string }>;
}
interface UsbApi {
  getDevices(): Promise<UsbDevice[]>;
  requestDevice(opts: { filters: unknown[] }): Promise<UsbDevice>;
}
function usb(): UsbApi | null {
  if (typeof navigator === "undefined") return null;
  return (navigator as unknown as { usb?: UsbApi }).usb ?? null;
}
export function usbSupported(): boolean {
  return usb() !== null;
}

async function usbOutEndpoint(device: UsbDevice): Promise<number> {
  if (!device.opened) await device.open();
  if (device.configuration === null) await device.selectConfiguration(1);
  const cfg = device.configuration!;
  const iface =
    cfg.interfaces.find((i) => i.alternate.endpoints.some((e) => e.direction === "out" && e.type === "bulk")) ??
    cfg.interfaces[0];
  try { await device.claimInterface(iface.interfaceNumber); } catch { /* may already be claimed */ }
  const ep = iface.alternate.endpoints.find((e) => e.direction === "out");
  if (!ep) throw new Error("No output endpoint on printer");
  return ep.endpointNumber;
}

function usbPrinterFrom(device: UsbDevice): ConnectedPrinter {
  return {
    kind: "usb",
    name: device.productName || "USB printer",
    print: async (data: Uint8Array) => {
      const endpoint = await usbOutEndpoint(device);
      const CHUNK = 4096;
      for (let i = 0; i < data.length; i += CHUNK) {
        await device.transferOut(endpoint, data.subarray(i, i + CHUNK));
      }
    },
  };
}

export async function connectUsb(): Promise<ConnectedPrinter> {
  const u = usb();
  if (!u) throw new Error("WebUSB not supported in this browser");
  return usbPrinterFrom(await u.requestDevice({ filters: [] }));
}

/** A previously-granted USB printer, reconnected silently (no prompt). */
export async function getGrantedUsb(): Promise<ConnectedPrinter | null> {
  const u = usb();
  if (!u) return null;
  try {
    const devices = await u.getDevices();
    return devices[0] ? usbPrinterFrom(devices[0]) : null;
  } catch {
    return null;
  }
}

// ── Web Bluetooth ───────────────────────────────────────────────────────────
interface BtCharacteristic {
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValue(data: Uint8Array): Promise<void>;
  writeValueWithoutResponse?(data: Uint8Array): Promise<void>;
}
interface BtService { getCharacteristics(): Promise<BtCharacteristic[]> }
interface BtServer { connect(): Promise<BtServer>; getPrimaryServices(): Promise<BtService[]> }
interface BtDevice { name?: string; gatt?: BtServer }
interface BtApi {
  requestDevice(opts: { acceptAllDevices?: boolean; filters?: unknown[]; optionalServices?: unknown[] }): Promise<BtDevice>;
}
function bt(): BtApi | null {
  if (typeof navigator === "undefined") return null;
  return (navigator as unknown as { bluetooth?: BtApi }).bluetooth ?? null;
}
export function bluetoothSupported(): boolean {
  return bt() !== null;
}

// Service UUIDs commonly exposed by ESC/POS Bluetooth printers.
const BT_SERVICES = [
  0x18f0, 0xff00, 0xffe0, 0xfee7,
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
];

export async function connectBluetooth(): Promise<ConnectedPrinter> {
  const b = bt();
  if (!b) throw new Error("Web Bluetooth not supported in this browser");
  const device = await b.requestDevice({ acceptAllDevices: true, optionalServices: BT_SERVICES });
  if (!device.gatt) throw new Error("Selected device has no Bluetooth GATT");
  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();
  let target: BtCharacteristic | null = null;
  for (const s of services) {
    const chars = await s.getCharacteristics().catch(() => [] as BtCharacteristic[]);
    for (const c of chars) {
      if (c.properties.write || c.properties.writeWithoutResponse) { target = c; break; }
    }
    if (target) break;
  }
  if (!target) throw new Error("No writable characteristic found on this Bluetooth printer");
  const ch = target;
  return {
    kind: "bluetooth",
    name: device.name || "Bluetooth printer",
    print: async (data: Uint8Array) => {
      const CHUNK = 180; // small BLE MTU
      for (let i = 0; i < data.length; i += CHUNK) {
        const slice = data.subarray(i, i + CHUNK);
        if (ch.properties.writeWithoutResponse && ch.writeValueWithoutResponse) await ch.writeValueWithoutResponse(slice);
        else await ch.writeValue(slice);
        await new Promise((r) => setTimeout(r, 20));
      }
    },
  };
}

// ── ESC/POS receipt builder (58mm = 32 chars/line, Font A) ───────────────────
const WIDTH = 32;
const ESC = 0x1b, GS = 0x1d;

export type ReceiptData = {
  shopName: string;
  sub?: string;
  tokenNumber: string | number;
  billNo: string;
  dateTime: string;
  /** Dine-in table label (printed bold under the token number). */
  table?: string | null;
  note?: string;
  items: { name: string; qty: number; price: number }[];
  total: number;
  payLabel: string;
  footer?: string;
};

function twoCols(left: string, right: string): string {
  const l = left.slice(0, WIDTH);
  if (l.length + right.length + 1 > WIDTH) {
    return l + "\n" + " ".repeat(Math.max(0, WIDTH - right.length)) + right + "\n";
  }
  return l + " ".repeat(WIDTH - l.length - right.length) + right + "\n";
}

const DIVIDER = "-".repeat(WIDTH) + "\n";

/** Word-wrap to `width` columns so the printer never splits a word mid-line. */
function wrap(text: string, width: number): string {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    if (!word) continue;
    let w = word;
    while (w.length > width) {           // a single over-long word: hard-break it
      if (line) { lines.push(line); line = ""; }
      lines.push(w.slice(0, width));
      w = w.slice(width);
    }
    if (!w) continue;
    if (!line) line = w;
    else if (line.length + 1 + w.length <= width) line += " " + w;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  return lines.map((l) => l + "\n").join("");
}

export function buildReceipt(b: ReceiptData): Uint8Array {
  const enc = new TextEncoder();
  const out: number[] = [];
  const raw = (...bytes: number[]) => out.push(...bytes);
  const txt = (s: string) => { const by = enc.encode(s); for (let i = 0; i < by.length; i++) out.push(by[i]); };

  raw(ESC, 0x40);                    // init
  raw(ESC, 0x61, 1);                 // center
  raw(ESC, 0x45, 1); raw(GS, 0x21, 0x11); // bold + double size
  txt(wrap(b.shopName, WIDTH / 2));       // double width = 16 columns
  raw(GS, 0x21, 0x00); raw(ESC, 0x45, 0);  // normal
  if (b.sub) txt(wrap(b.sub, WIDTH));
  txt(DIVIDER);

  txt("TOKEN\n");
  raw(ESC, 0x45, 1); raw(GS, 0x21, 0x11);
  txt(`#${String(b.tokenNumber).padStart(3, "0")}\n`);
  raw(GS, 0x21, 0x00); raw(ESC, 0x45, 0);
  if (b.table) {
    raw(ESC, 0x45, 1);
    // Labels usually read "Table 3"; others ("Family Room") get a prefix.
    const t = /^table\b/i.test(b.table) ? b.table : `Table: ${b.table}`;
    txt(t.toUpperCase().slice(0, WIDTH) + "\n");
    raw(ESC, 0x45, 0);
  }

  raw(ESC, 0x61, 0);                 // left
  txt(`Bill: ${b.billNo}\n`);
  txt(`${b.dateTime}\n`);
  if (b.note) txt(`Note: ${b.note}\n`);
  txt(DIVIDER);

  for (const it of b.items) {
    txt(it.name.slice(0, WIDTH) + "\n");
    txt(twoCols(`  ${it.qty} x Rs.${it.price}`, `Rs.${it.qty * it.price}`));
  }
  txt(DIVIDER);

  raw(ESC, 0x45, 1);                 // bold
  txt(twoCols("TOTAL", `Rs.${b.total}`));
  raw(ESC, 0x45, 0);

  raw(ESC, 0x61, 1);                 // center
  txt(`[ ${b.payLabel} ]\n`);
  txt(DIVIDER);
  txt((b.footer ?? "Thank you! Visit again") + "\n");

  raw(ESC, 0x64, 4);                 // feed 4 lines
  raw(GS, 0x56, 0x00);               // full cut (ignored if no cutter)

  return Uint8Array.from(out);
}
