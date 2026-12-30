"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function QCDecision({orderId,modelUpdatedAt}:{orderId:string;modelUpdatedAt:string}){
 const [notes,setNotes]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const router=useRouter();
 async function decide(decision:string){
  setBusy(true);setMessage("");
  try{const response=await fetch(`/api/orders/${orderId}/qc`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({decision,modelUpdatedAt,notes})});
  if(response.ok)router.refresh();else setMessage((await response.json()).error||"Review failed");
  }catch{setMessage("Review failed. Reload and retry.");}finally{setBusy(false);}
 }
 return <div className="rd-qc-decision"><label>Review notes<textarea value={notes} onChange={e=>setNotes(e.target.value)} maxLength={4000}/></label>
 <div className="rd-qc-actions"><button className="nj2-btn nj2-btn-brand" disabled={busy||!notes.trim()} onClick={()=>decide("approve")}>{busy?"Saving…":"Approve for internal QC"}</button>
 <button className="nj2-btn nj2-btn-secondary" disabled={busy||!notes.trim()} onClick={()=>decide("reject")}>Return for correction</button></div><p className="rd-qc-message" role="status">{message}</p></div>;
}
