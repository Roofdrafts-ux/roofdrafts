import Link from "next/link";
import { notFound } from "next/navigation";
import { reportRevisionMetadata } from "@/lib/report-revisions";
import { requireAuth } from "@/lib/auth-helpers";
import { getCurrentMembership } from "@/lib/org";
import { prisma } from "@/lib/prisma";
import { formatUsd } from "@/lib/pricing";
import { STATUS_META } from "@/lib/orders";
import { CLIENT_FRIENDLY, CLIENT_REPORT_LABEL, clientDate, clientDateTime } from "@/lib/client-reports";
import { requestedSketch, SKETCH_HANDOFF_ACTION, sketchHandoffState } from "@/lib/sketch-handoff";
import { ClientPortalNav } from "@/components/dashboard/ClientPortalNav";
import { ReportProgress } from "@/components/dashboard/ReportProgress";
import { RevisionButton } from "@/components/dashboard/RevisionButton";
import "../../dashboard.css";

export const metadata={title:"Order details — Roofdrafts"};
export const dynamic="force-dynamic";

export default async function ClientOrderDetails({params}:{params:Promise<{orderId:string}>}) {
  const session=await requireAuth();
  const membership=await getCurrentMembership(session.user.id);
  const {orderId}=await params;
  const order=await prisma.order.findFirst({
    where:{id:orderId,...(membership?{organizationId:membership.organizationId}:{userId:session.user.id,organizationId:null})},
    include:{deliverables:{where:{type:"PDF"},select:{url:true}},reportRevisions:{select:reportRevisionMetadata,orderBy:{number:"desc"}}},
  });
  if(!order)notFound();
  const company=membership?.orgType==="COMPANY";
  const state=STATUS_META[order.status];
  const delivered=order.status==="DELIVERED";
  const cancelled=order.status==="CANCELLED";
  const paid=order.paymentStatus==="PAID";
  const refunded=order.paymentStatus==="REFUNDED";
  const canDownload=!refunded&&!cancelled&&(paid||company);
  const pdf=canDownload?(order.reportRevisions.length?`/api/orders/${order.id}/deliverables/pdf`:delivered?order.deliverables.find(row=>!!row.url)?.url:null):null;
  const sketch=order.reportType==="3d-esx"&&!cancelled?requestedSketch(order.notes):null;
  const handoff=sketch?await prisma.auditLog.findFirst({
    where:{action:SKETCH_HANDOFF_ACTION,targetType:"order",targetId:order.id},
    orderBy:[{createdAt:"desc"},{id:"desc"}],select:{meta:true},
  }):null;
  const statusLabel=CLIENT_FRIENDLY[order.status]??state.label;
  const ownerCanPay=!company&&!cancelled&&!paid&&!refunded&&order.userId===session.user.id;
  return <div className="rd-dash">
    <ClientPortalNav active="reports" membership={membership} user={session.user.name??session.user.email}/>
    <main className="rd-dash-main" id="client-main" tabIndex={-1}>
      <Link href="/dashboard" className="rd-client-back">← Back to reports</Link>
      <p className="rd-client-kicker">{order.displayId}</p>
      <div className="rd-dash-title-row">
        <div><h1 className="rd-dash-h1">{order.address}</h1><p className="rd-dash-sub">{CLIENT_REPORT_LABEL[order.reportType]??order.reportType} · Ordered {clientDate(order.createdAt)}</p></div>
        <span className={`rd-badge rd-badge-${state.tone}`}>{statusLabel}</span>
      </div>
      <div className="rd-client-detail-grid">
        <section className="rd-client-panel rd-order-progress" aria-labelledby="client-progress">
          <h2 id="client-progress">Order status</h2>
          <ReportProgress status={order.status} updatedAt={order.updatedAt}/>
          {order.deliveredAt&&delivered&&<p className="rd-client-result">Delivered <time dateTime={order.deliveredAt.toISOString()}>{clientDateTime(order.deliveredAt)}</time>.</p>}
          {order.slaDueAt&&!delivered&&!cancelled&&order.status!=="ON_HOLD"&&order.status!=="REVISION_REQUESTED"&&
            <p className="rd-client-result">Target delivery: <time dateTime={order.slaDueAt.toISOString()}>{clientDateTime(order.slaDueAt)}</time>.</p>}
        </section>
        <section className="rd-client-panel" aria-labelledby="client-files">
          <h2 id="client-files">Report files</h2>
          <div className="rd-client-file-row">
            <div><strong>Measurement report (PDF)</strong><p>{pdf?"Ready to download.":delivered&&!paid&&!company&&!refunded?"Available after payment.":delivered&&refunded?"This order was refunded.":cancelled?"This order was cancelled.":delivered?"A downloadable file is not available yet.":"Available after your report is delivered."}</p></div>
            {pdf&&<a href={pdf} className="nj2-btn nj2-btn-secondary">Download PDF</a>}
          </div>
          {canDownload&&order.reportRevisions.length>0&&<div className="rd-client-file-row"><div><strong>Report version history</strong><ul>{order.reportRevisions.map(rev=><li key={rev.number}><a href={`/api/orders/${order.id}/deliverables/pdf?revision=${rev.number}`}>Revision {rev.number}</a> · {clientDate(rev.deliveredAt??rev.capturedAt)}{rev.origin==="RETROSPECTIVE"?" · Captured retrospectively":rev.origin==="LEGACY_ORIGINAL_ATTESTED"?" · Archived original":" "}</li>)}</ul></div></div>}
          {sketch&&<div className="rd-client-file-row"><div><strong>{sketch==="ESX"||sketch==="XML"?`Editable sketch (${sketch})`:"Editable sketch"}</strong>
            <p>{handoff&&sketchHandoffState(handoff.meta)==="handed_off"?"Handoff confirmed by our team.":"Awaiting separate handoff. The PDF status does not indicate that the sketch is ready."}</p></div></div>}
          {delivered&&<RevisionButton orderId={order.id}/>}
        </section>
        <section className="rd-client-panel" aria-labelledby="client-payment">
          <h2 id="client-payment">Payment</h2>
          <dl className="rd-client-dl">
            <div><dt>Order total</dt><dd>{order.priceUsd!=null?formatUsd(order.priceUsd):"Not available"}</dd></div>
            <div><dt>Status</dt><dd>{paid?"Paid":refunded?"Refunded":cancelled?"Order cancelled":company?"Company invoicing":"Unpaid"}</dd></div>
          </dl>
          {ownerCanPay&&<Link href={`/dashboard/pay/${order.id}`} className="nj2-btn nj2-btn-brand">Pay for report</Link>}
        </section>
      </div>
    </main>
  </div>;
}
