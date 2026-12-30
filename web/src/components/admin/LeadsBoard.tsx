"use client";

import { useState, type FormEvent } from "react";
import { LEAD_STAGES, type LeadDetails, type LeadStage } from "@/lib/lead-details";

const LABEL: Record<LeadStage, string> = { NEW: "New", CONTACTED: "Contacted", QUALIFIED: "Qualified", CONVERTED: "Converted", LOST: "Lost" };
const VOLUME: Record<string, string> = { "1-5": "1–5/month", "5-20": "5–20/month", "20+": "20+/month" };

export type Lead = {
  id: string; name: string | null; email: string; companyName: string | null; monthlyVolume: string | null;
  leadStatus: LeadStage; details: LeadDetails; version: string | null; createdAt: string;
  orders: { displayId: string; status: string }[];
};

function LeadCard({ lead, onSave }: { lead: Lead; onSave: (lead: Lead) => void }) {
  const [stage, setStage] = useState(lead.leadStatus);
  const [details, setDetails] = useState(lead.details);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const title = lead.companyName ?? lead.name ?? lead.email;
  const order = lead.orders[0];
  const closing = stage === "LOST" || stage === "CONVERTED";
  const change = (key: keyof LeadDetails, value: string) => {
    setDetails(prev => ({ ...prev, [key]: value }));
    setMessage(undefined);
  };
  const changed = stage !== lead.leadStatus || JSON.stringify(details) !== JSON.stringify(lead.details);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !changed) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const response = await fetch("/api/admin/leads/" + encodeURIComponent(lead.id), {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadStatus: stage, version: lead.version, ...details }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw new Error(data?.error ?? "Could not save this lead. Please try again.");
      setDetails(data.details);
      onSave({ ...lead, leadStatus: data.leadStatus, details: data.details, version: data.version });
      setMessage({ text: "Lead saved.", error: false });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Could not save this lead.", error: true });
    } finally { setBusy(false); }
  }

  return <article className="rd-lead-card" aria-labelledby={lead.id + "-heading"}>
    <header className="rd-lead-header">
      <div>
        <h2 id={lead.id + "-heading"}>{title}</h2>
        <p>{lead.name && lead.name !== title ? lead.name + " · " : ""}<a href={"mailto:" + lead.email}>{lead.email}</a></p>
        <p className="rd-lead-muted">Company signup {lead.createdAt.slice(0, 10)}{lead.monthlyVolume ? " · " + (VOLUME[lead.monthlyVolume] ?? lead.monthlyVolume) : ""}</p>
      </div>
      <span className="rd-lead-badge">{LABEL[lead.leadStatus]}</span>
    </header>
    <div className="rd-lead-context">
      <strong>Linked portal orders:</strong>{" "}
      {order ? lead.orders.map((o, i) => <span key={o.displayId}>{i ? ", " : ""}<a href={"/admin/orders?q=" + encodeURIComponent(o.displayId)}>{o.displayId}</a>{" (" + o.status.toLowerCase().replaceAll("_", " ") + ")"}</span>) : "None from this account yet"}
    </div>
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        <div className="rd-lead-fields">
          <label>Pipeline stage
            <select value={stage} onChange={event => {
              const next = event.target.value as LeadStage;
              setStage(next);
              if (next !== stage && (next === "LOST" || next === "CONVERTED" || closing)) change("resolution", "");
              setMessage(undefined);
            }}>
              {LEAD_STAGES.map(stage => <option key={stage} value={stage}>{LABEL[stage]}</option>)}
            </select>
          </label>
          {!closing && <label>Next follow-up <span className="rd-lead-muted">(optional)</span>
            <input type="date" value={details.followUp} onChange={event => change("followUp", event.target.value)} />
          </label>}
        </div>
        <label>Notes{stage === "QUALIFIED" ? " (required for qualification)" : ""}
          <textarea maxLength={2000} rows={3} required={stage === "QUALIFIED"} value={details.notes} onChange={event => change("notes", event.target.value)} placeholder="Outreach outcome, report needs or next steps" />
        </label>
        {stage === "LOST" && <label>Loss reason
          <input required maxLength={400} value={details.resolution} onChange={event => change("resolution", event.target.value)} />
        </label>}
        {stage === "CONVERTED" && <label>{order ? "Conversion reference (optional)" : "Confirmed order outside the portal (required)"}
          <input required={!order} maxLength={400} value={details.resolution} onChange={event => change("resolution", event.target.value)} placeholder={order ? "Optional note for the team" : "Enter the confirmed order reference and date"} />
        </label>}
        {closing && <p className="rd-lead-muted">Closing clears the follow-up date. It does not create an order, email or invoice.</p>}
        <button type="submit" className="nj2-btn nj2-btn-brand nj2-btn-sm" disabled={!changed || busy}>{busy ? "Saving…" : "Save lead"}</button>
        {message && <p className={message.error ? "rd-lead-error" : ""} role={message.error ? "alert" : "status"}>{message.text}</p>}
      </fieldset>
    </form>
  </article>;
}

export function LeadsBoard({ leads }: { leads: Lead[] }) {
  const [rows, setRows] = useState(leads);
  const [filter, setFilter] = useState<LeadStage | "ALL">("ALL");
  const [query, setQuery] = useState("");
  const shown = rows.filter(lead => (filter === "ALL" || lead.leadStatus === filter) &&
    [lead.companyName, lead.name, lead.email].some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  return <section aria-label="Company pipeline" className="rd-lead-board">
    <div className="rd-lead-filters" aria-label="Filter by stage">
      {(["ALL", ...LEAD_STAGES] as const).map(value => <button className="rd-lead-filter" key={value} type="button" aria-pressed={value === filter} onClick={() => setFilter(value)}>
        {value === "ALL" ? "All leads" : LABEL[value]} <strong>{rows.filter(lead => value === "ALL" || lead.leadStatus === value).length}</strong>
      </button>)}
    </div>
    <label className="rd-lead-search">Search company leads<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Company, contact or email" /></label>
    <p className="rd-lead-muted" role="status">{shown.length} {shown.length === 1 ? "lead" : "leads"} shown</p>
    {shown.length === 0 ? <p>{rows.length ? "No leads match your filters." : "No company leads yet. New company signups will appear here."}</p> :
      <div className="rd-lead-list">{shown.map(lead => <LeadCard key={lead.id} lead={lead} onSave={next => setRows(current => current.map(row => row.id === next.id ? next : row))} />)}</div>}
  </section>;
}
