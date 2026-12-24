'use client';

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { menuItemImage } from "@/lib/menuImage";
import { Plus, Search, Pencil, Trash2, Loader2, X, ImageIcon } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { BottomNav } from "@/components/BottomNav";
import { useSessionGuard } from "@/hooks/useSessionGuard";
import { createClient } from "@/utils/supabase/client";
import { IS_DEMO_SHOP, rt } from "@/lib/demoShop";
import { useStaffShop } from "@/lib/shopClient";

type Section = "snacks";

type MenuItem = {
  id: string;
  name: string;
  price: number;
  category: string;
  section: Section;
  available: boolean;
  imageUrl: string | null;
  localName?: string | null;   // name in the shop's language (e.g. Marathi)
  description?: string | null; // e.g. what a thali includes
};

const LOCAL_NAME_MAX = 80;
const DESCRIPTION_MAX = 200;


type FormState = {
  id?: string;
  name: string;
  price: string;
  category: string;
  section: Section;
  imageUrl: string;
  imageFile: File | null;
  available: boolean;
  localName: string;
  description: string;
};

const BLANK: FormState = {
  name: "", price: "", category: "", section: "snacks",
  imageUrl: "", imageFile: null, available: true,
  localName: "", description: "",
};

export default function MenuPage() {
  useSessionGuard();
  const [items, setItems]       = useState<MenuItem[]>([]);
  const [loading, setLoading]   = useState(true);
  const [search, setSearch]     = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm]         = useState<FormState>(BLANK);
  const [saving, setSaving]     = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [showCustomCat, setShowCustomCat] = useState(false);
  const [customCat, setCustomCat] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const shop = useStaffShop();
  const shopSlug = shop?.slug ?? null;

  const load = (silent = false) => {
    if (!silent) setLoading(true);
    fetch(`/api/menu?t=${Date.now()}`)
      .then((r) => r.json())
      .then((d) => setItems(d.items || []))
      .catch(() => {})
      .finally(() => {
        if (!silent) setLoading(false);
      });
  };

  useEffect(() => {
    load();
  }, []);

  // Live menu updates on this shop's channel, once the shop is known.
  useEffect(() => {
    if (!shopSlug) return;
    const supabase = createClient();
    const channel = supabase
      .channel(rt("menu", shopSlug))
      .on("broadcast", { event: "menu_update" }, () => {
        load(true); // Load silently in the background
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [shopSlug]);

  const filtered = items.filter((i) => {
    const q = search.toLowerCase();
    const matchSearch = i.name.toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q) ||
      (i.localName ?? "").toLowerCase().includes(q);
    return matchSearch;
  });

  // Dynamically compute existing categories from the snack items
  const shopCategories = Array.from(new Set(items.map(i => i.category))).filter(Boolean);
  const categories = shopCategories.length ? shopCategories : ["Main Course"];

  const openAdd = () => {
    setShowCustomCat(false);
    setCustomCat("");
    setForm({ ...BLANK, category: categories[0] });
    setShowForm(true);
  };

  const openEdit = (item: MenuItem) => {
    setShowCustomCat(false);
    setCustomCat("");
    setForm({
      id: item.id,
      name: item.name,
      price: String(item.price),
      category: item.category,
      section: "snacks",
      imageUrl: item.imageUrl || "",
      imageFile: null,
      available: item.available,
      localName: item.localName ?? "",
      description: item.description ?? "",
    });
    setShowForm(true);
  };

  const pickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setForm((f) => ({ ...f, imageFile: file, imageUrl: URL.createObjectURL(file) }));
  };

  const toggleAvail = async (item: MenuItem) => {
    setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, available: !i.available } : i));
    await fetch("/api/menu", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, available: !item.available }),
    }).catch(() => { load(); });
  };

  const deleteItem = async (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
    setDeleteConfirm(null);
    try {
      const res = await fetch(`/api/menu?id=${id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        alert(d.error || "Could not delete this item.");
        load();
      }
    } catch {
      load();
    }
  };

  const save = async () => {
    const finalCategory = showCustomCat ? customCat.trim() : form.category;
    if (!form.name.trim() || !form.price || Number(form.price) <= 0) return;
    if (!finalCategory) {
      alert("Please specify a category");
      return;
    }
    setSaving(true);

    try {
      let imageUrl = form.imageUrl;

      // Upload new image if a file was picked
      if (form.imageFile) {
        setUploadPct(0);
        const fd = new FormData();
        fd.append("file", form.imageFile);
        const res = await fetch("/api/menu/upload", { method: "POST", body: fd });
        const d = await res.json();
        if (d.url) imageUrl = d.url;
        setUploadPct(null);
      }

      const payload = {
        name: form.name.trim(),
        price: Number(form.price),
        category: finalCategory,
        section: "snacks",
        imageUrl: imageUrl || null,
        available: form.available,
        // Optional; an emptied field is saved as "none".
        localName: form.localName.trim(),
        description: form.description.trim(),
      };

      if (form.id) {
        // Update
        const res = await fetch("/api/menu", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: form.id, ...payload }),
        });
        const d = await res.json();
        if (d.item) {
          setItems((prev) => prev.map((i) => i.id === form.id ? d.item : i));
        }
      } else {
        // Create
        const res = await fetch("/api/menu", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const d = await res.json();
        if (d.item) {
          setItems((prev) => [d.item, ...prev]);
        }
      }

      setShowForm(false);
      setShowCustomCat(false);
      setCustomCat("");
    } catch {
      alert("Save failed. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[var(--gold-bg)]">
      <Sidebar />
      <main className="flex-1 min-w-0 pb-20 lg:pb-0">

        {/* Header */}
        <header className="sticky top-0 z-10 bg-[var(--gold-bg)] border-b border-[var(--border-warm)] px-4 lg:px-8 py-4">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="pl-10 lg:pl-0">
              <h1 className="text-xl font-bold text-[var(--maroon-deep)]">Menu Management</h1>
              <p className="text-xs text-[var(--muted-warm)]">{filtered.length} items</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-warm)]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search…"
                  className="h-9 pl-8 pr-3 text-sm bg-white border border-[var(--border-warm)] rounded-lg text-[var(--ink)] focus:border-[var(--brown)] outline-none w-36"
                />
              </div>
              <button onClick={openAdd} className="btn-amber h-9 px-4 text-sm flex items-center gap-1.5 rounded-lg">
                <Plus size={14} /> Add Item
              </button>
            </div>
          </div>
        </header>

        {/* Grid */}
        <div className="p-4 lg:p-8">
          {loading ? (
            <div className="flex justify-center py-20">
              <Loader2 size={32} className="text-[var(--amber-brand)] animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {filtered.map((item) => (
                <div key={item.id}
                  className={`card-warm overflow-hidden transition-opacity ${!item.available ? "opacity-50" : ""}`}>

                  {/* Image */}
                  <div className="relative aspect-square bg-[var(--gold-pale)]">
                    {/* The shop's own photo, or a representative one until they upload theirs. */}
                    <Image src={menuItemImage(item).src} alt={item.name} fill className="object-cover" sizes="200px" />
                    {menuItemImage(item).placeholder && (
                      <span className="absolute bottom-2 left-2 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-black/55 text-white">
                        Sample photo · tap Edit to add yours
                      </span>
                    )}

                    {/* Availability badge */}
                    <span className={`absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      item.available
                        ? "bg-green-100 text-green-700"
                        : "bg-red-100 text-red-600"
                    }`}>
                      {item.available ? "Available" : "Unavailable"}
                    </span>
                  </div>

                  {/* Info */}
                  <div className="p-3">
                    <p className="font-semibold text-sm text-[var(--ink)] truncate">{item.name}</p>
                    {item.localName && (
                      <p className="text-xs text-[var(--brown)] truncate leading-normal">{item.localName}</p>
                    )}
                    <p className="text-[10px] text-[var(--muted-warm)] capitalize">{item.category}</p>
                    {item.description && (
                      <p className="text-[10px] text-[var(--muted-warm)] line-clamp-2 mt-0.5" title={item.description}>{item.description}</p>
                    )}
                    <p className="font-bold text-[var(--amber-brand)] mt-0.5">₹{item.price}</p>

                    {/* Actions */}
                    <div className="flex items-center gap-1.5 mt-3">
                      {/* Toggle */}
                      <button onClick={() => toggleAvail(item)}
                        className="flex-1 h-7 rounded-lg text-[10px] font-semibold transition-colors"
                        style={{
                          background: item.available ? "#FFF3E0" : "#F0FFF4",
                          color: item.available ? "#E65100" : "#1A6B3A",
                          border: `1px solid ${item.available ? "#FFB74D" : "#A7E6C0"}`,
                        }}>
                        {item.available ? "Mark Off" : "Mark On"}
                      </button>

                      <button onClick={() => openEdit(item)}
                        className="w-7 h-7 rounded-lg bg-[var(--gold-pale)] text-[var(--brown)] grid place-items-center hover:bg-[var(--hover-warm)]">
                        <Pencil size={12} />
                      </button>

                      <button onClick={() => setDeleteConfirm(item.id)}
                        className="w-7 h-7 rounded-lg bg-red-50 text-red-500 grid place-items-center hover:bg-red-100">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

              {filtered.length === 0 && !loading && (
                <div className="col-span-full text-center py-16 text-[var(--muted-warm)]">
                  {search ? `No items match "${search}"` : "No items yet — tap Add Item"}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
      <BottomNav />

      {/* Delete confirm */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="font-bold text-[var(--maroon-deep)] text-lg mb-2">Delete item?</h3>
            <p className="text-sm text-[var(--muted-warm)] mb-5">This cannot be undone.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)}
                className="flex-1 h-10 rounded-lg border border-[var(--border-warm)] text-sm text-[var(--muted-warm)]">
                Cancel
              </button>
              <button onClick={() => deleteItem(deleteConfirm)}
                className="flex-1 h-10 rounded-lg bg-red-600 text-white text-sm font-semibold">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit drawer */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/50" onClick={() => !saving && setShowForm(false)} />
          <div className="relative bg-white rounded-t-2xl shadow-2xl max-h-[90vh] overflow-y-auto scrollbar-thin">
            {/* Drawer handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-[var(--border-warm)]" />
            </div>

            <div className="px-5 pb-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-display text-xl text-[var(--maroon-deep)]">
                  {form.id ? "Edit Item" : "Add New Item"}
                </h2>
                <button onClick={() => !saving && setShowForm(false)}
                  className="p-1 text-[var(--muted-warm)] hover:text-[var(--brown)]">
                  <X size={20} />
                </button>
              </div>

              {/* Image upload */}
              <div className="mb-4">
                <p className="text-xs font-semibold text-[var(--ink)] mb-2 uppercase tracking-wide">Product Photo</p>
                {IS_DEMO_SHOP && (
                  <p className="text-[11px] text-[var(--muted-warm)] mb-2">Photo upload is turned off in the demo shop. Items can still be added without a photo.</p>
                )}
                <button type="button" disabled={IS_DEMO_SHOP} onClick={() => fileRef.current?.click()}
                  className="w-full h-36 rounded-xl border-2 border-dashed border-[var(--border-warm)] bg-[var(--gold-pale)]/40 flex flex-col items-center justify-center gap-2 overflow-hidden hover:bg-[var(--gold-pale)]/60 transition-colors">
                  {form.imageUrl ? (
                    <img src={form.imageUrl} alt="preview" className="w-full h-full object-cover rounded-xl" />
                  ) : form.name.trim() ? (
                    /* No photo yet: show the sample photo customers will see until one is uploaded. */
                    <span className="relative w-full h-full block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={menuItemImage({ name: form.name, category: form.category }).src} alt="sample" className="w-full h-full object-cover rounded-xl opacity-80" />
                      <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[11px] font-semibold py-1.5 flex items-center justify-center gap-1.5">
                        <ImageIcon size={13} /> Sample photo · tap to upload your own
                      </span>
                    </span>
                  ) : (
                    <>
                      <ImageIcon size={28} className="text-[var(--muted-warm)]" />
                      <span className="text-xs text-[var(--muted-warm)]">Tap to upload photo</span>
                      <span className="text-[10px] text-[var(--muted-warm)]/60">JPG, PNG, WebP · max 5 MB</span>
                    </>
                  )}
                </button>
                {form.imageUrl && (
                  <button onClick={() => setForm((f) => ({ ...f, imageUrl: "", imageFile: null }))}
                    className="mt-1 text-xs text-red-500 hover:underline">
                    Remove photo
                  </button>
                )}
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickFile} />
                {uploadPct !== null && (
                  <p className="text-xs text-[var(--muted-warm)] mt-1">Uploading…</p>
                )}
              </div>

              {/* Name */}
              <div className="mb-4">
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5 uppercase tracking-wide">Name *</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Vada Pav"
                  className="w-full h-11 px-4 bg-[var(--gold-bg)] border border-[var(--border-warm)] rounded-lg text-[var(--ink)] focus:border-[var(--brown)] focus:outline-none"
                />
              </div>

              {/* Local-language name (optional) */}
              <div className="mb-4">
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5 uppercase tracking-wide">
                  Local name <span className="normal-case font-normal text-[var(--muted-warm)]">(optional, e.g. Marathi)</span>
                </label>
                <input
                  value={form.localName}
                  onChange={(e) => setForm((f) => ({ ...f, localName: e.target.value }))}
                  placeholder="e.g. वडा पाव"
                  maxLength={LOCAL_NAME_MAX}
                  className="w-full h-11 px-4 bg-[var(--gold-bg)] border border-[var(--border-warm)] rounded-lg text-[var(--ink)] focus:border-[var(--brown)] focus:outline-none"
                />
              </div>

              {/* Description (optional) */}
              <div className="mb-4">
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5 uppercase tracking-wide">
                  Description / what&apos;s included <span className="normal-case font-normal text-[var(--muted-warm)]">(optional)</span>
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="e.g. 2 chapati, sabji, dal, rice, papad"
                  maxLength={DESCRIPTION_MAX}
                  rows={2}
                  className="w-full px-4 py-2.5 bg-[var(--gold-bg)] border border-[var(--border-warm)] rounded-lg text-[var(--ink)] text-sm focus:border-[var(--brown)] focus:outline-none resize-none"
                />
                <p className="text-[10px] text-[var(--muted-warm)] text-right mt-0.5">{form.description.length}/{DESCRIPTION_MAX}</p>
              </div>

              {/* Price */}
              <div className="mb-4">
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5 uppercase tracking-wide">Price (₹) *</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  placeholder="0"
                  min={1}
                  className="w-full h-11 px-4 bg-[var(--gold-bg)] border border-[var(--border-warm)] rounded-lg text-[var(--ink)] focus:border-[var(--brown)] focus:outline-none"
                />
              </div>

              {/* Category selection */}
              <div className="mb-6">
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5 uppercase tracking-wide">Category *</label>
                <select
                  value={showCustomCat ? "new" : form.category}
                  onChange={(e) => {
                    if (e.target.value === "new") {
                      setShowCustomCat(true);
                    } else {
                      setShowCustomCat(false);
                      setForm((f) => ({ ...f, category: e.target.value }));
                    }
                  }}
                  className="w-full h-11 px-3 bg-[var(--gold-bg)] border border-[var(--border-warm)] rounded-lg text-[var(--ink)] focus:border-[var(--brown)] focus:outline-none"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                  <option value="new">➕ Add Custom Category...</option>
                </select>
                {showCustomCat && (
                  <div className="mt-3">
                    <input
                      type="text"
                      placeholder="Type custom category name..."
                      value={customCat}
                      onChange={(e) => setCustomCat(e.target.value)}
                      className="w-full h-11 px-4 bg-[var(--gold-bg)] border border-[var(--border-warm)] rounded-lg text-[var(--ink)] focus:border-[var(--brown)] focus:outline-none text-sm"
                    />
                  </div>
                )}
              </div>

              {/* Available toggle */}
              <div className="flex items-center justify-between mb-6 p-3 bg-[var(--gold-pale)]/40 rounded-xl">
                <div>
                  <p className="text-sm font-semibold text-[var(--ink)]">Available on menu</p>
                  <p className="text-xs text-[var(--muted-warm)]">Customers can order this item</p>
                </div>
                <button onClick={() => setForm((f) => ({ ...f, available: !f.available }))}
                  className="w-12 h-6 rounded-full relative transition-colors shrink-0"
                  style={{ background: form.available ? "var(--success-brand)" : "var(--border-warm)" }}>
                  <span className="absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-all"
                    style={{ left: form.available ? "calc(100% - 22px)" : "2px" }} />
                </button>
              </div>

              {/* Save button */}
              <button
                onClick={save}
                disabled={saving || !form.name.trim() || !form.price || Number(form.price) <= 0}
                className="btn-amber w-full h-12 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
              >
                {saving ? <><Loader2 size={16} className="animate-spin" /> Saving…</> : form.id ? "Save Changes" : "Add to Menu"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
