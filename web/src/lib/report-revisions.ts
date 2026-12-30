import "server-only";
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import type { Prisma, Order, RoofModel } from "@/generated/prisma/client";
import { validatedRoof } from "@/lib/validated-roof";
import { buildReportData, generateArtifact } from "@/lib/deliverables";

export const REPORT_TEMPLATE_VERSION = "roofdrafts-measurement-pdf-v1";
export const GEOMETRY_SCHEMA_VERSION = "roof-model-v1-feet";
export const reportRevisionMetadata = {number:true,origin:true,deliveredAt:true,capturedAt:true,pdfSha256:true} as const;
export const HOLD_SOURCE_MESSAGE = "The working model uses mock or unauthorized source data. Start a new authorized manual draft before delivery.";
export class ReportRevisionError extends Error {
  constructor(message:string,readonly status=409){super(message);}
}

export function hashBytes(data:Uint8Array|string):string {
  return createHash("sha256").update(data).digest("hex");
}
export function canonicalJson(value:unknown):string {
  if(Array.isArray(value))return "["+value.map(canonicalJson).join(",")+"]";
  if(value!==null&&typeof value==="object"){
    return "{"+Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0)
      .map(([key,child])=>JSON.stringify(key)+":"+canonicalJson(child)).join(",")+"}";
  }
  return JSON.stringify(value);
}

export function hasBlockedSource(roof:Pick<RoofModel,"isMock"|"source"|"aiDrafted">):boolean {
  return roof.isMock || roof.aiDrafted || roof.source==="mock" || roof.source==="google-solar";
}

export async function lockOrder(tx:Prisma.TransactionClient,id:string){
  // The order row is the serialization point used by all draft/write transitions.
  await tx.$queryRaw`SELECT id FROM "orders" WHERE id=${id} FOR UPDATE`;
  return tx.order.findUnique({where:{id},include:{roofModel:true,deliverables:{where:{type:"PDF"},select:{url:true,storageKey:true}}}});
}

type LockedOrder=NonNullable<Awaited<ReturnType<typeof lockOrder>>>;
type Actor={id:string;email?:string|null};
type Origin="DELIVERY"|"RETROSPECTIVE"|"LEGACY_ORIGINAL_ATTESTED";

function requireSnapshotGeometry(roof:RoofModel|null):asserts roof is RoofModel {
  if(!roof||!roof.modelData||hasBlockedSource(roof))throw new ReportRevisionError(HOLD_SOURCE_MESSAGE,422);
}

