import { hasBlockedSource } from "@/lib/report-revisions";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canDraft, canEdit } from "@/lib/work-access";
import { prisma } from "@/lib/prisma";
import type { DeliverableType } from "@/generated/prisma/enums";

const URL_KIND: Record<string, string> = {
  PDF: "pdf",
  XACTIMATE_ESX: "esx",
  XML: "xml",
};

/**
 * POST /api/orders/:id/deliverables
 * Estimator prepares the PDF for online delivery. Native drafts are not published.
 * Artifacts are produced on demand by the download route from the saved
 * RoofModel, so here we just (re)create the Deliverable index rows.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const session = await auth();
  if (!session?.user || !canDraft(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { orderId } = await params;
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { roofModel: true },
  });
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (!canEdit(session.user, order) || order.status !== "MODELING") return NextResponse.json({error:"Forbidden"},{status:403});
  if (!order.roofModel) {
    return NextResponse.json(
      { error: "No roof model saved — trace and save the roof first." },
      { status: 422 }
    );
  }
  // Mirror the delivery guardrail: never build a real deliverable set from an unverified
  // AI draft or mock imagery.
  if (order.roofModel.aiDrafted) {
    return NextResponse.json(
      { error: "This roof model is an unverified AI draft — verify it before generating deliverables." },
      { status: 422 }
    );
  }
  if (hasBlockedSource(order.roofModel)) {
    return NextResponse.json(
      { error: "This model uses mock or unauthorized source geometry and cannot produce deliverables." },
      { status: 422 }
    );
  }

  // Regenerate the online PDF index atomically. Do not overwrite any
  // manually managed records; customer download only serves the PDF.
  const prepared = await prisma.$transaction(async tx => {
    const claim=await tx.order.updateMany({
      where:{id:orderId,status:"MODELING",...(session.user.role==="ADMIN"?{}:{assignedEstimatorId:session.user.id}),
        roofModel:{is:{id:order.roofModel!.id,updatedAt:order.roofModel!.updatedAt}}},
      data:{updatedAt:new Date()},
    });
    if(claim.count!==1)return false;
    await tx.deliverable.deleteMany({where:{orderId,type:"PDF",storageKey:null}});
    await tx.deliverable.create({data:{
      orderId,type:"PDF" as DeliverableType,
      url:`/api/orders/${orderId}/deliverables/${URL_KIND.PDF}`,storageKey:null,
    }});
    return true;
  });
  if(!prepared)return NextResponse.json({error:"Order or model changed. Review and retry."},{status:409});

  const deliverables = await prisma.deliverable.findMany({ where: { orderId, type: "PDF" } });
  return NextResponse.json({
    deliverables,
    mock: order.roofModel.isMock,
  });
}
