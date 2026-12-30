import { customerOwnsOrder } from "@/lib/order-access";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { canReadWork } from "@/lib/work-access";
import { prisma } from "@/lib/prisma";
import { buildReportData, generateArtifact } from "@/lib/deliverables";
import type { DeliverableKind } from "@/lib/deliverables";
import { hashBytes, hasBlockedSource, reportFilename } from "@/lib/report-revisions";

const KIND_MAP: Record<string, DeliverableKind> = {
  pdf: "PDF",
  esx: "XACTIMATE_ESX",
  xml: "XML",
};

function download(bytes:Uint8Array,filename:string,mimeType:string,origin:string){
  return new NextResponse(Buffer.from(bytes),{
    headers:{"Content-Type":mimeType,"Content-Disposition":`attachment; filename="${filename}"`,
      "Cache-Control":"private, no-store","X-RoofDrafts-Report-Origin":origin},
  });
}

/** Delivered PDFs come from immutable revisions. Staff can explicitly preview the working draft. */
export async function GET(req:NextRequest,{params}:{params:Promise<{orderId:string;kind:string}>}){
  const session=await auth();
  if(!session?.user)return NextResponse.json({error:"Unauthenticated"},{status:401});
  const {orderId,kind}=await params;
  const mapped=KIND_MAP[kind];
  if(!mapped)return NextResponse.json({error:"Unknown deliverable kind."},{status:404});
  const isStaff=session.user.role!=="CUSTOMER";
  if(!isStaff&&mapped!=="PDF")return NextResponse.json({error:"This sketch is not available for online download."},{status:404});
  const requested=req.nextUrl.searchParams.get("revision");
  const preview=req.nextUrl.searchParams.get("draft")==="1";
  if(preview&&!isStaff)return NextResponse.json({error:"Forbidden"},{status:403});
  if(requested!==null&&(!/^[1-9]\d{0,8}$/.test(requested)||mapped!=="PDF"||preview)){
    return NextResponse.json({error:"Invalid report revision."},{status:400});
  }
  // A repeatable-read snapshot prevents a legacy delivered status and a newer
  // working model (or a changed entitlement) from being mixed across queries.
  const lookup=await prisma.$transaction(async tx=>{
    const order=await tx.order.findUnique({
      where:{id:orderId},include:{roofModel:true,organization:true,
        deliverables:{where:{type:"PDF"},select:{url:true,storageKey:true}}},
    });
    if(!order)return {error:"Not found.",status:404} as const;
    if(isStaff && !canReadWork(session.user, order))return {error:"Forbidden",status:403} as const;
    if(isStaff && session.user.role!=="ADMIN" && (!preview || requested!==null || mapped!=="PDF"))return {error:"Working PDF preview only",status:403} as const;
    if(!isStaff){
      const member=order.organizationId?!!(await tx.organizationMember.findUnique({
        where:{organizationId_userId:{organizationId:order.organizationId,userId:session.user.id}},
        select:{id:true},
      })):false;
      const paid=order.paymentStatus!=="REFUNDED"&&(order.paymentStatus==="PAID"||order.organization?.type==="COMPANY");
      if(!paid||!customerOwnsOrder(order,session.user.id,member)||order.status==="CANCELLED"){
        return {error:"Forbidden",status:403} as const;
      }
    }
    const revision=mapped==="PDF"&&!preview?await tx.reportRevision.findFirst({
      where:{orderId,...(requested?{number:Number(requested)}:{})},
      orderBy:{number:"desc"},
      select:{number:true,origin:true,pdf:true,pdfSha256:true},
    }):null;
    if(requested!==null&&!revision)return {error:"Report revision not found.",status:404} as const;
    if(!isStaff&&!revision&&order.status!=="DELIVERED")return {error:"Forbidden",status:403} as const;
    return {order,revision} as const;
  },{isolationLevel:"RepeatableRead"});
  if("error" in lookup)return NextResponse.json({error:lookup.error},{status:lookup.status});
  const {order,revision}=lookup;
  if(revision){
    if(hashBytes(revision.pdf)!==revision.pdfSha256)return NextResponse.json({error:"Stored report integrity check failed."},{status:500});
    return download(revision.pdf,reportFilename(order,revision.number,revision.origin),"application/pdf",revision.origin);
  }
  // Unarchived, already-delivered historical reports retain the old read-only
  // fallback with an explicit retrospective label. GET never creates a revision.
  if(!order.roofModel)return NextResponse.json({error:"Not found."},{status:404});
  if(order.roofModel.source==="google-solar")return NextResponse.json({error:"Historical Solar geometry requires owner review. Report generation is disabled."},{status:422});
  if(!isStaff&&hasBlockedSource(order.roofModel))return NextResponse.json({error:"Report requires source review."},{status:403});
  const legacy=!preview&&mapped==="PDF"&&order.status==="DELIVERED";
  if(legacy){
    if(order.deliverables.some(f=>f.storageKey||f.url&&f.url!==`/api/orders/${orderId}/deliverables/pdf`)){
      // Original storage is not configured for safe retrieval by this route.
      return NextResponse.json({error:"The original externally stored report must be archived by staff."},{status:409});
    }
  }
  try{
    const data=buildReportData(order,order.roofModel,new Date());
    data.reportNotice=legacy?"RETROSPECTIVE":"WORKING_DRAFT";
    const artifact=await generateArtifact(mapped,data);
    if(!isStaff&&artifact.isMock)return NextResponse.json({error:"Report requires review."},{status:403});
    const filename=mapped==="PDF"
      ? `${order.displayId.replace(/[^a-zA-Z0-9._-]/g,"_")}-${legacy?"RETROSPECTIVE-UNARCHIVED":"WORKING-DRAFT"}.pdf`
      : artifact.filename;
    return download(artifact.bytes,filename,artifact.mimeType,legacy?"RETROSPECTIVE_UNARCHIVED":"WORKING_DRAFT");
  }catch{
    return NextResponse.json({error:"Report generation failed."},{status:500});
  }
}
