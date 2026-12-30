import { NextRequest,NextResponse } from "next/server";
import { getSessionWithRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { lockOrder,archiveOriginal,ReportRevisionError } from "@/lib/report-revisions";
import { ipFromHeaders } from "@/lib/audit";

/** Admin-only explicit preservation of an authorized historical artifact.
 * The operator attests its origin; no remote URL is fetched. */
export async function POST(req:NextRequest,{params}:{params:Promise<{orderId:string}>}){
  const session=await getSessionWithRole("ADMIN");
  if(!session)return NextResponse.json({error:"Forbidden"},{status:403});
  const length=Number(req.headers.get("content-length"));
  if(!Number.isSafeInteger(length)||length<=0||length>20_100_000)return NextResponse.json({error:"Invalid archive upload size."},{status:413});
  const form=await req.formData().catch(()=>null);
  const file=form?.get("pdf"),attestation=form?.get("attestation");
  if(!(file instanceof File)||file.type!=="application/pdf"||file.size>20_000_000||typeof attestation!=="string"||attestation.trim().length<10||attestation.length>1000){
    return NextResponse.json({error:"Provide the authorized original PDF and an origin attestation."},{status:422});
  }
  const {orderId}=await params;
  try{
    const bytes=new Uint8Array(await file.arrayBuffer());
    const revision=await prisma.$transaction(async tx=>{
      const order=await lockOrder(tx,orderId);
      if(!order)throw new ReportRevisionError("Order not found.",404);
      return archiveOriginal(tx,order,{id:session.user.id,email:session.user.email},bytes,attestation.trim(),ipFromHeaders(req.headers));
    },{timeout:20000});
    return NextResponse.json({revision},{status:201});
  }catch(error){
    if(error instanceof ReportRevisionError)return NextResponse.json({error:error.message},{status:error.status});
    return NextResponse.json({error:"Original archive failed. No changes were made."},{status:500});
  }
}
