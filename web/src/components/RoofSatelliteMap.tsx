"use client";

import { useEffect, useRef, useState } from "react";

export type RoofReference = { url: string; width: number; height: number };

export function isRoofReferenceBitmap(bytes: Uint8Array) {
  const matches = (offset: number, content: readonly number[]) => content.every((n, i) => bytes[offset + i] === n);
  return matches(0,[137,80,78,71,13,10,26,10]) ||
    matches(0,[255,216,255]) ||
    (matches(0,[82,73,70,70]) && matches(8,[87,69,66,80]));
}

/** User-provided imagery only. Never requests or sends imagery over the network. */
export function RoofSatelliteMap({ onChange }: { onChange: (reference: RoofReference | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const currentUrl = useRef<string | null>(null);
  const version = useRef(0);
  const [state, setState] = useState<"empty" | "loading" | "loaded">("empty");
  const [error, setError] = useState("");
  useEffect(() => () => {
    version.current++;
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
    currentUrl.current = null;
  }, []);

  function clear() {
    version.current++;
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
    currentUrl.current = null;
    setState("empty");
    setError("");
    onChange(null);
  }

  async function read(file: File) {
    clear();
    const token = version.current;
    setState("loading");
    try {
      if (file.size > 12 * 1024 * 1024) throw new Error("Choose an image no larger than 12 MB.");
      const signature = new Uint8Array(await file.slice(0,12).arrayBuffer());
      if (version.current !== token) return;
      if (!isRoofReferenceBitmap(signature)) throw new Error("Select a PNG, JPEG or WebP image.");
      const url = URL.createObjectURL(file);
      currentUrl.current = url;
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("The browser could not open this image."));
        image.src = url;
      });
      if (version.current !== token) return;
      if (image.naturalWidth * image.naturalHeight > 24_000_000 || !image.naturalWidth || !image.naturalHeight) {
        throw new Error("Use a smaller image (up to 24 megapixels).");
      }
      setState("loaded");
      onChange({ url, width: image.naturalWidth, height: image.naturalHeight });
    } catch (e) {
      if (version.current !== token) return;
      clear();
      setError(e instanceof Error ? e.message : "The image could not be opened.");
    }
  }

  return <div>
    <label className="rt-field"><span>Roof reference image (optional)</span>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" onChange={e => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = "";
        if (file) void read(file);
      }} />
    </label>
    <p className="rt-muted">Use a top-down photo, aerial image or plan you own or are licensed to trace. PNG, JPEG or WebP, up to 12 MB. The image stays in this browser tab and is never sent with a report request.</p>
    {state==="loading" && <p role="status">Opening image locally…</p>}
    {state==="loaded" && <button className="rt-button" type="button" onClick={clear}>Remove reference image</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
