import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/components/dashboard/SignOutButton";
import { RoofMark } from "@/components/primitives";
import { ClipboardCheck, FileText, ShieldCheck } from "lucide-react";
import { QCDecision } from "./QCDecision";
import "../dashboard/dashboard.css";
import "./qc.css";

export const metadata = { title: "Quality control queue" };

export default async function QCPage() {
  const session = await requireAuth();
  if (session.user.role !== "QC_REVIEWER") redirect("/unauthorized");
  const orders = await prisma.order.findMany({
    where: { assignedReviewerId: session.user.id, status: "QA_REVIEW" },
    include: { roofModel: true },
    orderBy: { createdAt: "asc" },
  });
  return <div className="rd-dash rd-qc">
    <header className="rd-qc-header">
      <div className="rd-qc-brand"><RoofMark size={27}/><span>roof<span>drafts</span></span><span className="rd-qc-role">Quality control</span></div>
      <div className="rd-qc-user"><span>{session.user.name ?? session.user.email}</span><SignOutButton/></div>
    </header>
    <main className="rd-dash-main">
      <h1 className="rd-dash-h1">Quality control queue</h1>
      <p className="rd-dash-sub">Independent review of your assigned drafts.</p>
      <div className="rd-qc-hold"><ShieldCheck size={18} aria-hidden="true"/> Commercial delivery is disabled.</div>
      <h2 className="rd-qc-heading">Assigned reviews <span>{orders.length}</span></h2>
      {!orders.length && <div className="rd-dash-empty"><div className="rd-dash-empty-mark"><ClipboardCheck size={34} aria-hidden="true"/></div><p className="rd-dash-empty-text">No assigned review jobs.</p></div>}
      <div className="rd-qc-list">
        {orders.map(o => <section key={o.id} className="rd-client-panel rd-qc-card">
          <div className="rd-qc-card-head"><div><h2>{o.address}</h2><span className="rd-order-id">{o.displayId}</span></div><span className={`rd-badge rd-badge-${o.qcApprovedAt?"success":"warning"}`}>{o.qcApprovedAt?"QC approved":"Review required"}</span></div>
          {o.roofModel && <><p className="rd-qc-measurements">{o.roofModel.totalSqFt.toFixed(1)} ft² · {o.roofModel.predominantPitch}</p>
            <a className="nj2-btn nj2-btn-secondary" href={`/api/orders/${o.id}/deliverables/pdf?draft=1`}><FileText size={16} aria-hidden="true"/> Open working PDF</a>
            {o.qcApprovedAt ? <p className="rd-qc-hold">QC approved · delivery held</p> : <QCDecision orderId={o.id} modelUpdatedAt={o.roofModel.updatedAt.toISOString()}/>}
          </>}
        </section>)}
      </div>
    </main>
  </div>;
}
