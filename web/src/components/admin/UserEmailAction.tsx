"use client";

import { useState } from "react";

type Props = { userId: string; recipient: string } & (
  { action: "password-reset" } |
  { action: "payment-reminder"; invoiceId: string; invoiceNumber: string; amountCents: number; amount: string }
);

export function UserEmailAction(props: Props) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const action = props.action === "password-reset" ? "Email reset link" : "Send payment reminder";
  async function send() {
    setBusy(true);
    setMessage("");
    const invoice = props.action === "payment-reminder" ? { invoiceId: props.invoiceId, amountCents: props.amountCents } : {};
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(props.userId)}/email`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: props.action, recipient: props.recipient, confirmed: true, ...invoice }),
      });
      const data = await res.json();
      setMessage(res.ok
        ? data.outcome === "test" ? "Test mode. No email was sent." : "Accepted by the mail provider. Inbox delivery is not confirmed."
        : data.error ?? "Unable to confirm mail status.");
    } catch {
      setMessage("Unable to confirm mail status. Check the activity log before retrying.");
    } finally {
      setBusy(false); setConfirm(false);
    }
  }
  return <div className="rd-user-email-action">
    {!confirm ? <button type="button" className="nj2-btn nj2-btn-ghost" onClick={() => {setMessage(""); setConfirm(true);}}>{action}</button> :
      <div className="rd-user-confirm" role="group" aria-label={`Confirm ${action}`}>
        <p>Recipient: <strong>{props.recipient}</strong></p>
        {props.action === "payment-reminder" && <p>Invoice {props.invoiceNumber}: <strong>{props.amount}</strong></p>}
        <button type="button" className="nj2-btn nj2-btn-brand" autoFocus disabled={busy} onClick={send}>{busy ? "Sending…" : "Confirm send"}</button>{" "}
        <button type="button" className="nj2-btn nj2-btn-ghost" disabled={busy} onClick={() => setConfirm(false)}>Cancel</button>
      </div>}
    <span role="status">{message}</span>
  </div>;
}
