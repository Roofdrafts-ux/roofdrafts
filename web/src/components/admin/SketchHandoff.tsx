"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import type {SketchHandoffState} from "@/lib/sketch-handoff";

export function SketchHandoff({orderId,format,state}:{orderId:string;format:string;state:SketchHandoffState}) {
 const router=useRouter(),[checked,setChecked]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [known,setKnown]=useState(state);
 const waiting=known==="waiting";
 async function change(){
  if(busy||(waiting&&!checked))return;
  setBusy(true);setError("");
  try{
   const desired=waiting?"handed_off":"waiting";
   const r=await fetch(`/api/admin/orders/${orderId}/sketch-handoff`,{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({expected:known,state:desired,verifiedAndSent:checked}),
   });
   const receipt=await r.json().catch(()=>null);
   if(!r.ok||receipt?.state!==desired)throw Error(receipt?.error??"Could not verify the handoff update.");
   setKnown(desired);setChecked(false);router.refresh();
  }catch(e){setError(e instanceof Error?e.message:"Could not record the handoff.");}
  finally{setBusy(false);}
 }
 return <details className="rd-ops-sketch">
  <summary>{format}: {waiting?"awaiting handoff":"handoff recorded"}</summary>
  {waiting && <label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/> I checked the sketch in the requested software and already sent it to the customer.</label>}
  <button type="button" className="nj2-btn nj2-btn-secondary nj2-btn-sm" disabled={busy||(waiting&&!checked)}
    onClick={()=>void change()}>{waiting?"Record sketch handoff":"Reopen sketch handoff"}</button>
  {error && <p role="alert">{error}</p>}
 </details>;
}
