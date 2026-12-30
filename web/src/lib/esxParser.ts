/** Browser-only readers. This module performs no requests and persists nothing. */
import { Unzip, UnzipInflate } from "fflate";

export type EstimateLine = {
  room: string; category: string; code: string; description: string; quantity: number | null;
  unit: string; unitPrice: number | null; rcv: number | null; depreciation: number | null; acv: number | null;
};
export type EstimatePhoto = { name: string; blob: Blob };
export type EstimateResult = {
  metadata: { claim: string; insured: string; date: string; priceList: string };
  lineItems: EstimateLine[];
  totals: { rcv: number | null; depreciation: number | null; acv: number | null; roofItems: number };
  photos: EstimatePhoto[];
  rooms: string[];
  facets: { name: string; pitch: string; areaSqFt: number | null; planAreaSqFt: number | null }[];
};
export class EstimateFileError extends Error {
  readonly code: "format" | "limit" | "xml" | "schema";
  constructor(code: EstimateFileError["code"], message: string) { super(message); this.code=code; }
}
const MB = 1024 * 1024, maxFile = 32 * MB, maxXML = 2 * MB, maxImage = 5 * MB;
const fail = (code: EstimateFileError["code"], text: string): never => { throw new EstimateFileError(code,text); };
const normalized = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g,"");
const imageName = /\.(?:jpe?g|png)$/i;
const cleanName = (name: string) => (name.split("/").at(-1) ?? "").replace(/[^a-z0-9._ -]/gi,"_").slice(-100);
const key = (s: string) => normalized(s.split(":").at(-1) ?? s);
const fields = (value: unknown): Record<string,unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string,unknown> : {};
const elements = (value: unknown): unknown[] => Array.isArray(value) ? value : [value];
function val(node: unknown, names: string[]) {
  for (const name of names) {
    const row = Object.entries(fields(node)).find(([k]) => key(k) === normalized(name));
    if (typeof row?.[1] === "string" || typeof row?.[1] === "number") return String(row[1]).trim().slice(0,2000);
    if (typeof fields(row?.[1])["#text"] === "string") return String(fields(row?.[1])["#text"]).trim().slice(0,2000);
  }
  return "";
}
function num(s: string) {
  const n = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s) ? Number(s.replaceAll(",","")) : NaN;
  return Number.isFinite(n) && Math.abs(n) <= 1e10 ? n : null;
}
const blobOf = (a: Uint8Array, type: string) => new Blob([new Uint8Array(a).buffer],{type});

