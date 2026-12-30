import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/dashboard/SignOutButton";
import { QCDecision } from "./QCDecision";

export default async function QCPage(){
 const session=await requireAuth();
 if(session.user.role!=="QC_REVIEWER")redirect("/unauthorized");
 const orders=await prisma.order.findMany({where:{assignedReviewerId:session.user.id,status:"QA_REVIEW"},include:{roofModel:true},orderBy:{createdAt:"asc"}});
 return <main style={{maxWidth:1000,margin:"30px auto",padding:20}}>
  <header><h1>Quality control queue</h1><p>Independent review of your assigned drafts. Commercial delivery is disabled.</p><SignOutButton/></header>
  {!orders.length&&<p>No assigned review jobs.</p>}
  {orders.map(o=><section key={o.id} style={{border:"1px solid #ddd",padding:20,marginTop:16}}>
   <h2>{o.displayId}</h2><p>{o.address}</p>
   {o.roofModel&&<><p>{o.roofModel.totalSqFt.toFixed(1)} ft² · {o.roofModel.predominantPitch}</p>
   <a href={`/api/orders/${o.id}/deliverables/pdf?draft=1`}>Open working PDF</a>
   {o.qcApprovedAt?<p>QC approved · delivery held</p>:<QCDecision orderId={o.id} modelUpdatedAt={o.roofModel.updatedAt.toISOString()}/>}</>}
  </section>)}
 </main>;
}
