import type {EstimateResult} from "./esxParser";
const plain=(s:string,n=85)=>s.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[\u0000-\u001f\u007f-\uffff]/g," ").replace(/\s+/g," ").trim().slice(0,n);
const money=(n:number|null)=>n===null?"Not available":new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);

/** Browser-only presentation copy. The source archive and photos are not modified. */
export async function brandedEstimatePdf(result:EstimateResult):Promise<Blob>{
  const {PDFDocument,StandardFonts,rgb}=await import("pdf-lib");
  const pdf=await PDFDocument.create();
  pdf.setTitle("RoofDrafts | Estimate Viewer Summary");
  pdf.setAuthor("Exported with RoofDrafts");
  pdf.setSubject("Browser-generated copy of user-supplied estimate fields");
  const regular=await pdf.embedFont(StandardFonts.Helvetica);
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const navy=rgb(0.059,0.09,0.165), muted=rgb(0.31,0.36,0.43), accent=rgb(0.75,0.30,0.14),white=rgb(1,1,1);
  const geometryOnly=!result.lineItems.length&&result.facets.length>0;
  const cap=150,rows=geometryOnly?result.facets.slice(0,cap).map(facet=>({description:facet.name,category:"",code:"",quantity:facet.areaSqFt,unit:"sf",rcv:facet.planAreaSqFt})):result.lineItems.slice(0,cap);
  const chunks=rows.length?Array.from({length:Math.ceil(rows.length/26)},(_,i)=>rows.slice(i*26,(i+1)*26)):[[]];
  chunks.forEach((chunk,i)=>{
    const page=pdf.addPage([612,792]);
    const line=(text:string,y:number,options:{x?:number;size?:number;head?:boolean;color?:typeof navy}={})=>page.drawText(text,{x:options.x??38,y,font:options.head?bold:regular,size:options.size??10,color:options.color??navy});
    page.drawRectangle({x:0,y:692,width:612,height:100,color:navy});
    page.drawRectangle({x:37,y:747,width:5,height:24,color:accent});
    line("RoofDrafts",752,{x:52,size:20,head:true,color:white});
    line("Estimate viewer summary",718,{size:15,head:true,color:white});
    line("Exported with RoofDrafts from user-supplied data. Not a verified measurement report.",669,{size:9,color:muted});
    line(geometryOnly?"Roof geometry only. No claim pricing was found.":`RCV ${money(result.totals.rcv)}    |    Depreciation ${money(result.totals.depreciation)}    |    ACV ${money(result.totals.acv)}`,646,{head:true});
    line(geometryOnly?`Extracted roof facets: ${result.facets.length}`:`Extracted line items: ${result.lineItems.length}   |   Roof-coded: ${result.totals.roofItems}   |   Currency not inferred`,626,{size:9,color:muted});
    if((geometryOnly?result.facets.length:result.lineItems.length)>cap)line(geometryOnly?`Showing the first ${cap} facets.`:`Showing the first ${cap} items. Export CSV for all extracted items.`,609,{size:9,color:muted});
    page.drawRectangle({x:38,y:575,width:536,height:21,color:rgb(0.93,0.95,0.97)});
    line(geometryOnly?"FACET":"DESCRIPTION / CODE",582,{x:47,size:8,head:true});line(geometryOnly?"SLOPED AREA":"QUANTITY",582,{x:376,size:8,head:true});
    line(geometryOnly?"PLAN AREA (SF)":"RCV",582,{x:493,size:8,head:true});
    chunk.forEach((row,j)=>{
      const y=558-j*18;
      const text=plain(row.description||[row.category,row.code].filter(Boolean).join(" ")||"Estimate item",60)||"Estimate item";
      line(text,y,{x:47,size:8});
      line(plain(`${row.quantity??"-"} ${row.unit??""}`,19).trim(),y,{x:376,size:8});
      line(money(row.rcv),y,{x:493,size:8});
      page.drawLine({start:{x:39,y:y-5},end:{x:573,y:y-5},thickness:.3,color:rgb(.83,.87,.9)});
    });
    if(!chunk.length)line("No supported line items found in this document.",555,{x:47,size:9});
    page.drawLine({start:{x:38,y:63},end:{x:574,y:63},thickness:.5,color:rgb(.78,.82,.85)});
    line("roofdrafts.com/tools",42,{size:9,head:true,color:accent});line(`Page ${i+1} of ${chunks.length}`,42,{x:509,size:9,color:muted});
  });
  const bytes=await pdf.save();
  const body=new ArrayBuffer(bytes.byteLength);new Uint8Array(body).set(bytes);
  return new Blob([body],{type:"application/pdf"});
}
