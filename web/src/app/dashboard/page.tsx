import { requireAuth } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { STATUS_META } from "@/lib/orders";
import { SKETCH_HANDOFF_ACTION, requestedSketch, sketchHandoffState, type SketchHandoffState } from "@/lib/sketch-handoff";
import { formatUsd } from "@/lib/pricing";
import { getCurrentMembership } from "@/lib/org";
import { ClientPortalNav } from "@/components/dashboard/ClientPortalNav";
import { ReportProgress } from "@/components/dashboard/ReportProgress";
import { CLIENT_OPEN, CLIENT_FRIENDLY as friendlyStatus, CLIENT_REPORT_LABEL as REPORT_LABEL, clientDate as fmtDate } from "@/lib/client-reports";
import { RevisionButton } from "@/components/dashboard/RevisionButton";
import { Icon } from "@/components/primitives";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Search, Plus, Layers, List, LayoutGrid, MapPin, FileText, ChevronRight } from "lucide-react";
import { ProjectPinMap } from "@/components/dashboard/ProjectPinMap";
import "./dashboard.css";
import type { Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Your reports — Roofdrafts" };
export const dynamic = "force-dynamic";

const TURN_LABEL: Record<string, string> = {
  standard: "Standard · 6–10 hr",
  rush: "Rush · 3 hr",
  bulk: "Bulk · overnight",
};

const PAGE_SIZE=20;
export default async function DashboardPage({searchParams}:{searchParams:Promise<{q?:string;view?:string;page?:string;layout?:string;code?:string;iss?:string}>}) {
  const session = await requireAuth();
  const membership = await getCurrentMembership(session.user.id);
  const isCompany = membership?.orgType === "COMPANY";
  const params=await searchParams;
  const q=typeof params.q==="string"?params.q.trim().slice(0,100):"";
  const term=q.replace(/[\\%_]/g,"\\$&");
  const view=params.view==="open"||params.view==="delivered"?params.view:"all";
  const layout=params.layout==="tiles"||params.layout==="map"?params.layout:"list";
  const requestedPage=typeof params.page==="string"&&/^\d{1,6}$/.test(params.page)?Number(params.page):1;
  const scope:Prisma.OrderWhereInput=membership?{organizationId:membership.organizationId}:{userId:session.user.id,organizationId:null};
  const where:Prisma.OrderWhereInput={...scope,
    ...(view==="open"?{status:{in:CLIENT_OPEN}}:view==="delivered"?{status:"DELIVERED"}:{}),
    ...(term?{OR:[{displayId:{contains:term,mode:"insensitive"}},{address:{contains:term,mode:"insensitive"}}]}:{})
  };
  const [rollup,total]=await Promise.all([
    prisma.order.groupBy({by:["status"],where:scope,_count:{_all:true}}),
    prisma.order.count({where}),
  ]);
  const counts=rollup.reduce((c,row)=>({all:c.all+row._count._all,open:c.open+(CLIENT_OPEN.includes(row.status)?row._count._all:0),
    delivered:c.delivered+(row.status==="DELIVERED"?row._count._all:0)}),{all:0,open:0,delivered:0});
  const pages=Math.max(1,Math.ceil(total/PAGE_SIZE));
  const page=Math.max(1,Math.min(pages,requestedPage));
  const orders=await prisma.order.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],
    skip:(page-1)*PAGE_SIZE,take:PAGE_SIZE,include:{deliverables:true,reportRevisions:{select:{number:true},orderBy:{number:"desc"},take:1}}});
  const reportsHref=(kind= view,keyword=q,index=1,mode=layout)=>{
    const query=new URLSearchParams();
    if(kind!=="all")query.set("view",kind);
    if(keyword)query.set("q",keyword);
    if(mode!=="list")query.set("layout",mode);
    if(index>1)query.set("page",String(index));
    return "/dashboard"+(query.size?"?"+query.toString():"");
  };

  if (params.code && params.iss) redirect(reportsHref(view,q,page,layout));

  const sketchOrders=orders.filter(o=>o.reportType==="3d-esx");
  const handoffs=sketchOrders.length?await prisma.auditLog.findMany({
    where:{action:SKETCH_HANDOFF_ACTION,targetType:"order",targetId:{in:sketchOrders.map(o=>o.id)}},
    orderBy:[{createdAt:"desc"},{id:"desc"}],select:{meta:true,targetId:true},
  }):[];
  const sketchByOrder=new Map<string,SketchHandoffState>();
  for(const row of handoffs)if(row.targetId&&!sketchByOrder.has(row.targetId))sketchByOrder.set(row.targetId,sketchHandoffState(row.meta));

  return (
    <div className="rd-dash">
      <ClientPortalNav active="reports" membership={membership} user={session.user.name??session.user.email}/>
      <main className="rd-dash-main" id="client-main" tabIndex={-1}>

        <div className="rd-dash-title-row">
          <div>
            <h1 className="rd-dash-h1">Your reports</h1>
            <p className="rd-dash-sub">
              Manage {isCompany?"your company’s":"your"} roof measurements, orders and reports.
            </p>
          </div>
          <div className="rd-client-actions">
            <Link href="/order-multiple" className="nj2-btn nj2-btn-secondary"><Layers size={17} aria-hidden="true"/> Bulk order</Link>
            <Link href="/?order=1" className="nj2-btn nj2-btn-brand"><Plus size={18} aria-hidden="true"/> New report</Link>
          </div>
        </div>

        {counts.all>0&&<section className="rd-client-filter" aria-label="Filter your reports">
          <nav className="rd-client-tabs rd-status-tabs" aria-label="Report status filters">
            {([["all","All reports"],["open","In progress"],["delivered","Delivered"]] as const).map(([key,label])=>
              <a href={reportsHref(key)} key={key} aria-current={view===key?"page":undefined}>{label} <span>{counts[key]}</span></a>)}
          </nav>
          <div className="rd-report-toolbar">
          <form action="/dashboard" method="get" role="search" className="rd-client-search">
            {layout!=="list"&&<input type="hidden" name="layout" value={layout}/>}
            {view!=="all"&&<input type="hidden" name="view" value={view}/>}
            <label className="rd-report-search-field"><Search size={18} aria-hidden="true"/><span className="rd-sr-only">Find a report</span><input className="rd-input" name="q" type="search" maxLength={100} defaultValue={q} placeholder="Report ID or address"/></label>
            <button className="nj2-btn nj2-btn-secondary" type="submit">Search</button>
            {q&&<a className="nj2-btn nj2-btn-secondary" href={reportsHref(view,"")}>Clear search</a>}
          </form>
          <nav className="rd-client-tabs rd-view-tabs" aria-label="Report presentation">
            {([{key:"list",label:"List",icon:List},{key:"tiles",label:"Cards",icon:LayoutGrid},{key:"map",label:"Property map",icon:MapPin}] as const).map(({key,label,icon:ViewIcon})=><a key={key} href={reportsHref(view,q,page,key)} aria-current={layout===key?"page":undefined}><ViewIcon size={16} aria-hidden="true"/>{label}</a>)}
          </nav>
          </div>
        </section>}
        {counts.all>0&&<p className="rd-client-result" role="status">{total>PAGE_SIZE?`Showing ${(page-1)*PAGE_SIZE+1}–${Math.min(page*PAGE_SIZE,total)} of ${total} reports`:`${total} report${total===1?"":"s"}`}</p>}
        {layout==="map"&&orders.length>0&&<ProjectPinMap orders={orders}/>}
        {orders.length === 0 ? (
          <div className="rd-dash-empty">
            <div className="rd-dash-empty-mark" aria-hidden="true"><Icon name="house" size={34} /></div>
            <p className="rd-dash-empty-text">
              {counts.all?"No reports match this search. Try another report number, address, or status.":"Delivered PDFs will appear here. Editable sketches are tracked separately."}
            </p>
            {counts.all?<a href="/dashboard" className="nj2-btn nj2-btn-secondary">View all reports</a>:<Link href="/?order=1" className="nj2-btn nj2-btn-brand">Order your first report</Link>}
          </div>
        ) : (
          <div className={layout==="tiles"?"rd-order-list rd-order-tiles":"rd-order-list"}>
            {orders.map((o) => {
              const status = o.status;
              const meta = STATUS_META[status];
              const canDownload = o.paymentStatus!=="REFUNDED"&&o.status!=="CANCELLED"&&(isCompany || o.paymentStatus === "PAID");
              const onlineFiles = o.reportRevisions.length?[{id:"revision",type:"PDF",url:`/api/orders/${o.id}/deliverables/pdf`}]:o.deliverables.filter(file=>file.type==="PDF" && !!file.url);
              return (
                <article key={o.id} className="rd-order-card" aria-label={o.displayId}>
                  <div className="rd-order-main">
                    <div className="rd-report-identity"><div className="rd-report-icon" aria-hidden="true"><FileText size={23} strokeWidth={1.65}/></div>
                    <div className="rd-report-name"><Link href={`/dashboard/orders/${o.id}`} className="rd-order-address">{o.address}</Link>
                    <div className="rd-order-id">{o.displayId}</div></div></div>
                    <div className="rd-order-meta">
                      <span>{REPORT_LABEL[o.reportType] ?? o.reportType}</span>
                      <span className="rd-order-dot">·</span>
                      <span>{TURN_LABEL[o.turnaround] ?? o.turnaround}</span>
                      <span className="rd-order-dot">·</span>
                      <span>Ordered {fmtDate(o.createdAt)}</span>
                      <span className="rd-order-dot">·</span>
                      <span>{o.priceUsd != null ? formatUsd(o.priceUsd) : "—"}</span>
                    </div>
                    <details className="rd-order-progress">
                      <summary>Track progress</summary>
                      <ReportProgress status={status} updatedAt={o.updatedAt}/>
                    </details>
                  </div>

                  <div className="rd-order-side">
                    <div className="rd-order-badges">
                      <span className={`rd-badge rd-badge-${meta.tone}`}>{friendlyStatus[status] ?? meta.label}</span>
                      <span
                        className={`rd-badge rd-badge-${o.paymentStatus === "PAID" ? "success" : o.paymentStatus === "REFUNDED" ? "muted" : "warning"}`}
                      >
                        {o.paymentStatus === "PAID" ? "Paid" : o.paymentStatus === "REFUNDED" ? "Refunded" : "Unpaid"}
                      </span>
                    </div>
                    {!isCompany && o.paymentStatus === "UNPAID" && o.status !== "CANCELLED" && (
                      <Link href={`/dashboard/pay/${o.id}`} className="nj2-btn nj2-btn-brand nj2-btn-sm">
                        Pay {o.priceUsd != null ? formatUsd(o.priceUsd) : ""}
                      </Link>
                    )}
                    {isCompany && o.paymentStatus !== "PAID" && o.status !== "CANCELLED" && (
                      <span className="rd-order-eta">Billed via invoice</span>
                    )}
                    {(o.status === "DELIVERED"||o.reportRevisions.length>0) && canDownload && onlineFiles.length > 0 ? (
                      <div className="rd-order-files">
                        {onlineFiles.map((d) =>
                          d.url ? (
                            <a key={d.id} href={d.url} className="rd-file-btn">
                              {d.type === "XACTIMATE_ESX" ? "ESX" : d.type}
                            </a>
                          ) : (
                            <span key={d.id} className="rd-file-btn" style={{ opacity: 0.5, cursor: "default" }}>
                              {d.type === "XACTIMATE_ESX" ? "ESX" : d.type}
                            </span>
                          )
                        )}
                      </div>
                    ) : (
                      <span className="rd-order-eta">
                        {status === "DELIVERED" && !canDownload ? "Pay to download" :
                          (status === "PENDING" || status === "MODELING" || status === "QA_REVIEW") && o.slaDueAt
                            ? `Target ${fmtDate(o.slaDueAt)}` : ""}
                      </span>
                    )}
                    {o.reportType === "3d-esx" && status!=="CANCELLED" && <span className="rd-order-eta">
                      {requestedSketch(o.notes)}: {sketchByOrder.get(o.id)==="handed_off"?"handoff confirmed by our team":"awaiting separate handoff"}
                    </span>}
                    <Link href={`/dashboard/orders/${o.id}`} className="nj2-btn nj2-btn-secondary rd-view-details">Order details <ChevronRight size={16} aria-hidden="true"/></Link>
                    {o.status === "DELIVERED" && <RevisionButton orderId={o.id} />}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {pages>1&&<nav className="rd-client-pagination" aria-label="Report pages">
          {page>1&&<a className="nj2-btn nj2-btn-secondary" href={reportsHref(view,q,page-1)}>Previous</a>}
          <span>Page {page} of {pages}</span>
          {page<pages&&<a className="nj2-btn nj2-btn-secondary" href={reportsHref(view,q,page+1)}>Next</a>}
        </nav>}
      </main>
    </div>
  );
}
