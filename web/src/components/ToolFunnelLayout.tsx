"use client";

import {useEffect,useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {ArrowDownToLine,ArrowUpRight,FileArchive,FileSearch,Image as ImageIcon,ShieldCheck,Upload,Check} from "lucide-react";
import {EstimateFileError,parseEstimate,sampleEstimate,lineItemsCsv,extractedPhotosZip,type EstimateResult} from "@/lib/esxParser";
import {SatelliteCalculator,SupplementCalculator,PitchCalculator,DepreciationCalculator} from "./RoofToolCalculators";
import {ROOF_TOOL_ORDER_DRAFT} from "@/lib/roof-tool-order-handoff";
import type {RoofToolSlug} from "@/lib/roof-tool-catalog";
import type {RoofReportType,RoofLeadUrgency,RoofLeadResponse} from "@/lib/roof-tools-leads";
type Result={summary:string;address?:string};
const reports=[["residential_pdf","Residential Roof Report (PDF)"],["pdf_plus_sketch","PDF + .ESX / .XML Sketch File"],["commercial","Commercial Roof Report"],["volume","Multi-Property / Volume Account"]] as const;
const urgencies=[["rush","Same-Day / Rush Claim"],["standard","Standard (Under 24 Hours)"],["research","Just Researching / Quoting"]] as const;
const cash=(n:number|null)=>n===null?"Not available":n.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const download=(blob:Blob,name:string)=>{
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1500);
};

