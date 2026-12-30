"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function HistoricalOriginalArchive({orderId}:{orderId:string}){
  const router=useRouter();
  const [file,setFile]=useState<File|null>(null);
  const [attestation,setAttestation]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function archive(){
    if(!file)return;
    setBusy(true);setError("");
    try{
      const form=new FormData();
      form.set("pdf",file);form.set("attestation",attestation);
      const response=await fetch(`/api/orders/${orderId}/archive-original`,{method:"POST",body:form});
      if(!response.ok){setError((await response.json().catch(()=>({}))).error??"Archive failed.");return;}
      router.refresh();
    }catch{setError("Archive request failed. Please retry.")}
    finally{setBusy(false)}
  }
  return <div className="rd-deliv">
    <strong>Preserve historical original</strong>
    <p>Upload the exact authorized PDF previously delivered. Its bytes will be archived permanently, with the current geometry marked as retrospectively captured.</p>
    <label>Original PDF <input type="file" accept="application/pdf" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
    <label>Original artifact source and attestation <input value={attestation} maxLength={1000} onChange={e=>setAttestation(e.target.value)} placeholder="Approved delivery record, date and source"/></label>
    <button className="nj2-btn nj2-btn-secondary nj2-btn-sm" disabled={busy||!file||attestation.trim().length<10} onClick={archive}>{busy?"Archiving…":"Archive original"}</button>
    {error&&<p role="alert" className="rd-status-err">{error}</p>}
  </div>;
}
