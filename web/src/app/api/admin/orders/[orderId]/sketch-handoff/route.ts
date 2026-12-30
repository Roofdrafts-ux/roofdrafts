import { NextRequest, NextResponse } from "next/server";
import { getSessionWithRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { SKETCH_HANDOFF_ACTION, requestedSketch, sketchHandoffState } from "@/lib/sketch-handoff";

export async function POST(req: NextRequest, {params}: {params:Promise<{orderId:string}>}) {
  const session = await getSessionWithRole("ADMIN");
  if (!session) return NextResponse.json({error:"Forbidden"},{status:403});
  const {orderId} = await params;
  const body = await req.json().catch(()=>null);
  if (!body || (body.expected!=="waiting" && body.expected!=="handed_off") ||
    (body.state!=="waiting" && body.state!=="handed_off") ||
    (body.state==="handed_off" && body.verifiedAndSent!==true)) {
    return NextResponse.json({error:"Confirm that the sketch was checked in the requested software and already sent to the customer."},{status:400});
  }
  const result = await prisma.$transaction(async tx=>{
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${"native-handoff:"+orderId}::text,0))`;
    const order = await tx.order.findUnique({where:{id:orderId},select:{reportType:true,status:true,notes:true}});
    if(!order || order.reportType!=="3d-esx")return {status:404,error:"No editable sketch on this order."};
    if(order.status==="CANCELLED")return {status:409,error:"This order was cancelled."};
    const latest = await tx.auditLog.findFirst({
      where:{action:SKETCH_HANDOFF_ACTION,targetType:"order",targetId:orderId},
      orderBy:[{createdAt:"desc"},{id:"desc"}],select:{meta:true},
    });
    const previous=sketchHandoffState(latest?.meta);
    if(previous!==body.expected)return {status:409,error:"The handoff changed. Refresh this order before trying again."};
    if(previous!==body.state) await tx.auditLog.create({data:{
      action:SKETCH_HANDOFF_ACTION,targetType:"order",targetId:orderId,actorId:session.user.id,
      meta:{state:body.state,format:requestedSketch(order.notes)},
    }});
    return {status:200,state:body.state};
  },{isolationLevel:"ReadCommitted"});
  return NextResponse.json("error" in result?{error:result.error}:{state:result.state},{status:result.status});
}
