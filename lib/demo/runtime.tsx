"use client";

// ─── Demo runtime ────────────────────────────────────────────────────────────
// Installed once from the root layout. When demo mode is active it:
//   1. Monkeypatches window.fetch so every /api/* call is answered locally from
//      the in-memory demo store (no real network, no real credentials).
//   2. Renders a persistent "Demo Mode" banner with an Exit button.
//
// The fetch patch is installed at MODULE-EVAL time (the earliest client moment,
// before any page component's effects run) so the very first data fetch on the
// landing screen is already intercepted.

import { useEffect, useState } from "react";
import { isDemo, disableDemo } from "./config";
import { handleDemoRequest } from "./handler";

declare global {
  interface Window {
    __nyahariDemoPatched?: boolean;
  }
}

function installFetchPatch() {
  if (typeof window === "undefined" || window.__nyahariDemoPatched) return;
  window.__nyahariDemoPatched = true;

  const original = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      if (isDemo()) {
        // Normalise the URL and method across the three fetch call styles.
        let urlStr: string;
        let method = init?.method || "GET";
        if (typeof input === "string") urlStr = input;
        else if (input instanceof URL) urlStr = input.toString();
        else { urlStr = input.url; method = input.method || method; }

        const url = new URL(urlStr, window.location.origin);
        if (url.pathname.startsWith("/api/")) {
          // Parse a JSON body if one was provided.
          let body: unknown = undefined;
          const raw = init?.body ?? (input instanceof Request ? undefined : undefined);
          if (typeof raw === "string" && raw.length) {
            try { body = JSON.parse(raw); } catch { body = raw; }
          }
          const res = await handleDemoRequest(url, method, body);
          if (res) return res;
        }
      }
    } catch (e) {
      // Never let the demo layer break a page — fall through to real fetch.
      console.warn("[demo] fetch intercept error, passing through:", e);
    }
    return original(input, init);
  };
}

// Install as early as possible on the client.
if (typeof window !== "undefined" && isDemo()) {
  installFetchPatch();
}

export function DemoRuntime() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (isDemo()) {
      installFetchPatch(); // backstop in case module eval raced the cookie
      setActive(true);
    }
  }, []);

  if (!active) return null;

  const exit = () => {
    disableDemo();
    window.location.href = "/login";
  };

  return (
    <div
      style={{
        position: "fixed",
        bottom: "16px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 2147483647,
        display: "flex",
        alignItems: "center",
        gap: "12px",
        padding: "8px 10px 8px 16px",
        borderRadius: "9999px",
        background: "var(--maroon-deep, #2D0A0A)",
        color: "var(--gold-pale, #F5D79E)",
        boxShadow: "0 8px 30px rgba(45,10,10,0.45)",
        border: "1px solid rgba(245,215,158,0.25)",
        fontSize: "13px",
        fontWeight: 600,
        maxWidth: "92vw",
      }}
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", whiteSpace: "nowrap" }}>
        <span
          style={{
            width: "8px",
            height: "8px",
            borderRadius: "9999px",
            background: "var(--amber-brand, #E8920A)",
            boxShadow: "0 0 0 3px rgba(232,146,10,0.25)",
          }}
        />
        <span className="hidden sm:inline">Demo Mode · sample data, no real account</span>
        <span className="sm:hidden">Demo Mode</span>
      </span>
      <button
        onClick={exit}
        style={{
          background: "var(--amber-brand, #E8920A)",
          color: "var(--maroon-deep, #2D0A0A)",
          border: "none",
          borderRadius: "9999px",
          padding: "6px 14px",
          fontSize: "12px",
          fontWeight: 700,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        Exit demo
      </button>
    </div>
  );
}
