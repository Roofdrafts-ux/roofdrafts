"use client";
// ════════════════════════════════════════════════════════════════
// Roofdrafts — address pin picker for the order flow.
// Satellite map with a draggable pin. The pin and the address fields
// stay in step: typing an address moves the pin, moving the pin (drag,
// map click, or "Use my location") rewrites the address.
//
// Map: Leaflet 1.9.4, loaded from unpkg with subresource integrity.
// Imagery: Esri World Imagery. Geocoding: OpenStreetMap Nominatim
// (max one request per second — calls are spaced below).
// ════════════════════════════════════════════════════════════════
import React, { useCallback, useEffect, useRef, useState } from "react";

const LEAFLET = "https://unpkg.com/leaflet@1.9.4/dist/";
const CSS_SRI = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
const JS_SRI = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
const NOMINATIM = "https://nominatim.openstreetmap.org";

export type PinPatch = { address?: string; city?: string; lat?: number | null; lng?: number | null };

/* eslint-disable @typescript-eslint/no-explicit-any */
let leafletPromise: Promise<any> | null = null;
function loadLeaflet(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if ((window as any).L) return Promise.resolve((window as any).L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = LEAFLET + "leaflet.css";
    css.integrity = CSS_SRI;
    css.crossOrigin = "";
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = LEAFLET + "leaflet.js";
    js.integrity = JS_SRI;
    js.crossOrigin = "";
    js.onload = () => resolve((window as any).L);
    js.onerror = () => {
      leafletPromise = null;
      reject(new Error("map failed to load"));
    };
    document.head.appendChild(js);
  });
  return leafletPromise;
}

