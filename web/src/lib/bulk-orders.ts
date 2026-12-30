import { getPrice } from "./pricing";

export const BULK_MAX_ROWS = 100;
export const BULK_MAX_BYTES = 256 * 1024;
export const BULK_DRAFT_KEY = "roofdrafts.bulk.v1";
export const BULK_PATH = "/order-multiple";
export const BULK_FORMATS = ["pdf", "esx", "xml"] as const;
export type BulkFormat = typeof BULK_FORMATS[number];
export type BulkRow = { address: string; city: string; state: string; zip: string; unit: string; format: string; notes: string };
export const EMPTY_BULK_ROW: BulkRow = {address:"",city:"",state:"",zip:"",unit:"",format:"pdf",notes:""};
const FIELDS = ["address","city","state","zip","unit","format","notes"] as const;
const REQUIRED = ["address","city","state","zip"] as const;
const STATES = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
export const BULK_FORMAT_LABEL = { pdf:"Residential PDF", esx:"PDF + editable ESX", xml:"PDF + XML" };

export function tryBulkRow(input: unknown): BulkRow | null {
  if (!input || typeof input !== "object") return null;
  const obj = input as Record<string, unknown>;
  if (!FIELDS.every(field => typeof obj[field] === "string" && (obj[field] as string).length <= 1500)) return null;
  return Object.fromEntries(FIELDS.map(field => [field, obj[field]])) as BulkRow;
}

export function checkBulkRows(rows: BulkRow[]) {
  const seen = new Map<string, number>();
  const errors: string[][] = rows.map(() => []);
  const normalized = rows.map((original, i) => {
    const row = {...original};
    for (const field of FIELDS) row[field] = row[field].trim();
    row.state = row.state.toUpperCase();
    row.format = row.format.toLowerCase() || "pdf";
    const {address,city,state,zip,unit,format,notes} = row;
    const e = errors[i];
    if (address.length < 4 || address.length > 160 || !/[0-9]/.test(address)) e.push("Enter a street address (4–160 characters).");
    if (!city || city.length > 80) e.push("Enter a city.");
    if (!STATES.has(state)) e.push("Use a two-letter US state or DC.");
    if (!/^\d{5}(?:-\d{4})?$/.test(zip)) e.push("Enter a 5-digit ZIP or ZIP+4.");
    if (unit.length > 48 || notes.length > 750) e.push("Shorten the unit or notes.");
    if ([address,city,state,zip,unit].some(v => /[\u0000-\u001f\u007f]/.test(v)) || /\u0000/.test(notes)) e.push("Remove control characters.");
    if (!BULK_FORMATS.includes(format as BulkFormat)) e.push("Choose PDF, ESX or XML. Commercial jobs are quoted separately.");
    if (address && city && state && zip) {
      const key = JSON.stringify([address,unit,city,state,zip.slice(0,5)].map(v => v.toLowerCase().replace(/[.,#]/g,"").replace(/\s+/g," ").trim()));
      const earlier = seen.get(key);
      if (earlier !== undefined) {
        e.push("Duplicate of property " + (earlier + 1) + ".");
        if (!errors[earlier].some(x=>x.startsWith("Duplicate "))) errors[earlier].push("Duplicate of property " + (i + 1) + ".");
      } else seen.set(key, i);
    }
    return row;
  });
  return {rows:normalized,errors,valid:rows.length>0 && rows.length<=BULK_MAX_ROWS && errors.every(e=>e.length===0),
    cents:normalized.reduce((sum,r)=>sum+getPrice(r.format==="pdf"?"residential":"3d-esx","standard"),0)};
}

/** Bounded comma-separated files, including quoted delimiters and CRLF. No network upload. */
export function parseBulkCsv(source: string): BulkRow[] {
  if (new TextEncoder().encode(source).length>BULK_MAX_BYTES) throw new Error("CSV must be 256 KB or smaller.");
  const csv=source.replace(/^\uFEFF/,"");
  const records:string[][]=[];
  let fields:string[]=[], value="", mode:"start"|"plain"|"quote"|"closed"="start";
  const cell=()=>{ fields.push(value); if(fields.length>FIELDS.length) throw new Error("Unexpected number of CSV columns."); value=""; mode="start"; };
  const line=()=>{
    cell();
    if(fields.some(v=>v.trim())) records.push(fields);
    if(records.length>BULK_MAX_ROWS+1) throw new Error("Use up to 100 properties per file.");
    fields=[];
  };
  for(let i=0;i<csv.length;i++){
    const c=csv[i];
    if(mode==="quote"){
      if(c==='"'){ if(csv[i+1]==='"'){value+='"';i++;}else mode="closed"; }
      else value+=c;
      continue;
    }
    if(c===","){cell();continue;}
    if(c==="\n"||c==="\r"){if(c==="\r"&&csv[i+1]==="\n")i++;line();continue;}
    if(c==='"'&&mode==="start"){mode="quote";continue;}
    if(c==='"'||mode==="closed")throw new Error("Check the quotes in CSV row "+(records.length+1)+".");
    value+=c;mode="plain";
  }
  if(mode==="quote")throw new Error("A quoted CSV field is not closed.");
  if(fields.length||value||mode!=="start")line();
  const header=records.shift()?.map(v=>v.trim().toLowerCase());
  if(!header||new Set(header).size!==header.length||header.some(v=>!FIELDS.includes(v as typeof FIELDS[number]))||!REQUIRED.every(v=>header.includes(v))) {
    throw new Error("CSV needs unique address, city, state and zip columns. Optional: unit, format, notes.");
  }
  if(!records.length)throw new Error("CSV has no property rows.");
  return records.map((record,i)=>{
    if(record.length!==header.length)throw new Error("CSV row "+(i+2)+" has the wrong number of columns.");
    const row={...EMPTY_BULK_ROW};
    header.forEach((key,j)=>{row[key as keyof BulkRow]=record[j];});
    return row;
  });
}

export function bulkAuthLink(kind: "signin" | "signup") {
  return "/auth/"+kind+"?callbackUrl="+encodeURIComponent(BULK_PATH);
}
