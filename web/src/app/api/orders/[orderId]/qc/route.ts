import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { lockOrder, hasBlockedSource, ReportRevisionError } from "@/lib/report-revisions";
import { canReview } from "@/lib/work-access";
import { writeAudit, ipFromHeaders } from "@/lib/audit";

export async function POST(req: NextRequest,{params}:{params:Promise<{orderId:string}>}){
 const session=await auth();
 if(!session?.user || session.user.role!=="QC_REVIEWER")return NextResponse.json({error:"Forbidden"},{status:403});
 const {orderId}=await params;
 const body=await req.json().catch(()=>null);
 if(!body || !["approve","reject"].includes(body.decision) || typeof body.modelUpdatedAt!=="string" || typeof body.notes!=="string" || !body.notes.trim() || body.notes.length>4000)
   return NextResponse.json({error:"Decision, model revision and review notes required"},{status:400});
 try{
  const order=await prisma.$transaction(async tx=>{
   const current=await lockOrder(tx,orderId);
   if(!current || !canReview(session.user,current))throw new ReportRevisionError("Forbidden",403);
   const model=current.roofModel;
   if(!model || model.updatedAt.toISOString()!==body.modelUpdatedAt)throw new ReportRevisionError("Stale model",409);
   if(model.verifiedById===session.user.id || !model.verifiedById || !model.verifiedAt || hasBlockedSource(model) || model.aiDrafted || !current.deliverables.some(f=>f.url))
     throw new ReportRevisionError("Verified independent draft and PDF required",422);
   if(current.qcApprovedAt)throw new ReportRevisionError("Review already approved",409);
   const approved=body.decision==="approve";
   const updated=await tx.order.update({where:{id:orderId},data:approved?
     {qcApprovedById:session.user.id,qcApprovedAt:new Date(),qcApprovedModelAt:model.updatedAt}:
     {status:"MODELING",qcApprovedById:null,qcApprovedAt:null,qcApprovedModelAt:null}});
   await writeAudit({actorId:session.user.id,actorEmail:session.user.email,action:approved?"qc.approved":"qc.rejected",
     targetType:"order",targetId:orderId,meta:{modelUpdatedAt:body.modelUpdatedAt,notes:body.notes},ip:ipFromHeaders(req.headers)},tx);
   return {id:updated.id,status:updated.status,qcApprovedAt:updated.qcApprovedAt,delivery:false};
  });
  return NextResponse.json(order);
 }catch(e){if(e instanceof ReportRevisionError)return NextResponse.json({error:e.message},{status:e.status});return NextResponse.json({error:"Review not saved"},{status:500});}
}