// Nominatim allows one request per second: space calls out.
let lastCall = 0;
async function nominatim(path: string, signal?: AbortSignal) {
  const wait = Math.max(0, lastCall + 1100 - Date.now());
  lastCall = Date.now() + wait;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  const res = await fetch(NOMINATIM + path, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("geocoder " + res.status);
  return res.json();
}

function toFields(a: Record<string, string> | undefined, fallback: string) {
  if (!a) return { address: fallback, city: "" };
  const street = [a.house_number, a.road].filter(Boolean).join(" ") || a.neighbourhood || a.hamlet || fallback;
  const place = a.city || a.town || a.village || a.hamlet || a.municipality || a.county || "";
  const st = (a["ISO3166-2-lvl4"] || "").replace(/^US-/, "") || a.state || "";
  const city = [place, [st, a.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return { address: street, city };
}

type Status = { kind: "idle" | "busy" | "ok" | "warn"; text: string };

export function AddressMapPicker({
  address,
  city,
  lat,
  lng,
  onChange,
}: {
  address: string;
  city: string;
  lat: number | null;
  lng: number | null;
  onChange: (p: PinPatch) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const marker = useRef<any>(null);
  const Lref = useRef<any>(null);
  const fromPin = useRef(""); // address text last written by the pin, so it is not geocoded back
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle", text: "Awaiting address" });

  const placePin = useCallback((la: number, ln: number, zoom?: number) => {
    const L = Lref.current;
    if (!L || !map.current) return;
    if (!marker.current) {
      const icon = L.divIcon({
        className: "",
        iconSize: [30, 40],
        iconAnchor: [15, 39],
        html: '<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39C15 39 28 24.5 28 14.5A13 13 0 1 0 2 14.5C2 24.5 15 39 15 39Z" fill="#BE5630" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14.5" r="4.6" fill="#fff"/></svg>',
      });
      marker.current = L.marker([la, ln], { draggable: true, icon, keyboard: true, title: "Drag to the building" }).addTo(map.current);
      marker.current.on("dragend", () => {
        const p = marker.current.getLatLng();
        movePin(p.lat, p.lng);
      });
    } else {
      marker.current.setLatLng([la, ln]);
    }
    if (zoom) map.current.setView([la, ln], zoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pin moved by the customer: store it and rewrite the address from it.
  const movePin = useCallback(
    async (la: number, ln: number, zoom?: number) => {
      placePin(la, ln, zoom);
      onChangeRef.current({ lat: la, lng: ln });
      setStatus({ kind: "busy", text: "Reading address at the pin…" });
      try {
        const d = await nominatim(`/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${la}&lon=${ln}`);
        const f = toFields(d?.address, "");
        if (f.address || f.city) {
          fromPin.current = `${f.address}|${f.city}`;
          onChangeRef.current({ address: f.address, city: f.city, lat: la, lng: ln });
          setStatus({ kind: "ok", text: "Pin set. Check the address, or drag the pin to the right building." });
        } else {
          setStatus({ kind: "warn", text: "Pin set, but no address was found there. Type the address above." });
        }
      } catch {
        setStatus({ kind: "warn", text: "Pin set. We couldn't read an address there, so type it above." });
      }
    },
    [placePin]
  );

  // Create the map once.
  useEffect(() => {
    let dead = false;
    loadLeaflet()
      .then((L) => {
        if (dead || !box.current || map.current) return;
        Lref.current = L;
        const m = L.map(box.current, { zoomControl: true, attributionControl: true }).setView(
          lat != null && lng != null ? [lat, lng] : [39.5, -98.35],
          lat != null && lng != null ? 19 : 4
        );
        const sat = L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          { maxZoom: 21, maxNativeZoom: 19, attribution: "&copy; Esri, Maxar, Earthstar Geographics" }
        ).addTo(m);
        const street = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 21,
          maxNativeZoom: 19,
          attribution: "&copy; OpenStreetMap contributors",
        });
        // Drop the optional "Leaflet" prefix; the imagery credit itself is required by the providers.
        m.attributionControl.setPrefix(false);
        L.control.layers({ Satellite: sat, Street: street }, undefined, { collapsed: false }).addTo(m);
        m.on("click", (e: any) => movePin(e.latlng.lat, e.latlng.lng));
        map.current = m;
        if (lat != null && lng != null) placePin(lat, lng);
        setReady(true);
        setTimeout(() => m.invalidateSize(), 120);
      })
      .catch(() => setStatus({ kind: "warn", text: "The map couldn't load. You can still type the address." }));
    return () => {
      dead = true;
      if (map.current) {
        map.current.remove();
        map.current = null;
        marker.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Address typed by the customer: find it and move the pin (not when the pin wrote it).
  useEffect(() => {
    if (!ready) return;
    const key = `${address}|${city}`;
    if (key === fromPin.current) return;
    if (address.trim().length < 5 || city.trim().length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setStatus({ kind: "busy", text: "Finding the address…" });
      try {
        const q = encodeURIComponent(`${address}, ${city}`);
        const d = await nominatim(`/search?format=jsonv2&limit=1&countrycodes=us&q=${q}`, ctl.signal);
        if (ctl.signal.aborted) return;
        if (Array.isArray(d) && d[0]) {
          const la = parseFloat(d[0].lat), ln = parseFloat(d[0].lon);
          placePin(la, ln, 19);
          onChangeRef.current({ lat: la, lng: ln });
          setStatus({ kind: "ok", text: "Address found. Drag the pin if it isn't on the right building." });
        } else {
          setStatus({ kind: "warn", text: "We couldn't find that address. Click the map to drop the pin on the building." });
        }
      } catch {
        if (!ctl.signal.aborted) setStatus({ kind: "warn", text: "Address lookup is unavailable. Click the map to drop the pin." });
      }
    }, 1200);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [address, city, ready, placePin]);

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setStatus({ kind: "warn", text: "This device doesn't share its location. Type the address or click the map." });
      return;
    }
    setStatus({ kind: "busy", text: "Getting your location…" });
    navigator.geolocation.getCurrentPosition(
      (p) => movePin(p.coords.latitude, p.coords.longitude, 19),
      (e) =>
        setStatus({
          kind: "warn",
          text:
            e.code === e.PERMISSION_DENIED
              ? "Location access was declined. Type the address or click the map."
              : "We couldn't get your location. Type the address or click the map.",
        }),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const dot = status.kind === "ok" ? "var(--nj2-success)" : status.kind === "warn" ? "var(--nj2-danger)" : "var(--nj2-fg-4)";
  return (
    <div style={{ marginTop: 16 }}>
      <div
        style={{
          borderRadius: "var(--nj2-r-lg)",
          border: "1px solid var(--nj2-border)",
          overflow: "hidden",
          position: "relative",
          background: "var(--nj2-bg-sunken)",
        }}
      >
        <style>{`.rd-map .leaflet-control-attribution{font-size:9px;line-height:1.5;padding:0 5px;background:rgba(255,255,255,.5);color:#3a3a3a}.rd-map .leaflet-control-attribution a{color:inherit}`}</style>
        <div ref={box} className="rd-map" style={{ height: 250, width: "100%" }} aria-label="Map: click or drag the pin to the property" />
        <button
          type="button"
          onClick={useMyLocation}
          className="nj2-btn nj2-btn-secondary"
          style={{ position: "absolute", left: 10, bottom: 10, zIndex: 500, fontSize: 12, padding: "6px 10px" }}
        >
          Use my location
        </button>
      </div>
      <div
        role="status"
        style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 8, fontSize: 12, color: "var(--nj2-fg-3)" }}
      >
        <span style={{ width: 6, height: 6, borderRadius: 6, background: dot, flex: "none" }} />
        <span>{status.text}</span>
        {lat != null && lng != null && (
          <span style={{ marginLeft: "auto", fontFamily: "var(--nj2-font-mono)", fontSize: 10.5, color: "var(--nj2-fg-4)", whiteSpace: "nowrap" }}>
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </span>
        )}
      </div>
    </div>
  );
}
