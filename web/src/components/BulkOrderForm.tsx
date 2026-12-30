"use client";

import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import { formatUsd } from "@/lib/pricing";
import { BULK_DRAFT_KEY, BULK_FORMATS, BULK_FORMAT_LABEL, BULK_MAX_BYTES, BULK_MAX_ROWS, EMPTY_BULK_ROW,
  bulkAuthLink, checkBulkRows, parseBulkCsv, tryBulkRow, type BulkFormat, type BulkRow } from "@/lib/bulk-orders";

type Result={displayId:string;address:string;priceUsd:number|null};
type Draft={rows:BulkRow[];key:string;pending:boolean;organizationId:string|null;customerId:string|null};
const example="/roofdrafts-order-template.csv";

export function BulkOrderForm({signedIn,canPlace,organizationId,organizationName,customerId}:{
  signedIn:boolean;canPlace:boolean;organizationId:string|null;organizationName:string|null;customerId:string|null;
}) {
  const [rows,setRows]=useState<BulkRow[]>([{...EMPTY_BULK_ROW}]);
  const [key,setKey]=useState("");
  const [loaded,setLoaded]=useState(false);
  const [storageWarning,setStorageWarning]=useState(false);
  const [review,setReview]=useState(false);
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState(false);
  const [draftOrg,setDraftOrg]=useState<string|null>(null);
  const [draftCustomer,setDraftCustomer]=useState<string|null>(null);
  const scopeChanged=pending&&(draftOrg!==organizationId||draftCustomer!==customerId);
  const [message,setMessage]=useState("");
  const [showErrors,setShowErrors]=useState(false);
  const [receipt,setReceipt]=useState<Result[]|null>(null);
  const focus=useRef<HTMLHeadingElement>(null);
  const inFlight=useRef(false);
  const checked=checkBulkRows(rows);
  useEffect(()=>{
    try{
      const saved=JSON.parse(sessionStorage.getItem(BULK_DRAFT_KEY)??"null") as Draft|null;
      if(saved && Array.isArray(saved.rows) && saved.rows.length>0 && saved.rows.length<=BULK_MAX_ROWS &&
        saved.rows.every(row=>tryBulkRow(row)) && /^[a-f0-9-]{36}$/i.test(saved.key)){
        setRows(saved.rows);setKey(saved.key);
        if(saved.pending){setPending(true);setReview(true);setDraftOrg(saved.organizationId??null);setDraftCustomer(saved.customerId??null);}
      }else setKey(crypto.randomUUID());
    }catch{setKey(crypto.randomUUID());setStorageWarning(true);}
    setLoaded(true);
  },[]);
  useEffect(()=>{
    if(!loaded||!key||receipt) return;
    try{sessionStorage.setItem(BULK_DRAFT_KEY,JSON.stringify({rows,key,pending,organizationId:draftOrg,customerId:draftCustomer}));}
    catch{setStorageWarning(true);}
  },[loaded,rows,key,pending,draftOrg,draftCustomer,receipt]);
  useEffect(()=>{if(review||receipt)focus.current?.focus();},[review,receipt]);

  const put=(i:number,k:keyof BulkRow,v:string)=>{setMessage("");setRows(rs=>rs.map((r,j)=>j===i?{...r,[k]:v}:r));};

  async function importFile(file:File) {
    if(busy||pending) return;
    try{
      if(file.size>BULK_MAX_BYTES) throw new Error("CSV must be 256 KB or smaller.");
      const imported=parseBulkCsv(await file.text());
      const current=rows.filter(row=>row.address||row.city||row.state||row.zip||row.unit||row.notes||row.format!=="pdf");
      if(current.length+imported.length>BULK_MAX_ROWS)throw new Error("This would exceed 100 properties. Remove some rows before importing.");
      setRows([...current,...imported]);setShowErrors(true);
      setMessage("Added "+imported.length+" properties from CSV. Check each row before review.");
    }catch(e){setMessage(e instanceof Error?e.message:"Could not read this CSV.");}
  }
  async function place(){
    if(!canPlace||!review||!checked.valid||!key||inFlight.current||scopeChanged)return;
    inFlight.current=true;
    setBusy(true);setPending(true);setDraftOrg(organizationId);setDraftCustomer(customerId);setMessage("");
    try{sessionStorage.setItem(BULK_DRAFT_KEY,JSON.stringify({rows,key,pending:true,organizationId,customerId}));}catch{setStorageWarning(true);}
    try{
      const response=await fetch("/api/orders/bulk",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({rows:checked.rows,key,confirm:true,expectedCents:checked.cents,organizationId})});
      const result=await response.json();
      if(!response.ok){
        // A retry may resolve a previous lost reply; never unlock edits for a possibly committed batch.
        if(!pending && [400,403,413,415,429].includes(response.status)){setPending(false);}
        setMessage(result.error??"Could not confirm the batch. Retry this same draft.");
        return;
      }
      if(!Array.isArray(result.orders)||result.orders.length!==checked.rows.length)throw new Error();
      setReceipt(result.orders);setPending(false);
      try{sessionStorage.removeItem(BULK_DRAFT_KEY);}catch{}
    }catch{setMessage("We couldn’t confirm the result. Retry this same batch or check Your reports. Do not start a new draft yet.");}
    finally{setBusy(false);inFlight.current=false;}
  }
  if(!loaded) return <p role="status">Loading your draft…</p>;
  if(receipt) return <section className="rd-bulk-review">
    <h2 tabIndex={-1} ref={focus}>{receipt.length} {receipt.length===1?"order":"orders"} received</h2>
    <p>No payment was taken when you placed this batch.</p>
    <ul className="rd-bulk-list">{receipt.map(o=><li key={o.displayId}><strong>{o.displayId}</strong> · {o.address}</li>)}</ul>
    <Link href="/dashboard" className="nj2-btn nj2-btn-brand">See your reports</Link>
  </section>;

  return <>
    {!signedIn&&<p className="rd-bulk-hint">You can prepare a draft now. An account is required to place it. Keep this tab open to return to your draft.</p>}
    {storageWarning&&<p role="alert">Draft storage is unavailable in this tab. Sign in before entering properties so they aren’t lost.</p>}
    {!review ? <>
      <section className="rd-bulk-intake" aria-label="CSV import">
        <h2>Add a list from CSV</h2>
        <p className="rd-bulk-hint">Uploading only fills in this form; it won’t place orders or charge you. Commercial properties need a separate quote.</p>
        <div className="rd-bulk-controls">
          <label>Choose a CSV <input type="file" accept=".csv,text/csv" disabled={busy||pending||(!signedIn&&storageWarning)} onChange={e=>{const file=e.target.files?.[0];if(file) void importFile(file);e.target.value="";}}/></label>
          <a href={example} download>Download CSV template</a>
          <a href="/#pricing">Commercial pricing</a>
        </div>
      </section>
      {rows.map((row,i)=><fieldset key={i} disabled={pending||(!signedIn&&storageWarning)}>
        <legend>Property {i+1}</legend>
        <div className="rd-bulk-grid">
          <label className="rd-bulk-address">Street address<input value={row.address} maxLength={160} onChange={e=>put(i,"address",e.target.value)}/></label>
          <label>City<input value={row.city} maxLength={80} onChange={e=>put(i,"city",e.target.value)}/></label>
          <label>State<input value={row.state} maxLength={2} placeholder="CO" onChange={e=>put(i,"state",e.target.value)}/></label>
          <label>ZIP<input value={row.zip} maxLength={10} placeholder="80211" onChange={e=>put(i,"zip",e.target.value)}/></label>
          <label>Unit (optional)<input value={row.unit} maxLength={48} onChange={e=>put(i,"unit",e.target.value)}/></label>
          <label>Report format<select value={row.format.toLowerCase()||"pdf"} onChange={e=>put(i,"format",e.target.value)}>
            {!BULK_FORMATS.includes((row.format.toLowerCase()||"pdf") as BulkFormat)&&<option value={row.format.toLowerCase()}>Choose a supported format</option>}
            {BULK_FORMATS.map(k=><option key={k} value={k}>{BULK_FORMAT_LABEL[k]} · {k==="pdf"?"$15":"$17"}</option>)}
          </select></label>
          <label className="rd-bulk-wide">Notes (optional)<textarea value={row.notes} maxLength={750} onChange={e=>put(i,"notes",e.target.value)}/></label>
        </div>
        {showErrors&&checked.errors[i]?.length>0&&<ul className="rd-bulk-errors">{checked.errors[i].map(error=><li key={error}>{error}</li>)}</ul>}
        {rows.length>1&&<div className="rd-bulk-controls"><button type="button" className="nj2-btn nj2-btn-sm" onClick={()=>setRows(rs=>rs.filter((_,j)=>j!==i))}>Remove property {i+1}</button></div>}
      </fieldset>)}
      <div className="rd-bulk-controls">
        <button type="button" className="nj2-btn" disabled={rows.length>=BULK_MAX_ROWS||(!signedIn&&storageWarning)} onClick={()=>setRows(rs=>[...rs,{...EMPTY_BULK_ROW}])}>+ Add another property</button>
        <button type="button" className="nj2-btn nj2-btn-brand" disabled={!signedIn&&storageWarning} onClick={()=>{setShowErrors(true); if(checked.valid){setMessage("");setReview(true);}else setMessage("Correct the flagged properties before review.");}}>Review {rows.length} {rows.length===1?"property":"properties"}</button>
      </div>
    </> : <section className="rd-bulk-review">
      <h2 tabIndex={-1} ref={focus}>Review {rows.length} {rows.length===1?"property":"properties"}</h2>
      {organizationName&&<p>Ordering for <strong>{organizationName}</strong>.</p>}
      <ol className="rd-bulk-list">{checked.rows.map((r,i)=><li key={i}>
        <strong>{r.address}{r.unit?", Unit "+r.unit:""}, {r.city}, {r.state} {r.zip}</strong> · {BULK_FORMAT_LABEL[r.format as BulkFormat]} · {r.format==="pdf"?"$15":"$17"}
        {r.notes&&<div className="rd-bulk-hint">Notes: {r.notes}</div>}
      </li>)}</ol>
      <p><strong>Order total: {formatUsd(checked.cents)}</strong></p>
      <p className="rd-bulk-hint">Standard residential target: 6–10 hours per report, subject to capacity. Larger batches may take longer. No automatic volume discount or charge at submission.</p>
      {pending&&<p role="status">{busy?"Submitting your reviewed orders…":"A prior submission may have succeeded. Retry the same batch to confirm."}</p>}
      {scopeChanged&&signedIn&&<p role="alert">Return to the original account and organization, then reload to retry this batch.</p>}
      <div className="rd-bulk-controls">
        {!pending&&<button type="button" className="nj2-btn" onClick={()=>{setReview(false);setMessage("");}}>Edit properties</button>}
        {!canPlace&&signedIn&&<p>Use a customer account to place orders.</p>}
        {!signedIn&&<><Link href={bulkAuthLink("signin")} className="nj2-btn nj2-btn-brand">Sign in to place orders</Link><Link href={bulkAuthLink("signup")}>Create an account</Link></>}
        {canPlace&&<button type="button" className="nj2-btn nj2-btn-brand" disabled={busy||!checked.valid||scopeChanged} onClick={()=>void place()}>{pending?"Retry same batch":"Place "+rows.length+(rows.length===1?" order":" orders")}</button>}
        {pending&&signedIn&&<Link href="/dashboard">Check Your reports</Link>}
      </div>
    </section>}
    {message&&<p role="status" className="rd-bulk-hint">{message}</p>}
    {!signedIn&&!review&&<p><Link href={bulkAuthLink("signin")}>Sign in</Link> or <Link href={bulkAuthLink("signup")}>create an account</Link>.</p>}
  </>;
}
