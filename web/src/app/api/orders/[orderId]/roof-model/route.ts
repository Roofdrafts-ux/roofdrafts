import { canonicalJson, hashBytes, ReportRevisionError } from "@/lib/report-revisions";
import { validatedRoof } from "@/lib/validated-roof";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canEdit, canDraft } from "@/lib/work-access";
import { prisma } from "@/lib/prisma";

/**
 * PUT /api/orders/:orderId/roof-model
 * Estimator saves the traced + computed roof model for an order.
 * Body: {
 *   totalSqFt, squares, predominantPitch,
 *   byType: { ridge, hip, valley, rake, eave },
 *   facets: [{ id, pitch, planArea, area }],
 *   modelData: <raw RoofModel vertices/edges/facets>,
 *   isMock: boolean   // true when traced over mock imagery — blocks delivery
 * }
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const session = await auth();
  if (!session?.user || !canDraft(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { orderId } = await params;
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if(!canEdit(session.user, order)){
    return NextResponse.json({error:"This order is assigned to another drafter."},{status:403});
  }
  if(order.status!=="MODELING")return NextResponse.json({error:"Return the order to modeling before editing roof geometry."},{status:409});

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }

  // The editor submits both geometry and display totals. Persist only derived values.
  const checked = validatedRoof(body.modelData);
  if (!checked) {
    return NextResponse.json({ error: "Invalid roof geometry." }, { status: 400 });
  }
  const { model: modelData, roof } = checked;
  const { totalArea: totalSqFt, squares, predominantPitch, byType } = roof;
  const facets = roof.facets.map(({id,pitch,area,planArea}) => ({id,pitch,area,planArea}));
  const isMock = body.isMock !== false;
  const reference=typeof body.sourceReference==="string"?body.sourceReference.trim():"";
  const authorized=body.sourceAuthorized===true&&reference.length>=8&&reference.length<=500;
  if(!isMock&&!authorized)return NextResponse.json({error:"Record the authorized manual measurement source and attest that the draft is independently measured."},{status:422});
  if(isMock&&process.env.NODE_ENV==="production")return NextResponse.json({error:"Sample geometry cannot be saved to a production order. Use an authorized manual measurement source."},{status:422});

  const data = {
    totalSqFt,
    squares,
    predominantPitch,
    pitchData: (facets ?? []) as object,
    ridgeFt: byType.ridge ?? 0,
    hipFt: byType.hip ?? 0,
    valleyFt: byType.valley ?? 0,
    rakeFt: byType.rake ?? 0,
    eaveFt: byType.eave ?? 0,
    modelData: (modelData ?? null) as object,
    // Default to mock-safe: only false when the client explicitly says imagery is real.
    isMock,
    source:isMock?"mock":"manual-authorized",
    // A manual save through the measure tool IS the human verification step:
    // clear the AI-draft flag and stamp the verifying estimator.
    aiDrafted: false,
    summary: null,
    confidence: null,
    verifiedById: session.user.id,
    verifiedAt: new Date(),
  };

  let roofModel;
  try{roofModel = await prisma.$transaction(async tx => {
    // Serialize against status transitions. QA and delivered geometry require
    // an explicit return to modeling before it can be replaced.
    const editable=await tx.order.updateMany({
      where:{id:orderId,status:"MODELING",...(session.user.role==="ADMIN"?{}:{assignedEstimatorId:session.user.id})},
      data:{updatedAt:new Date(),qcApprovedById:null,qcApprovedAt:null,qcApprovedModelAt:null},
    });
    if(editable.count!==1)return null;
    const prior=await tx.roofModel.findUnique({where:{orderId}});
    const priorBlocked=prior&&(prior.isMock||prior.source==="mock"||prior.source==="google-solar");
    const geometrySha256=hashBytes(canonicalJson(modelData));
    if(!isMock&&priorBlocked&&prior?.modelData&&hashBytes(canonicalJson(prior.modelData))===geometrySha256){
      throw new ReportRevisionError("Sample or restricted-source geometry must be independently redrawn before it can be verified.",422);
    }
    const previous=prior?.sourceEvidence;
    const previousSources=previous&&typeof previous==="object"&&!Array.isArray(previous)&&Array.isArray(previous.previousSources)
      ? previous.previousSources.filter((value):value is string=>typeof value==="string"):[];
    const sourceEvidence={reference:isMock?"development sample":reference,authorized:!isMock,
      attestedBy:session.user.id,attestedAt:new Date().toISOString(),
      previousSources:[...new Set([...previousSources,...(prior?.source?[prior.source]:[])])],
      previousGeometrySha256:prior?.modelData?hashBytes(canonicalJson(prior.modelData)):null};
    const saved=await tx.roofModel.upsert({
      where:{orderId},create:{orderId,...data,sourceEvidence},update:{...data,sourceEvidence},
    });
    await tx.auditLog.create({data:{actorId:session.user.id,action:"roof.model.save",targetType:"order",targetId:orderId,
      meta:{geometrySha256,source:data.source,previousSource:prior?.source??null,sourceReference:sourceEvidence.reference}}});
    await tx.deliverable.deleteMany({where:{orderId,type:"PDF",storageKey:null}});
    return saved;
  });}catch(error){
    if(error instanceof ReportRevisionError)return NextResponse.json({error:error.message},{status:error.status});
    return NextResponse.json({error:"Could not save geometry."},{status:500});
  }
  if(!roofModel)return NextResponse.json({error:"Return the order to modeling before editing roof geometry."},{status:409});
  return NextResponse.json({ roofModel });
}
