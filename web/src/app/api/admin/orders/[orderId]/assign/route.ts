import { NextRequest, NextResponse } from "next/server";
import { getSessionWithRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { lockOrder } from "@/lib/report-revisions";
import { writeAudit, ipFromHeaders } from "@/lib/audit";

/** PATCH /api/admin/orders/:orderId/assign  body: { estimatorId | null } — assign/reassign work. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const session = await getSessionWithRole("ADMIN");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { orderId } = await params;
  const input=await req.json().catch(()=>null);
  if (!input || typeof input!=="object" || Array.isArray(input) ||
      Object.keys(input).length!==1 || (!("estimatorId" in input)&&!("reviewerId" in input))) {
    return NextResponse.json({error:"Choose one assignment."},{status:400});
  }
  const reviewer="reviewerId" in input;
  const id=reviewer?input.reviewerId:input.estimatorId;
  if(id!==null && (typeof id!=="string" || !id))return NextResponse.json({error:"Invalid assignment."},{status:400});
  const result=await prisma.$transaction(async tx=>{
    const order=await lockOrder(tx,orderId);
    if(!order)return {status:404,error:"Order not found."};
    if(["DELIVERED","CANCELLED"].includes(order.status))return {status:409,error:"Order is closed."};
    if(!reviewer && order.status==="QA_REVIEW")return {status:409,error:"Return to modeling before reassigning draft."};
    if(id){
      const target=await tx.user.findUnique({where:{id},select:{role:true}});
      if(!target || (reviewer ? target.role!=="QC_REVIEWER" : !["ESTIMATOR","VENDOR","ADMIN"].includes(target.role)))return {status:422,error:"Invalid assignee role."};
      if(reviewer && (order.assignedEstimatorId===id || order.roofModel?.verifiedById===id))return {status:422,error:"QC must be independent."};
      if(!reviewer && order.assignedReviewerId===id)return {status:422,error:"Drafter and QC must be independent."};
    }
    const updated=await tx.order.update({where:{id:orderId},data:{
       ...(reviewer?{assignedReviewerId:id}:{assignedEstimatorId:id,claimedAt:id?new Date():null,status:id&&order.status==="PENDING"?"MODELING":undefined}),
       qcApprovedById:null,qcApprovedAt:null,qcApprovedModelAt:null,
    },select:{id:true,assignedEstimatorId:true,assignedReviewerId:true,status:true}});
    await writeAudit({actorId:session.user.id,actorEmail:session.user.email,action:reviewer?"order.assign_qc":"order.assign",
      targetType:"order",targetId:orderId,meta:{assignee:id},ip:ipFromHeaders(req.headers)},tx);
    return {status:200,updated};
  });
  if(result.status!==200)return NextResponse.json({error:result.error},{status:result.status});
  const updated=result.updated;
  return NextResponse.json({ ok: true, order: updated });
}
