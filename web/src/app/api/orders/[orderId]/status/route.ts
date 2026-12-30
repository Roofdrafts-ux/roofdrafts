import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canDraft, canEdit, commercialDeliveryEnabled } from "@/lib/work-access";
import { prisma } from "@/lib/prisma";
import { lockOrder, deliverRevision, archiveBeforeCorrection, hasBlockedSource, ReportRevisionError } from "@/lib/report-revisions";
import { validateTransition } from "@/lib/order-status";
import { notifyForOrder } from "@/lib/notify";
import { writeAudit, ipFromHeaders } from "@/lib/audit";
import type { OrderStatus } from "@/generated/prisma/enums";

const VALID: OrderStatus[] = [
  "PENDING", "MODELING", "QA_REVIEW", "DELIVERED",
  "REVISION_REQUESTED", "ON_HOLD", "CANCELLED",
];

/** PATCH /api/orders/:orderId/status — estimator advances order status. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const session = await auth();
  if (!session?.user || !canDraft(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { orderId } = await params;
  const body = await req.json().catch(() => null);
  const next = body?.status as OrderStatus | undefined;

  if (!next || !VALID.includes(next)) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }

  let result;
  try{
    result=await prisma.$transaction(async tx=>{
      const order=await lockOrder(tx,orderId);
      if(!order)throw new ReportRevisionError("Order not found.",404);
      if(!canEdit(session.user,order))throw new ReportRevisionError("Forbidden",403);
      if(session.user.role!=="ADMIN" && (order.status==="QA_REVIEW" || next==="CANCELLED" || next==="DELIVERED" || (session.user.role==="VENDOR" && next!=="QA_REVIEW" && next!=="MODELING")))throw new ReportRevisionError("Forbidden",403);
      if(next==="DELIVERED" && !commercialDeliveryEnabled())throw new ReportRevisionError("Commercial delivery disabled.",423);
      if(next==="DELIVERED" && (!order.qcApprovedAt || !order.qcApprovedById || order.qcApprovedById!==order.assignedReviewerId || order.qcApprovedModelAt?.getTime()!==order.roofModel?.updatedAt.getTime()))throw new ReportRevisionError("Independent QC required.",422);
      const check=validateTransition(order.status,next,{
        hasModel:!!order.roofModel,
        hasPdf:order.deliverables.some(file=>!!file.url),
        isMock:order.roofModel?.isMock??false,
        aiDrafted:order.roofModel?.aiDrafted??false,
      });
      if(!check.ok)throw new ReportRevisionError(check.error??"Invalid state transition.",422);
      if((next==="QA_REVIEW"||next==="DELIVERED")&&order.roofModel&&hasBlockedSource(order.roofModel)){
        throw new ReportRevisionError("Mock, unverified or unauthorized source geometry cannot advance.",422);
      }
      const actor={id:session.user.id,email:session.user.email};
      const ip=ipFromHeaders(req.headers);
      let deliveredAt=order.deliveredAt;
      if(next==="DELIVERED"){
        const revision=await deliverRevision(tx,order,actor,ip);
        deliveredAt=revision.deliveredAt;
      }
      if(order.status==="DELIVERED"&&next==="REVISION_REQUESTED")await archiveBeforeCorrection(tx,order,actor,ip);
      const updated=await tx.order.update({where:{id:orderId},data:{status:next,deliveredAt,...(next==="DELIVERED"?{}:{qcApprovedAt:null,qcApprovedById:null,qcApprovedModelAt:null})}});
      await writeAudit({
        actorId:session.user.id,actorEmail:session.user.email,action:"order.status.update",
        targetType:"order",targetId:orderId,meta:{from:order.status,to:next,displayId:order.displayId},ip,
      },tx);
      return {updated};
    },{timeout:20000});
  }catch(error){
    if(error instanceof ReportRevisionError)return NextResponse.json({error:error.message},{status:error.status});
    return NextResponse.json({error:"Could not advance the order. No delivery was committed."},{status:500});
  }
  const {updated}=result;

  // Lifecycle emails (best-effort).
  const EVENT: Partial<Record<typeof next, "in_production" | "delivered" | "revision_requested">> = {
    MODELING: "in_production",
    DELIVERED: "delivered",
    REVISION_REQUESTED: "revision_requested",
  };
  const event = EVENT[next];
  if (event) await notifyForOrder(orderId, event);

  return NextResponse.json({ order: updated });
}
