"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

export type CompanyRow = { id: string; name: string; unbilledCount: number; unbilledTotalUsd: number };
export type InvoiceRow = {
  id: string; number: string; orgName: string; status: string;
  totalUsd: number; orderCount: number; createdAt: string; billingMonth: string | null;
};

export function BillingConsole({ companies, invoices, month, closed }: { companies: CompanyRow[]; invoices: InvoiceRow[]; month: string; closed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  async function call(url: string, body: unknown, okText: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.ok) {
        setMsg({ tone: "ok", text: okText });
        router.refresh();
      } else {
        const d = await res.json().catch(() => ({}));
        setMsg({ tone: "err", text: d.error ?? "Could not complete the billing action." });
      }
    } catch {
      setMsg({ tone: "err", text: "The result couldn’t be confirmed. Refresh billing before trying again." });
    } finally { setBusy(false); }
  }

  const billable = companies.filter((c) => c.unbilledCount > 0);

  return (
    <div>
      {msg && <p style={{ fontSize: 13.5, color: msg.tone === "ok" ? "#2e7d32" : "#c0392b", marginBottom: 14 }}>{msg.text}</p>}

      <section className="rd-admin-section">
        <h2 className="rd-admin-h2">Completed, unbilled orders · {month}</h2>
        {!closed && <p className="rd-admin-empty">This month is still open. Completed orders appear here as they’re delivered.</p>}
        {billable.length === 0 ? (
          <p className="rd-admin-empty">No eligible orders in this month.</p>
        ) : (
          <div className="rd-table-scroll" aria-label="Completed, unbilled orders" role="region" tabIndex={0}><div className="rd-table-scroll" aria-label="Invoices" role="region" tabIndex={0}><table className="rd-admin-table">
            <thead><tr><th>Company</th><th>Unbilled</th><th>Subtotal</th><th></th></tr></thead>
            <tbody>
              {billable.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td className="rd-dim">{c.unbilledCount} order{c.unbilledCount === 1 ? "" : "s"}</td>
                  <td>{usd(c.unbilledTotalUsd)}</td>
                  <td>
                    <button type="button" className="nj2-btn nj2-btn-brand nj2-btn-sm" disabled={busy || !closed}
                      onClick={() => { if (confirm(`Draft ${month} for ${c.name}: ${c.unbilledCount} order(s), ${usd(c.unbilledTotalUsd)} subtotal? No invoice will be sent.`)) void call("/api/admin/invoices", { organizationId: c.id, month }, `Draft created for ${c.name}. Nothing was sent.`); }}>
                      Draft monthly invoice
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div></div>
        )}
      </section>

      <section className="rd-admin-section">
        <h2 className="rd-admin-h2">Invoices</h2>
        {invoices.length === 0 ? (
          <p className="rd-admin-empty">No invoices yet.</p>
        ) : (
          <table className="rd-admin-table">
            <thead><tr><th>Invoice</th><th>Company</th><th>Billing month</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="rd-mono">{i.number}</td>
                  <td className="rd-dim">{i.orgName}</td>
                  <td>{i.billingMonth ?? "—"}</td>
                  <td>{usd(i.totalUsd)}</td>
                  <td><span className="rd-badge rd-badge-accent">{i.status}</span></td>
                  <td style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                    <a href={`/api/invoices/${i.id}/pdf`} target="_blank" rel="noreferrer" className="rd-linkbtn" style={{ fontSize: 13, textDecoration: "none" }}>PDF</a>
                    {i.status === "DRAFT" && (
                      <button type="button" disabled={busy} className="rd-linkbtn"
                        onClick={() => call(`/api/admin/invoices/${i.id}/status`, { status: "SENT" }, `${i.number} sent.`)}>Send</button>
                    )}
                    {(i.status === "DRAFT" || i.status === "SENT") && (
                      <button type="button" disabled={busy} className="rd-linkbtn"
                        onClick={() => call(`/api/admin/invoices/${i.id}/status`, { status: "PAID" }, `${i.number} marked paid.`)}>Mark paid</button>
                    )}
                    {i.status !== "PAID" && i.status !== "VOID" && (
                      <button type="button" disabled={busy} className="rd-linkbtn" style={{ color: "#c0392b" }}
                        onClick={() => { if (confirm(`Void ${i.number}? Its orders return to unbilled.`)) call(`/api/admin/invoices/${i.id}/status`, { status: "VOID" }, `${i.number} voided.`); }}>Void</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <style>{`.rd-linkbtn{background:none;border:none;color:var(--nj2-brand-600,#A2451F);cursor:pointer;font-size:13px;padding:0;font-weight:600}`}</style>
    </div>
  );
}