function EstimateViewer({onResult}:{onResult:(r:Result)=>void}){
  const [result,setResult]=useState<EstimateResult|null>(null);
  const [photos,setPhotos]=useState<{name:string;url:string}[]>([]);
  const [state,setState]=useState<"ready"|"reading"|"loaded">("ready");
  const [error,setError]=useState("");
  const [fileLabel,setFileLabel]=useState("");
  const [maxRows,setMaxRows]=useState(25);
  const [maxPhotos,setMaxPhotos]=useState(8);
  const [exporting,setExporting]=useState(false);
  const [exportingPdf,setExportingPdf]=useState(false);
  const sequence=useRef(0);
  useEffect(()=>{
    const entries=result?.photos.slice(0,maxPhotos).map(photo=>({name:photo.name,url:URL.createObjectURL(photo.blob)}))??[];
    setPhotos(entries);
    return()=>{for(const photo of entries)URL.revokeObjectURL(photo.url);};
  },[result,maxPhotos]);
  useEffect(()=>()=>{sequence.current++;},[]);
  async function load(file?:File){
    const version=++sequence.current;
    setResult(null);setError("");setFileLabel("");setMaxRows(25);setMaxPhotos(8);setState("reading");
    try{
      const next=await (file?parseEstimate(file):sampleEstimate());
      if(version!==sequence.current)return;
      setResult(next);setFileLabel(file?.name??"Fictional sample roof claim");setState("loaded");
      // Do not send names, claim IDs, prices, geometry or even line items from a file.
      onResult({summary:"Requesting a roof measurement or editable sketch after reviewing an estimate file."});
    }catch(e){if(version===sequence.current){setError(e instanceof Error?e.message + (e instanceof EstimateFileError&&e.code==="schema"?" This archive layout is not supported. Try a supported XML file or the RoofDrafts sample.":""):"Could not open this estimate.");setState("ready");onResult({summary:""});}}
  }
  return <>
    <div className="rt-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(e.dataTransfer.files.length===1)void load(e.dataTransfer.files[0]);else setError("Drop one .ESX or .XML file at a time.");}}>
      <FileSearch size={29} aria-hidden/><h3>Open an estimate file</h3><p>Drop one supported .ESX or .XML file here, or browse. Some vendor archive layouts are not supported. Processing stays on this device.</p>
      <div className="rt-controls">
        <label className="rt-button rt-upload"><Upload size={17} aria-hidden/> Choose file<input aria-label="Choose .ESX or .XML file" type="file" accept=".esx,.xml" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void load(f);}} /></label>
        <button className="rt-button rt-outline" type="button" onClick={()=>void load()}>Load sample roof claim</button>
      </div>
    </div>
    {state==="reading"&&<p role="status">Reading file in this browser…</p>}
    {error&&<p className="rt-alert" role="alert">{error}</p>}
    {result&&<div className="rt-estimate-results">
      <p className="rt-kicker">LOCAL FILE VIEW</p><h3>{fileLabel}</h3>
      <div className="rt-output-grid">
        {([["RCV",result.totals.rcv],["Depreciation",result.totals.depreciation],["ACV",result.totals.acv],["Roof line items",result.totals.roofItems]] as const).map(([name,n])=><div className="rt-output" key={name}><span>{name}</span><strong>{name==="Roof line items"?n:cash(n)}</strong></div>)}
      </div>
      <p className="rt-muted">Totals reflect complete extracted line items when available. They are not a verified carrier estimate. Currency is not inferred.</p>
      <dl className="rt-meta">{([["Claim / project",result.metadata.claim],["Insured / project name",result.metadata.insured],["Date",result.metadata.date],["Price list",result.metadata.priceList],["Rooms / sections",result.rooms.join(", ")]] as const).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||"Not in file"}</dd></div>)}</dl>
      {result.facets.length>0&&<section aria-label="Extracted roof geometry">
        <h4>{result.facets.length} roof facets found</h4>
        {!result.lineItems.length&&<p className="rt-muted" role="status">Roof geometry only. No line items or claim pricing were found in this file.</p>}
        <div className="rt-table-wrap" tabIndex={0} aria-label="Roof facet measures"><table><caption>Extracted roof facets</caption><thead><tr><th scope="col">Facet</th><th scope="col">Sloped area (sq ft)</th><th scope="col">Plan area (sq ft)</th><th scope="col">Pitch as supplied</th></tr></thead><tbody>{result.facets.slice(0,maxRows).map((facet,i)=><tr key={i}><td>{facet.name}</td><td>{cash(facet.areaSqFt)}</td><td>{cash(facet.planAreaSqFt)}</td><td>{facet.pitch||"Not available"}</td></tr>)}</tbody></table></div>
        {maxRows<result.facets.length&&!result.lineItems.length&&<button className="rt-button rt-outline" type="button" onClick={()=>setMaxRows(n=>n+25)}>Show more facets</button>}
      </section>}
      {result.totals.roofItems===0&&<p className="rt-muted">No roof-coded items were recognized. That doesn’t establish that the estimate omits them.</p>}
      <div className="rt-controls">
        <button type="button" className="rt-button rt-outline" disabled={!result.lineItems.length} onClick={()=>download(new Blob([lineItemsCsv(result.lineItems)],{type:"text/csv;charset=utf-8"}),"RoofDrafts-Line-Items.csv")}><ArrowDownToLine size={17} aria-hidden/> Export line items CSV</button>
        <button type="button" className="rt-button rt-outline" disabled={!result.photos.length||exporting} onClick={async()=>{setExporting(true);try{download(await extractedPhotosZip(result.photos),"RoofDrafts-Extracted-Photos.zip");}catch{setError("Could not create the photo ZIP.");}finally{setExporting(false);}}}><FileArchive size={17} aria-hidden/>{exporting?"Creating ZIP…":"Download photos ZIP"}</button>
        <button type="button" className="rt-button rt-outline" disabled={exportingPdf} onClick={async()=>{setExportingPdf(true);try{const {brandedEstimatePdf}=await import("@/lib/roof-tool-export");download(await brandedEstimatePdf(result),"RoofDrafts-Estimate-Summary.pdf");}catch{setError("Could not create the summary PDF.");}finally{setExportingPdf(false);}}}><ArrowDownToLine size={17} aria-hidden/>{exportingPdf?"Creating PDF…":"Download branded PDF summary"}</button>
      </div>
      {result.lineItems.length>0&&<div className="rt-table-wrap" tabIndex={0} aria-label="Estimate line items, scroll to see more columns"><table><caption>Extracted line items ({result.lineItems.length})</caption><thead><tr>{["Room","Code","Description","Quantity","Unit price","RCV","Depreciation","ACV"].map(x=><th scope="col" key={x}>{x}</th>)}</tr></thead><tbody>{result.lineItems.slice(0,maxRows).map((line,i)=><tr key={i}><td>{line.room||"—"}</td><td>{[line.category,line.code].filter(Boolean).join(" / ")||"—"}</td><td>{line.description||"—"}</td><td>{line.quantity??"—"} {line.unit}</td><td>{cash(line.unitPrice)}</td><td>{cash(line.rcv)}</td><td>{cash(line.depreciation)}</td><td>{cash(line.acv)}</td></tr>)}</tbody></table></div>}
      {maxRows<result.lineItems.length&&<button type="button" className="rt-button rt-outline" onClick={()=>setMaxRows(n=>n+25)}>Show more items</button>}
      <h4><ImageIcon size={17} aria-hidden/> Embedded photos ({result.photos.length})</h4>
      <div className="rt-photos">{photos.map((photo,i)=><figure key={photo.url}><img src={photo.url} alt={`Extracted photo ${i+1}`} loading="lazy"/><figcaption>{photo.name}</figcaption></figure>)}</div>
      {maxPhotos<result.photos.length&&<button type="button" className="rt-button rt-outline" onClick={()=>setMaxPhotos(n=>n+8)}>Show more photos</button>}
    </div>}
  </>;
}

