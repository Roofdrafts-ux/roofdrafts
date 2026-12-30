import type { OrderStatus } from "@/generated/prisma/enums";
export const CLIENT_STEPS = [
  {status:"PENDING", label:"Received"},
  {status:"MODELING", label:"In production"},
  {status:"QA_REVIEW", label:"Quality review"},
  {status:"DELIVERED", label:"Delivered"},
] as const;
export const CLIENT_PROGRESS:Record<OrderStatus,string> = {
  PENDING: "We have your order. Production has not started yet.",
  MODELING: "The roof is being drafted and measured.",
  QA_REVIEW: "The measurements are being checked before delivery.",
  DELIVERED: "Your PDF and any editable sketch are tracked separately below.",
  REVISION_REQUESTED: "A revision has been requested. Check back for an update.",
  ON_HOLD: "Work is paused. Contact support if you need an update.",
  CANCELLED: "This order will not proceed.",
};
export const CLIENT_OPEN:OrderStatus[]=["PENDING","MODELING","QA_REVIEW","REVISION_REQUESTED","ON_HOLD"];
export const CLIENT_REPORT_LABEL:Record<string,string>={residential:"Residential",commercial:"Commercial","3d-esx":"PDF + editable sketch"};
export const CLIENT_FRIENDLY:Partial<Record<OrderStatus,string>>={MODELING:"In production",QA_REVIEW:"Quality review"};
export function clientDate(date:Date){
  return new Date(date).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"});
}

export function clientDateTime(date:Date){
  return new Intl.DateTimeFormat("en-US",{
    month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",
    timeZone:"America/Chicago",timeZoneName:"short",
  }).format(date);
}
