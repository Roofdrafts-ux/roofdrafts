import { requireAuth } from "@/lib/auth-helpers";
import { canReadWork } from "@/lib/work-access";
import { prisma } from "@/lib/prisma";
import { STATUS_META } from "@/lib/orders";
import { MeasureTool } from "@/components/measure/MeasureTool";
import { StatusControls } from "@/components/estimator/StatusControls";
import { Countdown } from "@/components/estimator/Countdown";
import { DeliverablesPanel } from "@/components/estimator/DeliverablesPanel";
import { HistoricalOriginalArchive } from "@/components/estimator/HistoricalOriginalArchive";
import { reportRevisionMetadata } from "@/lib/report-revisions";
import { enabled, staffCanReadIntelligence } from "@/lib/intelligence-queue";
import { AdvisoryReview } from "@/components/intelligence/AdvisoryReview";
import { AiDraftButton } from "@/components/estimator/AiDraftButton";
import Link from "next/link";
import { notFound } from "next/navigation";
import "../estimator.css";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { RoofModel } from "@/lib/roofcalc";

export const metadata = { title: "Measure — Roofdrafts" };

export default async function EstimatorOrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const session=await requireAuth();
  const { orderId } = await params;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { roofModel: true, deliverables: true, reportRevisions:{orderBy:{number:"desc"},select:reportRevisionMetadata} },
  });
  if (!order || !canReadWork(session.user,order) || session.user.role==="QC_REVIEWER") notFound();

  const intelligence = enabled() && staffCanReadIntelligence(order, { id: session.user.id!, role: session.user.role })
    ? await prisma.intelligenceJob.findMany({ where: { orderId }, orderBy: { createdAt: "desc" }, take: 10 }) : [];
  const meta = STATUS_META[order.status as OrderStatus];
  const rm = order.roofModel;
  const initialModel = (rm?.modelData as RoofModel | null) ?? undefined;

  return (
    <div className="rd-est">
      <header className="rd-est-header">
        <div className="rd-est-header-inner">
          <Link href="/estimator" className="rd-est-back">← Queue</Link>
          <div className="rd-est-order-head">
            <span className="rd-est-id">{order.displayId}</span>
            <span className={`rd-badge rd-badge-${meta.tone}`}>{meta.label}</span>
            <Countdown dueAt={order.slaDueAt ? order.slaDueAt.toISOString() : null} />
          </div>
        </div>
      </header>

      {/* Status / workflow bar */}
      <div className="rd-est-workflow">
        <div className="rd-est-workflow-inner">
          <div className="rd-est-workflow-info">
            <div className="rd-est-workflow-addr">{order.address}</div>
            <div className="rd-est-workflow-meta">
              {rm
                ? `Model ${rm.aiDrafted ? "AI-drafted" : "saved"} · ${rm.squares.toFixed(1)} SQ · ${rm.predominantPitch}${rm.isMock ? " · MOCK" : ""}`
                : "No model yet — trace authorized source geometry and save."}
            </div>
          </div>
          <div className="rd-est-workflow-actions">
            {process.env.NODE_ENV==="production"?<span>Automated extraction unavailable. Use manual drafting.</span>:<AiDraftButton orderId={order.id} hasModel={!!rm} />}
            <StatusControls orderId={order.id} status={order.status as OrderStatus} />
          </div>
        </div>

        {rm?.aiDrafted && (
          <div className="rd-est-workflow-inner" style={{ paddingTop: 0 }}>
            <div className="rd-ai-banner">
              ✨ <b>AI-drafted</b>{rm.confidence != null ? ` · ${Math.round(rm.confidence * 100)}% confidence` : ""}
              {rm.source ? ` · ${rm.source}` : ""} — review &amp; correct below, then <b>Save roof model</b> to
              verify. It can&apos;t advance to QA or delivery until a human verifies it.
            </div>
          </div>
        )}
        <div className="rd-est-workflow-inner" style={{ paddingTop: 0 }}>
          {intelligence.length > 0 && <div className="rd-deliv"><strong>Intelligence observations</strong><p>Advisory review only. Verify geometry and evidence independently.</p>{intelligence.map(job=><details key={job.id}><summary>{job.status} · {job.createdAt.toISOString()}</summary><AdvisoryReview job={job}/></details>)}</div>}
          <DeliverablesPanel
            orderId={order.id}
            hasModel={!!order.roofModel}
            isMock={order.roofModel?.isMock ?? true}
            deliverables={order.deliverables.filter(d=>session.user.role==="ADMIN" || d.type==="PDF").map((d) => ({id:d.id,type:d.type,url:session.user.role==="ADMIN"?d.url:`/api/orders/${order.id}/deliverables/pdf?draft=1`}))}
          />
          {session.user.role==="ADMIN"&&order.reportRevisions.length>0&&<div className="rd-deliv"><strong>Delivered report history</strong>
            {order.reportRevisions.map(r=><p key={r.number}><a className="rd-file-btn" href={`/api/orders/${order.id}/deliverables/pdf?revision=${r.number}`}>Revision {r.number}</a> · {r.origin==="RETROSPECTIVE"?"Retrospective capture":r.origin==="LEGACY_ORIGINAL_ATTESTED"?"Archived original":"Delivered"}</p>)}
          </div>}
          {session.user.role==="ADMIN"&&order.status==="DELIVERED"&&!order.reportRevisions.length&&<HistoricalOriginalArchive orderId={order.id}/>}
        </div>
      </div>

      {/* Measure tool wired to this order — seeded with the saved/AI-drafted model */}
      <MeasureTool
        key={rm?.updatedAt?.toISOString() ?? "blank"}
        orderId={order.id}
        orderDisplayId={order.displayId}
        orderAddress={order.address}
        initialModel={initialModel}
      />
    </div>
  );
}