function unpack(bytes: Uint8Array) {
  const result: {name: string; data: Uint8Array}[] = [];
  let entries = 0, expanded = 0, xmlEntries = 0;
  // A streaming inflation limit applies to actual emitted bytes, not only ZIP headers.
  const reader = new Unzip(file => {
    if (++entries > 160) fail("limit","This archive contains too many files.");
    const name = file.name.replaceAll("\\","/");
    if (name.startsWith("/") || name.split("/").some(p=>p===".." || p.includes(":"))) fail("format","Unsupported archive paths.");
    const leaf = name.split("/").at(-1) ?? "";
    const isXml = /^(xactdoc|sketch)\.xml$/i.test(leaf);
    if (!isXml && !imageName.test(leaf)) return;
    if (isXml && ++xmlEntries > 1) fail("format","This archive contains conflicting estimate documents.");
    const max = isXml ? maxXML : maxImage;
    if (file.originalSize !== undefined && file.originalSize > max) fail("limit","An archive member is too large.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    file.ondata = (err,data,final) => {
      if (err) fail("format","Unable to read an archive member.");
      size += data.byteLength; expanded += data.byteLength;
      if (size > max || expanded > maxFile) fail("limit","The extracted files exceed the browser limit.");
      chunks.push(data.slice());
      if (!final) return;
      const buffer = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { buffer.set(chunk,offset); offset += chunk.byteLength; }
      result.push({name,data:buffer});
    };
    file.start();
  });
  reader.register(UnzipInflate);
  for (let i=0; i<bytes.length; i+=4096) reader.push(bytes.subarray(i,i+4096),i+4096>=bytes.length);
  return result;
}
function photoType(data: Uint8Array) {
  if (data.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i)=>v===data[i])) return "image/png";
  if (data.length >= 4 && data[0]===255 && data[1]===216 && data[2]===255) return "image/jpeg";
  return null;
}
export async function parseEstimate(file: Blob & {name?: string}): Promise<EstimateResult> {
  const name = file.name ?? "";
  if (!file.size || file.size > maxFile) fail("limit","Select a nonempty estimate no larger than 32 MB.");
  if (name && !/\.(xml|esx)$/i.test(name)) fail("format","Choose an .ESX or .XML file.");
  const bytes=new Uint8Array(await file.arrayBuffer());
  const zipped=/\.esx$/i.test(name) || (!name && bytes[0]===80 && bytes[1]===75);
  let archive: ReturnType<typeof unpack> = [];
  if (zipped) {
    if (bytes[0]!==80 || bytes[1]!==75 || bytes[2]!==3 || bytes[3]!==4) fail("format","This estimate does not use a supported ZIP container.");
    try { archive=unpack(bytes); }
    catch(error) { if(error instanceof EstimateFileError) throw error; fail("format","This estimate archive is corrupt or uses unsupported compression."); }
  }
  const xml = zipped ? archive.find(x=>/(?:^|\/)(xactdoc|sketch)\.xml$/i.test(x.name))?.data : bytes;
  if (!xml) throw new EstimateFileError("schema","No supported estimate document was found in this archive.");
  if (xml.byteLength>maxXML) fail("limit","The XML document exceeds 2 MB.");
  let input="";
  try { input=new TextDecoder("utf-8",{fatal:true}).decode(xml); }
  catch { fail("xml","Only UTF-8 estimate XML is supported."); }
  if (/<\s*!\s*(?:DOCTYPE|ENTITY)\b/i.test(input)) fail("xml","External declarations are not supported.");
  // Bound markup depth and tag count before handing data to the XML parser.
  let depth=0,count=0;
  for(const part of input.matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<\/?[\w:.-]+(?:[^>"']|"[^"]*"|'[^']*')*>/g)) {
    const token=part[0];
    if (token.startsWith("<!") || token.startsWith("<?")) continue;
    if (++count>16000) fail("limit","The estimate contains too many fields.");
    if (token.startsWith("</")) depth--;
    else if(!token.endsWith("/>") && ++depth>50) fail("limit","The XML structure is too deeply nested.");
  }
  const {XMLParser,XMLValidator}=await import("fast-xml-parser");
  if(XMLValidator.validate(input)!==true) fail("xml","The XML document is not well-formed.");
  let tree: Record<string,unknown>;
  try { tree=fields(new XMLParser({ignoreAttributes:false,processEntities:false,parseTagValue:false,parseAttributeValue:false}).parse(input)); }
  catch { throw new EstimateFileError("xml","The XML document could not be read."); }
  const root = Object.entries(tree).find(([k])=>["xactdoc","roofmeasurementreport","applicadexport"].includes(key(k)));
  if (!root) throw new EstimateFileError("schema","This XML layout is not supported. Try a supported estimate or the synthetic sample.");
  const rooms=new Set<string>(),lineItems: EstimateLine[]=[];
  const facets: EstimateResult["facets"]=[];
  const metadata={claim:"",insured:"",date:"",priceList:""};
  if (key(root[0])==="applicadexport") {
    const child = (node:unknown, name:string) => {
      const found = Object.entries(fields(node)).find(([k])=>!k.startsWith("@_") && key(k)===name);
      return found ? elements(found[1]) : [];
    };
    for (const structure of child(root[1],"structures")) for (const roof of child(structure,"roof"))
      for(const section of child(roof,"faces")) for(const face of child(section,"face"))
        for(const polygon of child(face,"polygon")) {
          if (val(polygon,["type"]).toLowerCase()!=="roof" || val(polygon,["sizeuom"]).toLowerCase()!=="sf") continue;
          const area = num(val(polygon,["size"]));
          if (area===null || area<=0) continue;
          const slope = val(polygon,["pitchuom"]).toLowerCase()==="slope" ? num(val(polygon,["pitch"])) : null;
          facets.push({name:"Facet "+(facets.length+1),areaSqFt:area,planAreaSqFt:null,pitch:slope===null||slope<0?"":slope+"/12"});
        }
    if (!facets.length) fail("schema","No roof facets in square feet were found in this XML.");
    return {metadata,rooms:[],facets,lineItems,photos:[],totals:{rcv:null,depreciation:null,acv:null,roofItems:0}};
  }
  const walk=(node:unknown, room:string, tag:string)=>{
    const leaf = val(node,["name","description","id"]);
    if (["room","facet","roofface","roof"].includes(tag)) {
      room=leaf || (tag==="roof" ? "Roof" : "");
      if(room) rooms.add(room);
      if(tag==="facet"||tag==="roofface") facets.push({name:leaf||"Facet "+(facets.length+1),pitch:val(node,["pitch"]),areaSqFt:num(val(node,["surfaceAreaSqFt","area"])),planAreaSqFt:num(val(node,["planAreaSqFt","plan_area"]))});
    }
    metadata.claim ||= val(node,["claimNumber","claimNo","claimID","reportId"]);
    metadata.insured ||= val(node,["insuredName","projectName","insured"]);
    metadata.date ||= val(node,["date","claimDate","generatedAt"]);
    metadata.priceList ||= val(node,["priceList","priceListCode"]);
    if (["lineitem","estimatelineitem","item"].includes(tag)){
      const item:EstimateLine={room,category:val(node,["category","cat"]),code:val(node,["selector","code","sel"]),
        description:val(node,["description","desc"]),quantity:num(val(node,["quantity","qty"])),unit:val(node,["unit","uom"]),
        unitPrice:num(val(node,["unitPrice","unitCost"])),rcv:num(val(node,["rcv","replacementCostValue"])),
        depreciation:num(val(node,["depreciation","depr"])),acv:num(val(node,["acv","actualCashValue"]))};
      if(item.description||item.code) lineItems.push(item);
    }
    for(const [k,v] of Object.entries(fields(node))) if(!k.startsWith("@_")) for(const child of elements(v)) if(child && typeof child==="object") walk(child,room,key(k));
  };
  walk(root[1],"",key(root[0]));
  if(!lineItems.length && !rooms.size && !facets.length) fail("schema","No supported line items or roof geometry were found.");
  const sum=(k:"rcv"|"depreciation"|"acv")=>lineItems.length && lineItems.every(row=>row[k]!==null) ? Math.round(lineItems.reduce((n,row)=>n+(row[k]??0),0)*100)/100 : null;
  const photos:EstimatePhoto[]=[];
  for(const entry of archive){
    if(!imageName.test(entry.name)) continue;
    const type=photoType(entry.data);
    const name=cleanName(entry.name);
    if(type && name && (type==="image/png" ? /\.png$/i : /\.jpe?g$/i).test(name)) photos.push({name,blob:blobOf(entry.data,type)});
  }
  return {metadata,rooms:[...rooms],facets,lineItems,photos,totals:{rcv:sum("rcv"),depreciation:sum("depreciation"),acv:sum("acv"),
    roofItems:lineItems.filter(x=>/^(?:RFG|ROOF)/i.test(x.category)||/roof/i.test(x.room)).length}};
}
export function lineItemsCsv(items: EstimateLine[]) {
  const keys=["room","category","code","description","quantity","unit","unitPrice","rcv","depreciation","acv"] as const;
  const cell=(v:string|number|null)=>{
    let s=String(v??"");
    if (typeof v==="string" && (/^[\s\uFEFF]*[=+@-]/u.test(s) || /^[\t\r\n]/u.test(s))) s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  return [keys.join(","),...items.map(item=>keys.map(k=>cell(item[k])).join(","))].join("\r\n")+"\r\n";
}
export async function extractedPhotosZip(photos: EstimatePhoto[]): Promise<Blob>{
  const {default:JSZip}=await import("jszip");
  const archive=new JSZip();
  const used=new Set<string>();
  archive.file("RoofDrafts-README.txt","Exported with RoofDrafts\nhttps://roofdrafts.com\n\nOriginal photo files are included unchanged. This export does not verify the source estimate.\n");
  for(const photo of photos){
    const safe=cleanName(photo.name);
    if(!safe||!imageName.test(safe)) continue;
    let name=safe, index=1;
    while(used.has(name.toLowerCase())) name=(++index)+"-"+safe;
    used.add(name.toLowerCase());
    archive.file(name,await photo.blob.arrayBuffer());
  }
  return blobOf(await archive.generateAsync({type:"uint8array"}),"application/zip");
}
export async function sampleEstimate(): Promise<EstimateResult>{
  const {default:JSZip}=await import("jszip");
  const archive=new JSZip();
  archive.file("XACTDOC.XML",'<XACTDOC><PROJECT claimNumber="SAMPLE-001" insuredName="Fictional sample" date="2026-01-15" priceList="DEMO"><ROOM name="Main roof"><LINEITEM category="RFG" selector="SHINGLE" description="Architectural shingles" quantity="20" unit="SQ" unitPrice="200" rcv="4000" depreciation="800" acv="3200"/><LINEITEM category="RFG" selector="DRIP" description="Metal drip edge" quantity="110" unit="LF" unitPrice="2" rcv="220" depreciation="44" acv="176"/></ROOM></PROJECT></XACTDOC>');
  archive.file("photos/sample.png",Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII="),x=>x.charCodeAt(0)));
  return parseEstimate(blobOf(await archive.generateAsync({type:"uint8array"}),"application/zip"));
}
