import { lockOrder, archiveBeforeCorrection, ReportRevisionError } from "@/lib/report-revisions";
import { customerOwnsOrder } from "@/lib/order-access";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { escapeHtml } from "@/lib/chat";
import { getEmails } from "@/lib/settings";
import { getEmailer } from "@/lib/email";
import { writeAudit, ipFromHeaders } from "@/lib/audit";

const APP_URL = process.env.AUTH_URL ?? "http://localhost:3000";

/** POST /api/orders/:orderId/revision — a customer requests a revision on a delivered report. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const session = await auth();
  if(session?.user && ["VENDOR","QC_REVIEWER"].includes(session.user.role)) return NextResponse.json({error:"Forbidden"},{status:403});
  if (!session?.user) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });

  const { orderId } = await params;
  const reason = String((await req.json().catch(() => ({})))?.reason ?? "").trim().slice(0, 1000);
  const note = `[Revision requested ${new Date().toISOString()}] ${reason || "(no reason given)"}`;
  let order;
  try{
    order=await prisma.$transaction(async tx=>{
      const locked=await lockOrder(tx,orderId);
      if(!locked)throw new ReportRevisionError("Order not found.",404);
      const member=locked.organizationId?!!(await tx.organizationMember.findUnique({
        where:{organizationId_userId:{organizationId:locked.organizationId,userId:session.user.id}},
        select:{id:true},
      })):false;
      if(!customerOwnsOrder(locked,session.user.id,member))throw new ReportRevisionError("Forbidden",403);
      if(locked.status!=="DELIVERED")throw new ReportRevisionError("Only delivered reports can be sent back for revision.",422);
      await archiveBeforeCorrection(tx,locked,{id:session.user.id,email:session.user.email},ipFromHeaders(req.headers));
      const updated=await tx.order.update({where:{id:orderId},data:{status:"REVISION_REQUESTED",notes:locked.notes?`${locked.notes}\n${note}`:note}});
      await writeAudit({actorId:session.user.id,actorEmail:session.user.email,action:"order.revision_request",
        targetType:"order",targetId:orderId,meta:{displayId:locked.displayId,reason},ip:ipFromHeaders(req.headers)},tx);
      return updated;
    },{timeout:20000});
  }catch(error){
    if(error instanceof ReportRevisionError)return NextResponse.json({error:error.message},{status:error.status});
    return NextResponse.json({error:"Could not preserve the report before correction. The order remains unchanged."},{status:500});
  }

  // Alert the team (best-effort).
  try {
    const recipients = await getEmails("lead_alert_emails");
    if (recipients.length) {
      await Promise.all(recipients.map((to) => getEmailer().send({
        to,
        subject: `Revision requested: ${order.displayId}`,
        html: `<div style="font-family:sans-serif"><h2>Revision requested — ${order.displayId}</h2>
          <p>${escapeHtml(session.user.email ?? "")} asked for a revision on <b>${escapeHtml(order.address)}</b>.</p>
          <p>Reason: ${escapeHtml(reason || "(none)")}</p>
          <p><a href="${APP_URL}/estimator/${orderId}">Open in estimator console</a></p></div>`,
        text: `Revision requested on ${order.displayId} by ${session.user.email}. Reason: ${reason || "(none)"}`,
      })));
    }
  } catch (e) {
    console.warn(`[revision] alert failed: ${(e as Error).message}`);
  }

  return NextResponse.json({ ok: true });
}
