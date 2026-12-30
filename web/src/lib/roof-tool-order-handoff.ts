export const ROOF_TOOL_ORDER_DRAFT="roofdrafts-tools.order.v1";
export const MAX_HANDOFF_MS=10*60*1000;
export function toolOrderType(type:string|null){
  if(type==="residential_pdf")return "residential";
  if(type==="commercial")return "commercial";
  if(type==="pdf_plus_sketch")return "threeD";
  return null;
}
export function readToolOrderDraft(raw:string|null,now:number){
  if(!raw)return null;
  try{
    const value=JSON.parse(raw) as {at?:unknown;address?:unknown};
    if(typeof value.at!=="number"||!Number.isSafeInteger(value.at)||now<value.at||now-value.at>=MAX_HANDOFF_MS||
       typeof value.address!=="string"||value.address.length>240||/[\u0000-\u001f\u007f]/.test(value.address))return null;
    const [street,...city]=value.address.split(",");
    if(street.trim().length<5)return null;
    return {address:street.trim(),city:city.join(",").trim()};
  }catch{return null;}
}
