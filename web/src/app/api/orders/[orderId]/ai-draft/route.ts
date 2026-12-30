import { NextRequest, NextResponse } from "next/server";
import { getSessionWithRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { getRoofExtractor } from "@/lib/roof-extraction";
import { computeRoof } from "@/lib/roofcalc";

/**
 * POST /api/orders/:orderId/ai-draft
 * Estimator-only. Runs the active roof extractor on the order's address, computes geometry via
 * the deterministic engine, and upserts an AI-DRAFTED RoofModel (aiDrafted=true) for the
 * estimator to verify in the measure tool. Never delivers — the QA/DELIVERED guardrail blocks
 * unverified (aiDrafted) and mock models.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const session = await getSessionWithRole("ESTIMATOR");
  if (!session) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { orderId } = await params;
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if(order.assignedEstimatorId!==session.user.id&&session.user.role!=="ADMIN"){
    return NextResponse.json({error:"This order is assigned to another drafter."},{status:403});
  }
  if(order.status!=="MODELING"){
    return NextResponse.json({error:"Return the order to modeling before drafting."},{status:409});
  }

  if(process.env.NODE_ENV==="production")return NextResponse.json({error:"Automated roof extraction is unavailable. Continue with manual drafting using authorized sources."},{status:503});

  let extracted;
  try {
    extracted = await getRoofExtractor().extract(order.address);
  } catch (e) {
    return NextResponse.json(
      { error: `AI draft failed: ${(e as Error).message}` },
      { status: 502 }
    );
  }

  // Derive all numbers from the drafted model via the audited engine.
  const computed = computeRoof(extracted.model);

  const data = {
    totalSqFt: computed.totalArea,
    squares: computed.squares,
    predominantPitch: computed.predominantPitch,
    pitchData: computed.facets.map((f) => ({
      id: f.id,
      pitch: f.pitch,
      planArea: f.planArea,
      area: f.area,
    })) as object,
    ridgeFt: computed.byType.ridge,
    hipFt: computed.byType.hip,
    valleyFt: computed.byType.valley,
    rakeFt: computed.byType.rake,
    eaveFt: computed.byType.eave,
    modelData: extracted.model as object,
    isMock: extracted.isMock,
    aiDrafted: true,
    confidence: extracted.confidence,
    source: extracted.source,
    summary: null,
    // A fresh draft is unverified — clear any prior human sign-off.
    verifiedById: null,
    verifiedAt: null,
  };

  const roofModel = await prisma.$transaction(async tx => {
    // Serialize against status transitions. QA and delivered geometry require
    // an explicit return to modeling before it can be replaced.
    const editable=await tx.order.updateMany({
      where:{id:orderId,status:"MODELING",...(session.user.role==="ADMIN"?{}:{assignedEstimatorId:session.user.id})},
      data:{updatedAt:new Date()},
    });
    if(editable.count!==1)return null;
    const prior=await tx.roofModel.findUnique({where:{orderId},select:{source:true,sourceEvidence:true}});
    const previous=prior?.sourceEvidence;
    const sources=previous&&typeof previous==="object"&&!Array.isArray(previous)&&Array.isArray(previous.previousSources)?previous.previousSources.filter((v):v is string=>typeof v==="string"):[];
    const sourceEvidence={reference:"Development sample",authorized:false,previousSources:[...new Set([...sources,...(prior?.source?[prior.source]:[])])]};
    const saved=await tx.roofModel.upsert({
      where:{orderId},create:{orderId,...data,sourceEvidence},update:{...data,sourceEvidence},
    });
    await tx.auditLog.create({data:{actorId:session.user.id,action:"roof.sample_draft",targetId:orderId,targetType:"order",meta:{source:"mock"}}});
    await tx.deliverable.deleteMany({where:{orderId,type:"PDF",storageKey:null}});
    return saved;
  });
  if(!roofModel)return NextResponse.json({error:"Return the order to modeling before editing roof geometry."},{status:409});
  return NextResponse.json({ roofModel });
}
