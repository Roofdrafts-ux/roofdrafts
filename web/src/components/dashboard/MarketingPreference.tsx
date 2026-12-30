"use client";

import { useState } from "react";

export function MarketingPreference({ initialOptIn, verified }: { initialOptIn: boolean; verified: boolean }) {
  const [saved, setSaved] = useState(initialOptIn);
  const [value, setValue] = useState(initialOptIn);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const res = await fetch("/api/account/marketing-preference", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ optIn: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not save your preference.");
      setSaved(data.optIn);
      setMessage("Email preference saved.");
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Could not save your preference.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ borderTop: "1px solid var(--nj2-border-subtle,#eee)", paddingTop: 24 }}>
      <h3 style={{ margin: "0 0 8px" }}>Email preferences</h3>
      <p style={{ fontSize: 14, margin: "0 0 12px" }}>Choose whether to receive occasional RoofDrafts product updates and offers. Account and order-related emails continue separately.</p>
      <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, marginBottom: 8 }}>
        <input type="checkbox" checked={value} disabled={busy || (!verified && !value)} onChange={event => setValue(event.target.checked)} />
        Send me optional product updates and offers by email
      </label>
      {!verified && <p style={{ fontSize: 13 }}>Verify your email before opting in.</p>}
      <button type="submit" className="nj2-btn nj2-btn-brand nj2-btn-sm" disabled={busy || value === saved || (value && !verified)}>
        {busy ? "Saving…" : "Save preference"}
      </button>
      {message && <p role={failed ? "alert" : "status"} style={{ color: failed ? "#a13425" : "#216144", fontSize: 14 }}>{message}</p>}
    </form>
  );
}
