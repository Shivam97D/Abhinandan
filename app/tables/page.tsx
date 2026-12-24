'use client';

// ─── Tables (owner) ──────────────────────────────────────────────────────────
// Every dine-in table has its own QR code. A customer who scans it lands on the
// menu with ?table=<id>, so their order is tagged with that table and the POS,
// kitchen and orders screens show where to serve it. Counter / takeaway orders
// (the shop's main QR) keep working with no table at all.

import { useCallback, useEffect, useMemo, useState } from "react";
import QRCode from "react-qr-code";
import {
  Plus, Loader2, AlertCircle, Printer, Copy, Check, ExternalLink, Pencil, Trash2, X,
  ArrowUp, ArrowDown, LayoutGrid, QrCode, RefreshCw,
} from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { BottomNav } from "@/components/BottomNav";
import { useSessionGuard } from "@/hooks/useSessionGuard";
import { useStaffShop, customerMenuUrl, type ShopInfo } from "@/lib/shopClient";

// ─── Types & helpers ─────────────────────────────────────────────────────────
type DiningTable = {
  id: string;
  label: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
};

const MAX_LABEL = 40;

const INPUT =
  "w-full h-10 px-3 bg-white border border-[var(--border-warm)] rounded-lg text-sm text-[var(--ink)] focus:border-[var(--brown)] focus:ring-2 focus:ring-[var(--amber-brand)]/10 outline-none transition placeholder:text-[var(--muted-warm)]/50 disabled:opacity-50";

const SMALL_BTN =
  "h-8 px-2.5 rounded-lg border border-[var(--border-warm)] text-xs font-semibold text-[var(--brown)] hover:bg-[var(--hover-warm)] transition-colors inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed";

function sortTables(list: DiningTable[]): DiningTable[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label));
}

/** "Table N" with the lowest N not already used. */
function suggestLabel(list: DiningTable[]): string {
  const used = new Set(list.map((t) => t.label.trim().toLowerCase()));
  let n = 1;
  while (used.has(`table ${n}`)) n++;
  return `Table ${n}`;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string })?.error || "Something went wrong. Please try again.");
  return data as T;
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong. Please try again.";
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

const HAS_DEVANAGARI = /[\u0900-\u097F]/;

// Print: hide the whole app and show only the QR cards (2 per row on A4).
const PRINT_CSS = `
.tables-print { display: none; }
@media print {
  @page { size: A4 portrait; margin: 12mm; }
  html, body { background: #fff !important; height: auto !important; }
  .tables-screen { display: none !important; }
  .tables-print { display: block !important; }
  .tables-print * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .tp-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8mm; }
  .tp-card {
    break-inside: avoid; page-break-inside: avoid;
    border: 1.5px dashed #B8A58A; border-radius: 5mm;
    padding: 7mm 6mm 6mm; text-align: center; color: #1C0F0F;
    display: flex; flex-direction: column; align-items: center;
  }
  .tp-shop { font-weight: 700; font-size: 15pt; line-height: 1.2; color: var(--maroon-deep); }
  .tp-shop.deva { font-family: var(--font-deva), 'Noto Serif Devanagari', serif; font-size: 17pt; }
  .tp-shop-sub { font-size: 8.5pt; color: #6B5A4A; margin-top: 1mm; }
  .tp-label { font-weight: 800; font-size: 26pt; line-height: 1.1; margin: 4mm 0 4mm; color: #1C0F0F; word-break: break-word; }
  .tp-qr { background: #fff; padding: 3mm; border-radius: 2mm; }
  .tp-hint { font-size: 11pt; font-weight: 600; margin-top: 4mm; color: #1C0F0F; }
}
`;