async function makeRevision(
  tx:Prisma.TransactionClient,order:LockedOrder,actor:Actor,origin:Origin,
  options:{original?:Uint8Array;attestation?:string;ip?:string|null}={}
){
  const roof=order.roofModel;
  if(roof&&hasBlockedSource(roof))throw new ReportRevisionError(HOLD_SOURCE_MESSAGE,422);
  if(origin!=="LEGACY_ORIGINAL_ATTESTED")requireSnapshotGeometry(roof);
  const capturedAt=new Date();
  const deliveredAt=origin==="DELIVERY"?capturedAt:order.deliveredAt;
  if(origin==="DELIVERY"&&(!roof?.verifiedById||!roof.verifiedAt||roof.verifiedById===actor.id))
    throw new ReportRevisionError("Independent reviewer approval is required for delivery.",422);
  if(origin==="DELIVERY"){
    requireSnapshotGeometry(roof);
    const evidence=roof.sourceEvidence;
    if(!evidence||typeof evidence!=="object"||Array.isArray(evidence)||evidence.authorized!==true||roof.source!=="manual-authorized"){
      throw new ReportRevisionError("Save a reviewed model with documented authorized source evidence before delivery.",422);
    }
    const geometry=validatedRoof(roof.modelData);
    if(!geometry||Math.abs(geometry.roof.totalArea-roof.totalSqFt)>1e-6||Math.abs(geometry.roof.squares-roof.squares)>1e-6||
        geometry.roof.predominantPitch!==roof.predominantPitch||
        canonicalJson(geometry.roof.facets.map(({id,pitch,area,planArea})=>({id,pitch,area,planArea})))!==canonicalJson(roof.pitchData)||
        (["ridge","hip","valley","rake","eave"] as const).some(k=>Math.abs(geometry.roof.byType[k]-roof[`${k}Ft`])>1e-6)){
      throw new ReportRevisionError("Working geometry and stored measurements differ. Re-save before QA.",422);
    }
  }
  const last=await tx.reportRevision.findFirst({where:{orderId:order.id},orderBy:{number:"desc"},select:{number:true}});
  const number=(last?.number??0)+1;
  const report=roof?buildReportData(order,roof,capturedAt):null;
  if(report){report.revisionNumber=number;if(origin==="RETROSPECTIVE")report.reportNotice="RETROSPECTIVE";}
  const modelData=(roof?.modelData??{unavailable:true,reason:"Historical geometry was not recoverable"}) as Prisma.InputJsonValue;
  const snapshot=report??{displayId:order.displayId,address:order.address,reportType:order.reportType,unavailable:true,reason:"Original report data was not recoverable",revisionNumber:number};
  let bytes:Uint8Array;
  if(options.original){
    bytes=options.original;
    if(bytes.length>20_000_000)throw new ReportRevisionError("Historical PDF exceeds archive limit.",413);
    try{const parsed=await PDFDocument.load(bytes);if(!parsed.getPageCount())throw Error("Empty PDF");}
    catch{throw new ReportRevisionError("Provide a readable original PDF.",422);}
  }else{
    try{
      if(!report)throw Error("Missing historical report data");
      const artifact=await generateArtifact("PDF",report);
      if(artifact.isMock||artifact.mimeType!=="application/pdf")throw Error("Invalid PDF");
      bytes=artifact.bytes;
      if(bytes.length>20_000_000||!Buffer.from(bytes.subarray(0,5)).equals(Buffer.from("%PDF-")))throw Error("Invalid PDF");
    }catch{throw new ReportRevisionError("PDF generation failed. The order was not delivered or changed.",500);}
  }
  const revision=await tx.reportRevision.create({data:{
    orderId:order.id,number,
    reportData:snapshot as unknown as Prisma.InputJsonValue,modelData,
    geometrySha256:hashBytes(canonicalJson(modelData)),pdf:new Uint8Array(bytes),pdfSha256:hashBytes(bytes),
    geometrySchemaVersion:roof?.modelData?GEOMETRY_SCHEMA_VERSION:"historical-unavailable",
    templateVersion:origin==="LEGACY_ORIGINAL_ATTESTED"?"historical-original-template-unknown":REPORT_TEMPLATE_VERSION,
    provenance:{source:roof?.source??"historical-unrecorded",isMock:roof?.isMock??null,aiDrafted:roof?.aiDrafted??null,
      modelUpdatedAt:roof?.updatedAt.toISOString()??null,sourceEvidence:roof?.sourceEvidence??null,sourceAuthorization:roof?.sourceEvidence?"staff-attested; independent reviewer required":"historical source not recorded",
      ...(options.attestation?{originalArtifactAttestation:options.attestation}:{}),
      historicalGeometryIsRetrospective:origin!=="DELIVERY"},
    verifiedById:roof?.verifiedById??null,verifiedAt:roof?.verifiedAt??null,
    deliveredById:origin==="DELIVERY"?actor.id:null,capturedById:actor.id,
    approvalStatus:origin==="DELIVERY"?"APPROVED":"HISTORICAL_UNVERIFIED",
    origin,deliveredAt,capturedAt,
  },select:{id:true,number:true,pdfSha256:true,geometrySha256:true,deliveredAt:true,origin:true}});
  await tx.auditLog.create({data:{
    actorId:actor.id,actorEmail:actor.email??null,action:origin==="DELIVERY"?"report.revision.delivered":"report.revision.historical_capture",
    targetType:"order",targetId:order.id,ip:options.ip??null,
    meta:{revisionId:revision.id,number:revision.number,origin,pdfSha256:revision.pdfSha256,geometrySha256:revision.geometrySha256},
  }});
  return revision;
}

export async function deliverRevision(tx:Prisma.TransactionClient,order:LockedOrder,actor:Actor,ip?:string|null){
  return makeRevision(tx,order,actor,"DELIVERY",{ip});
}
export async function archiveBeforeCorrection(tx:Prisma.TransactionClient,order:LockedOrder,actor:Actor,ip?:string|null){
  if(order.status!=="DELIVERED")throw new ReportRevisionError("Only delivered reports can be archived for correction.");
  const existing=await tx.reportRevision.findFirst({where:{orderId:order.id},select:{id:true}});
  if(existing)return;
  // Never fetch an arbitrary storage URL. Preserve a known external PDF through
  // the staff archive endpoint rather than silently generating a substitute.
  const expected=`/api/orders/${order.id}/deliverables/pdf`;
  if(order.deliverables.some(d=>d.storageKey||d.url&&d.url!==expected)){
    throw new ReportRevisionError("An original external PDF is recorded. Ask staff to archive the authorized original before correction.");
  }
  await makeRevision(tx,order,actor,"RETROSPECTIVE",{ip});
}
export async function archiveOriginal(tx:Prisma.TransactionClient,order:LockedOrder,actor:Actor,bytes:Uint8Array,attestation:string,ip?:string|null){
  if(order.status!=="DELIVERED")throw new ReportRevisionError("Only delivered historical reports can be archived.");
  if(await tx.reportRevision.findFirst({where:{orderId:order.id},select:{id:true}}))throw new ReportRevisionError("A permanent revision already exists.");
  return makeRevision(tx,order,actor,"LEGACY_ORIGINAL_ATTESTED",{original:bytes,attestation,ip});
}

export function reportFilename(order:Pick<Order,"displayId">,number:number,origin:string){
  const safe=order.displayId.replace(/[^a-zA-Z0-9._-]/g,"_");
  const suffix=origin==="RETROSPECTIVE"?"-RETROSPECTIVE":origin==="LEGACY_ORIGINAL_ATTESTED"?"-ARCHIVED-ORIGINAL":"";
  return `${safe}-R${number}${suffix}.pdf`;
}