export function ToolFunnelLayout({slug}:{slug:RoofToolSlug}){
  const [address,setAddress]=useState(""),[notes,setNotes]=useState("");
  const [addressTouched,setAddressTouched]=useState(false),[notesTouched,setNotesTouched]=useState(false);
  const [reportType,setReportType]=useState<RoofReportType|null>(null);
  const [urgency,setUrgency]=useState<RoofLeadUrgency|null>(null);
  const [working,setWorking]=useState(false),[error,setError]=useState("");
  const [saved,setSaved]=useState<{address:string;type:RoofReportType}|null>(null);
  const inFlight=useRef(false);
  const onResult=({address:prefill,summary}:Result)=>{
    if(prefill!==undefined&&!addressTouched)setAddress(prefill);
    if(!notesTouched)setNotes(slug==="esx-xml-viewer"?"":summary);
  };
  const cta=(type:RoofReportType|null)=>{
    const q=new URLSearchParams({utm_source:"free_tools",utm_medium:"funnel",utm_campaign:slug});
    if(type)q.set("type",type);
    if(type!=="volume")q.set("order","1");
    return `${type==="volume"?"/order-multiple":"/"}?${q.toString()}`;
  };
  function carryAddress(value:string,type:RoofReportType){
    if(type==="volume")return;
    try{sessionStorage.setItem(ROOF_TOOL_ORDER_DRAFT,JSON.stringify({at:Date.now(),address:value}));}
    catch{/* The order form remains available without prefilling. */}
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!reportType||!urgency||inFlight.current)return;
    inFlight.current=true;setWorking(true);setError("");
    const form=new FormData(e.currentTarget);
    const phone=String(form.get("phone")??"").trim();
    const propertyAddress=address.trim();
    try{
      const response=await fetch("/api/leads",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        sourceTool:slug,propertyAddress,fullName:String(form.get("fullName")??"").trim(),email:String(form.get("email")??"").trim(),
        ...(phone?{phone}:{}),reportType,urgency,diagnosticSummary:notes.trim(),consent:form.get("consent")==="on",
      })});
      const body=await response.json() as RoofLeadResponse;
      if(!response.ok||!body.success){
        setError(response.status>=500?"We couldn’t confirm delivery of your request. You can continue directly to ordering below.":"Please check your contact details and confirm consent.");
        return;
      }
      setSaved({address:propertyAddress,type:reportType});
    }catch{setError("We couldn’t confirm delivery of your request. You can continue directly to ordering below.");}
    finally{inFlight.current=false;setWorking(false);}
  }
  return <div className="rt-funnel">
    <section className="rt-card rt-step"><header><span className="rt-step-num">1</span><div><h2>Use the free tool</h2><p>No email or login required.</p></div></header>
      {slug==="esx-xml-viewer"?<EstimateViewer onResult={onResult}/>:slug==="satellite-roof-calculator"?<SatelliteCalculator onResult={onResult}/>:slug==="roof-supplement-calculator"?<SupplementCalculator onResult={onResult}/>:slug==="roof-pitch-waste-calculator"?<PitchCalculator onResult={onResult}/>:<DepreciationCalculator onResult={onResult}/>}
    </section>
    <aside aria-label="Optional report request">
      <section className="rt-card rt-step"><header><span className="rt-step-num">2</span><div><h2>Scope your next report</h2><p>Optional. Choose the type and timing you need.</p></div></header>
        <fieldset className="rt-fieldset" disabled={working||!!saved}><legend>What do you need for your next property?</legend>{reports.map(([key,label])=><label className="rt-choice" key={key}><input type="radio" name="report" checked={reportType===key} onChange={()=>setReportType(key)}/><span>{label}</span></label>)}</fieldset>
        <fieldset className="rt-fieldset" disabled={working||!!saved}><legend>How soon do you need measurements?</legend>{urgencies.map(([key,label])=><label className="rt-choice" key={key}><input type="radio" name="urgency" checked={urgency===key} onChange={()=>setUrgency(key)}/><span>{label}</span></label>)}</fieldset>
        <p className="rt-muted">Timing is a request, not a confirmed delivery window.</p>
      </section>
      {reportType&&urgency&&<section className="rt-card rt-step"><header><span className="rt-step-num">3</span><div><h2>Request a verified report</h2><p>Requesting a report does not place an order or charge you.</p></div></header>
        {saved?<div className="rt-confirm" role="status"><Check size={24} aria-hidden/><h3>Request received</h3><p>{reports.find(([key])=>key===saved.type)?.[1]} · {saved.address}</p><Link className="rt-button" href={cta(saved.type)} onClick={()=>carryAddress(saved.address,saved.type)}>Continue to complete order <ArrowUpRight size={17} aria-hidden/></Link></div>:
        <form className="rt-lead-form" onSubmit={submit}>
          <label className="rt-field">Property address<input required name="propertyAddress" autoComplete="street-address" maxLength={240} value={address} onChange={e=>{setAddressTouched(true);setAddress(e.target.value);}}/></label>
          <label className="rt-field">Full name<input required name="fullName" autoComplete="name" minLength={2} maxLength={100}/></label>
          <label className="rt-field">Work email<input type="email" required name="email" autoComplete="email" maxLength={180}/></label>
          <label className="rt-field">Phone <span>(optional)</span><input type="tel" name="phone" autoComplete="tel" maxLength={30}/></label>
          <label className="rt-field">Notes <span>(optional)</span><textarea maxLength={500} name="notes" rows={3} value={notes} onChange={e=>{setNotesTouched(true);setNotes(e.target.value);}}/></label>
          <p className="rt-muted">Don’t include claim numbers, insured names, or estimate pricing. Your file and photos are not sent.</p>
          <label className="rt-consent"><input type="checkbox" name="consent" required/> Roofdrafts may contact me about this request.</label>
          <button type="submit" className="rt-button" disabled={working}>{working?"Submitting…":"Request your report"}</button>
          {error&&<p className="rt-alert" role="alert">{error}</p>}
          <Link className="rt-inline-link" href={cta(reportType)}>Go straight to ordering <ArrowUpRight size={16} aria-hidden/></Link>
        </form>}
      </section>}
    </aside>
  </div>;
}