// ─── Small UI pieces ─────────────────────────────────────────────────────────
function Switch({ on, onClick, disabled, label }: { on: boolean; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`w-11 h-6 rounded-full relative transition-colors duration-200 shrink-0 disabled:opacity-50 ${on ? "bg-[var(--success-brand)]" : "bg-[var(--border-warm)]"}`}
    >
      <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all duration-200 ${on ? "right-0.5" : "left-0.5"}`} />
    </button>
  );
}

function TableCard({
  table, url, index, count, moving,
  onToggle, onRename, onDelete, onMove,
}: {
  table: DiningTable;
  url: string;
  index: number;
  count: number;
  moving: boolean;
  onToggle: (t: DiningTable) => void;
  onRename: (id: string, label: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onMove: (index: number, dir: -1 | 1) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(table.label);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const startEdit = () => { setDraft(table.label); setError(""); setEditing(true); setConfirmDelete(false); };
  const cancelEdit = () => { setEditing(false); setError(""); };

  const saveEdit = async () => {
    const label = draft.trim();
    if (!label) { setError("Table name is required"); return; }
    if (label === table.label) { setEditing(false); return; }
    setSaving(true); setError("");
    try {
      await onRename(table.id, label);
      setEditing(false);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  const doDelete = async () => {
    setDeleting(true); setError("");
    try {
      await onDelete(table.id);
    } catch (e) {
      setError(errMsg(e));
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const copy = async () => {
    if (!url) return;
    if (await copyText(url)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      setError("Couldn't copy — long-press the Open link to copy it instead.");
    }
  };

  return (
    <div className={`card-warm p-4 flex flex-col ${table.active ? "" : "bg-[var(--hover-warm)]/40"}`}>
      {/* Name + order */}
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          {editing ? (
            <div className="flex items-center gap-1.5">
              <input
                autoFocus
                className={`${INPUT} h-9`}
                value={draft}
                maxLength={MAX_LABEL}
                disabled={saving}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveEdit();
                  if (e.key === "Escape") cancelEdit();
                }}
                aria-label="Table name"
              />
              <button onClick={saveEdit} disabled={saving} title="Save name"
                className="h-9 w-9 shrink-0 rounded-lg bg-[var(--success-brand)] text-white grid place-items-center disabled:opacity-50">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />}
              </button>
              <button onClick={cancelEdit} disabled={saving} title="Cancel"
                className="h-9 w-9 shrink-0 rounded-lg border border-[var(--border-warm)] text-[var(--muted-warm)] grid place-items-center hover:bg-[var(--hover-warm)]">
                <X size={15} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 min-w-0">
              <h3 className="font-bold text-lg text-[var(--maroon-deep)] truncate">{table.label}</h3>
              <button onClick={startEdit} title="Rename" aria-label={`Rename ${table.label}`}
                className="h-7 w-7 shrink-0 rounded-md text-[var(--muted-warm)] hover:text-[var(--brown)] hover:bg-[var(--hover-warm)] grid place-items-center transition-colors">
                <Pencil size={13} />
              </button>
            </div>
          )}
          <span className={`inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full font-semibold ${
            table.active ? "bg-green-50 text-[var(--success-brand)]" : "bg-gray-100 text-gray-500"
          }`}>
            {table.active ? "Taking orders" : "Paused"}
          </span>
        </div>
        <div className="flex flex-col gap-1 shrink-0">
          <button onClick={() => onMove(index, -1)} disabled={moving || index === 0} title="Move up"
            className="h-7 w-7 rounded-md border border-[var(--border-warm)] text-[var(--brown)] grid place-items-center hover:bg-[var(--hover-warm)] disabled:opacity-30 disabled:cursor-not-allowed">
            <ArrowUp size={13} />
          </button>
          <button onClick={() => onMove(index, 1)} disabled={moving || index === count - 1} title="Move down"
            className="h-7 w-7 rounded-md border border-[var(--border-warm)] text-[var(--brown)] grid place-items-center hover:bg-[var(--hover-warm)] disabled:opacity-30 disabled:cursor-not-allowed">
            <ArrowDown size={13} />
          </button>
        </div>
      </div>

      {/* QR + actions */}
      <div className="mt-3 flex gap-4 items-center">
        <div className={`bg-white p-2 rounded-lg border border-[var(--border-warm)] shrink-0 transition-opacity ${table.active ? "" : "opacity-40"}`}>
          {url ? (
            <QRCode value={url} size={112} fgColor="#1C0F0F" />
          ) : (
            <div className="w-[112px] h-[112px] grid place-items-center">
              <Loader2 size={18} className="text-[var(--amber-brand)] animate-spin" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink)]">Accept orders</span>
            <Switch on={table.active} onClick={() => onToggle(table)} label={`${table.label}: taking orders`} />
          </div>
          <button onClick={copy} disabled={!url} className={`${SMALL_BTN} w-full justify-center`}>
            {copied ? <><Check size={13} className="text-[var(--success-brand)]" /> Copied</> : <><Copy size={13} /> Copy link</>}
          </button>
          <a
            href={url || undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!url}
            className={`${SMALL_BTN} w-full justify-center ${url ? "" : "pointer-events-none opacity-40"}`}
          >
            <ExternalLink size={13} /> Open
          </a>
        </div>
      </div>

      {error && (
        <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">{error}</p>
      )}

      {/* Footer: delete with an in-place confirm */}
      <div className="mt-3 pt-3 border-t border-dashed border-[var(--border-warm)] flex items-center justify-end gap-2">
        {confirmDelete ? (
          <>
            <span className="text-xs text-[var(--muted-warm)] mr-auto">Delete this table?</span>
            <button onClick={() => setConfirmDelete(false)} disabled={deleting} className={SMALL_BTN}>Cancel</button>
            <button onClick={doDelete} disabled={deleting}
              className="h-8 px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60">
              {deleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />} Yes, delete
            </button>
          </>
        ) : (
          <button onClick={() => { setConfirmDelete(true); setEditing(false); }}
            className="h-8 px-2.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 inline-flex items-center gap-1.5 transition-colors">
            <Trash2 size={13} /> Delete
          </button>
        )}
      </div>
    </div>
  );
}

function PrintCards({ tables, shop, urlFor }: { tables: DiningTable[]; shop: ShopInfo | null; urlFor: (id: string) => string }) {
  const shopName = shop ? (shop.localName || shop.name) : "";
  const deva = HAS_DEVANAGARI.test(shopName);
  return (
    <div className="tables-print" aria-hidden>
      <div className="tp-grid">
        {tables.map((t) => (
          <div key={t.id} className="tp-card">
            <div className={`tp-shop ${deva ? "deva" : ""}`}>{shopName}</div>
            {shop?.localName && shop.name && shop.localName !== shop.name && (
              <div className="tp-shop-sub">{shop.name}</div>
            )}
            <div className="tp-label">{t.label}</div>
            <div className="tp-qr">
              {urlFor(t.id) && <QRCode value={urlFor(t.id)} size={180} fgColor="#1C0F0F" />}
            </div>
            <div className="tp-hint">Scan to see the menu and order</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────
export default function TablesPage() {
  useSessionGuard();
  const shop = useStaffShop();
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [moving, setMoving] = useState(false);

  useEffect(() => { setOrigin(window.location.origin); }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const d = await api<{ tables: DiningTable[] }>("/api/tables");
      setTables(sortTables(d.tables || []));
    } catch (e) {
      setLoadError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const ordered = useMemo(() => sortTables(tables), [tables]);
  const activeTables = useMemo(() => ordered.filter((t) => t.active), [ordered]);
  const suggestion = useMemo(() => suggestLabel(tables), [tables]);

  const urlFor = useCallback(
    (id: string) => (shop && origin ? customerMenuUrl(origin, shop.slug, id) : ""),
    [shop, origin],
  );

  const replace = (t: DiningTable) => setTables((prev) => prev.map((x) => (x.id === t.id ? t : x)));

  const add = async () => {
    const label = (newLabel.trim() || suggestion).replace(/\s+/g, " ");
    if (label.length > MAX_LABEL) { setAddError(`Table name must be ${MAX_LABEL} characters or fewer`); return; }
    setAdding(true); setAddError("");
    try {
      const d = await api<{ table: DiningTable }>("/api/tables", { method: "POST", body: JSON.stringify({ label }) });
      setTables((prev) => sortTables([...prev, d.table]));
      setNewLabel("");
    } catch (e) {
      setAddError(errMsg(e));
    } finally {
      setAdding(false);
    }
  };

  const toggle = async (t: DiningTable) => {
    setError("");
    replace({ ...t, active: !t.active });
    try {
      const d = await api<{ table: DiningTable }>("/api/tables", {
        method: "PATCH", body: JSON.stringify({ id: t.id, active: !t.active }),
      });
      replace(d.table);
    } catch (e) {
      replace(t);
      setError(errMsg(e));
    }
  };

  const rename = async (id: string, label: string) => {
    const d = await api<{ table: DiningTable }>("/api/tables", {
      method: "PATCH", body: JSON.stringify({ id, label }),
    });
    replace(d.table);
  };

  const remove = async (id: string) => {
    await api("/api/tables?id=" + encodeURIComponent(id), { method: "DELETE" });
    setTables((prev) => prev.filter((t) => t.id !== id));
  };

  // Swap two neighbours, then renumber 0..n-1 so equal sortOrders can't get stuck.
  const move = async (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (moving || j < 0 || j >= ordered.length) return;
    const next = [...ordered];
    [next[index], next[j]] = [next[j], next[index]];
    const renumbered = next.map((t, i) => ({ ...t, sortOrder: i }));
    const before = new Map(ordered.map((t) => [t.id, t.sortOrder]));
    const changed = renumbered.filter((t) => before.get(t.id) !== t.sortOrder);
    setTables(renumbered);
    setMoving(true); setError("");
    try {
      await Promise.all(changed.map((t) =>
        api("/api/tables", { method: "PATCH", body: JSON.stringify({ id: t.id, sortOrder: t.sortOrder }) }),
      ));
    } catch (e) {
      setError(errMsg(e));
      await load();
    } finally {
      setMoving(false);
    }
  };

  const canPrint = activeTables.length > 0 && !!shop && !!origin;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />

      <div className="tables-screen flex min-h-screen bg-[var(--gold-bg)]">
        <Sidebar />
        <main className="flex-1 min-w-0 pb-20 lg:pb-0">

          <header className="sticky top-0 z-10 bg-[var(--gold-bg)] border-b border-[var(--border-warm)] px-4 lg:px-8 py-4 flex items-center justify-between gap-3">
            <div className="pl-10 lg:pl-0 min-w-0">
              <h1 className="text-xl font-bold text-[var(--maroon-deep)]">Tables</h1>
              <p className="text-xs text-[var(--muted-warm)]">
                {loading ? "Loading…" : `${tables.length} ${tables.length === 1 ? "table" : "tables"} · ${activeTables.length} taking orders`}
              </p>
            </div>
            <button
              onClick={() => window.print()}
              disabled={!canPrint}
              title={canPrint ? "Print a QR card for every table that is taking orders" : "Add a table (and keep it taking orders) to print its QR card"}
              className="btn-amber h-9 px-4 text-sm flex items-center gap-1.5 rounded-lg shrink-0"
            >
              <Printer size={14} /> <span className="hidden sm:inline">Print QR cards</span><span className="sm:hidden">Print</span>
            </button>
          </header>

          <div className="p-4 lg:p-8 space-y-5 max-w-6xl">

            {/* How it works */}
            <div className="flex gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4">
              <QrCode size={18} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-900 space-y-1">
                <p>
                  Each table has its own QR code. A customer who scans it orders straight to that table,
                  and the table name shows on the POS, kitchen and orders screens so staff know where to serve.
                </p>
                <p className="text-xs text-amber-800/80">
                  Pausing a table stops new orders from its QR. Renaming keeps the same QR, so printed cards stay valid.
                </p>
              </div>
            </div>

            {error && (
              <div className="flex gap-2 bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-500" />
                <span className="flex-1">{error}</span>
                <button onClick={() => setError("")} className="text-red-400 hover:text-red-600" aria-label="Dismiss">
                  <X size={15} />
                </button>
              </div>
            )}

            {/* Add a table */}
            <div className="card-warm p-4">
              <label htmlFor="new-table" className="block text-xs font-semibold text-[var(--ink)] mb-1.5 uppercase tracking-wide">
                Add a table
              </label>
              <div className="flex gap-2">
                <input
                  id="new-table"
                  className={INPUT}
                  value={newLabel}
                  maxLength={MAX_LABEL}
                  placeholder={suggestion}
                  disabled={adding || loading || !!loadError}
                  onChange={(e) => { setNewLabel(e.target.value); setAddError(""); }}
                  onKeyDown={(e) => { if (e.key === "Enter") add(); }}
                />
                <button
                  onClick={add}
                  disabled={adding || loading || !!loadError}
                  className="btn-amber h-10 px-4 text-sm flex items-center gap-1.5 rounded-lg shrink-0"
                >
                  {adding ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Add table
                </button>
              </div>
              <p className="text-[11px] text-[var(--muted-warm)] mt-1.5">
                Any name works, e.g. &ldquo;Table 4&rdquo;, &ldquo;Garden 2&rdquo; or &ldquo;Family Room&rdquo;. Leave it empty to add &ldquo;{suggestion}&rdquo;.
              </p>
              {addError && <p className="text-xs text-red-600 mt-1.5">{addError}</p>}
            </div>

            {/* List */}
            {loading ? (
              <div className="flex justify-center py-20">
                <Loader2 size={30} className="text-[var(--amber-brand)] animate-spin" />
              </div>
            ) : loadError ? (
              <div className="card-warm p-8 text-center">
                <AlertCircle size={26} className="mx-auto text-red-500" />
                <p className="mt-2 font-semibold text-[var(--ink)]">Couldn&apos;t load tables</p>
                <p className="text-sm text-[var(--muted-warm)] mt-1">{loadError}</p>
                <button onClick={load} className={`${SMALL_BTN} mt-4 mx-auto`}>
                  <RefreshCw size={13} /> Try again
                </button>
              </div>
            ) : ordered.length === 0 ? (
              <div className="card-warm p-10 text-center">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--hover-warm)] grid place-items-center">
                  <LayoutGrid size={26} className="text-[var(--amber-brand)]" />
                </div>
                <p className="mt-3 text-base font-bold text-[var(--maroon-deep)]">No tables yet — add your first table</p>
                <p className="text-sm text-[var(--muted-warm)] mt-1 max-w-md mx-auto">
                  Counter and takeaway ordering keep working without tables. Add tables when customers sit down,
                  so each table gets its own QR and staff can see where every order goes.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {ordered.map((t, i) => (
                  <TableCard
                    key={t.id}
                    table={t}
                    url={urlFor(t.id)}
                    index={i}
                    count={ordered.length}
                    moving={moving}
                    onToggle={toggle}
                    onRename={rename}
                    onDelete={remove}
                    onMove={move}
                  />
                ))}
              </div>
            )}
          </div>
        </main>
        <BottomNav />
      </div>

      <PrintCards tables={activeTables} shop={shop} urlFor={urlFor} />
    </>
  );
}
