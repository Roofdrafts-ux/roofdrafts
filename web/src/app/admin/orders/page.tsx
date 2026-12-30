import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "@/components/admin/AdminNav";
import { AssignSelect } from "@/components/admin/AssignSelect";
import { STATUS_META } from "@/lib/orders";
import { SketchHandoff } from "@/components/admin/SketchHandoff";
import { SKETCH_HANDOFF_ACTION, requestedSketch, sketchHandoffState, type SketchHandoffState } from "@/lib/sketch-handoff";
import { ORDER_STAFF_ALERT, staffAlertLabel } from "@/lib/staff-alert-status";
import { fmtUsd, typeMeta, initials, avatarBucket, relTime } from "@/lib/admin-format";
import Link from "next/link";
import "../admin.css";
import type { OrderStatus, Prisma } from "@/generated/prisma/client";

export const metadata = { title: "Orders — Roofdrafts admin" };
export const dynamic = "force-dynamic";

const ALL_STATUSES: OrderStatus[] = [
  "PENDING", "MODELING", "QA_REVIEW", "DELIVERED",
  "REVISION_REQUESTED", "ON_HOLD", "CANCELLED",
];

function slaCell(d: Date | null, status: OrderStatus, now: Date) {
  if (!d || ["DELIVERED", "CANCELLED"].includes(status)) return <span className="rd-rel">—</span>;
  const label = new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const msLeft = d.getTime() - now.getTime();
  if (msLeft < 0) return <span className="rd-rel rd-sla-late">{label} · late</span>;
  if (msLeft < 2 * 3600 * 1000) return <span className="rd-rel rd-sla-soon">{label}</span>;
  return <span className="rd-rel">{label}</span>;
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string, sketch?: string, q?: string, unassigned?: string }>;
}) {
  const session = await requireRole("ADMIN");
  const now = new Date();
  const { status, sketch, q: input, unassigned } = await searchParams;
  const q = typeof input === "string" ? input.trim().slice(0, 100) : "";
  const unassignedOnly = unassigned === "1";
  const filter = ALL_STATUSES.includes(status as OrderStatus) ? (status as OrderStatus) : null;
  const sketchOnly = sketch==="1";
  const where: Prisma.OrderWhereInput = {
    ...(filter ? {status:filter} : {}),
    ...(sketchOnly ? {reportType:"3d-esx"} : {}),
    ...(unassignedOnly ? {assignedEstimatorId:null, ...(filter?{}:{status:{notIn:["DELIVERED","CANCELLED"]}})} : {}),
    ...(q ? { OR: [
      { displayId: { contains:q, mode:"insensitive" } },
      { address: { contains:q, mode:"insensitive" } },
      { user: { name: { contains:q, mode:"insensitive" } } },
      { organization: { name: { contains:q, mode:"insensitive" } } },
    ] } : {}),
  };
  const href = (params:{status?:OrderStatus,sketch?:boolean,unassigned?:boolean,q?:string}={})=>{
    const query = new URLSearchParams();
    if(params.status) query.set("status",params.status);
    if(params.sketch) query.set("sketch","1");
    if(params.unassigned) query.set("unassigned","1");
    if(params.q) query.set("q",params.q);
    return "/admin/orders"+(query.size ? "?"+query.toString() : "");
  };

  const [matches, orders, staff, workload, counts, unassignedActive, sketchCount] = await Promise.all([
    prisma.order.count({where}),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 80,
      include: {
        user: { select: { name: true, email: true } },
        assignedEstimator: { select: { name: true, email: true } },
        roofModel: { select: { isMock: true, aiDrafted: true } },
        organization: { select: { name: true, type: true } },
      },
    }),
    prisma.user.findMany({ where: { role: { in: ["ESTIMATOR", "ADMIN", "VENDOR", "QC_REVIEWER"] } }, select: { id: true, name: true, email: true, role: true } }),
    prisma.order.groupBy({
      by: ["assignedEstimatorId"],
      where: { status: { notIn: ["DELIVERED", "CANCELLED"] }, assignedEstimatorId: { not: null } },
      _count: { _all: true },
    }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.order.count({
      where: { status: { notIn: ["DELIVERED", "CANCELLED"] }, assignedEstimatorId: null },
    }),
    prisma.order.count({where:{reportType:"3d-esx"}}),
  ]);

  const alertRows = orders.length ? await prisma.auditLog.findMany({
    where: {action: ORDER_STAFF_ALERT, targetType: "order", targetId: {in: orders.map(o=>o.id)}},
    orderBy: [{createdAt:"desc"},{id:"desc"}], take: 160, select:{targetId:true,meta:true},
  }).catch(()=>[]) : [];
  const alertByOrder = new Map<string,string>();
  for (const row of alertRows)
    if(row.targetId && !alertByOrder.has(row.targetId)) alertByOrder.set(row.targetId,staffAlertLabel(row.meta));
  const sketchOrders=orders.filter(o=>o.reportType==="3d-esx");
  const handoffs=sketchOrders.length?await prisma.auditLog.findMany({
    where:{action:SKETCH_HANDOFF_ACTION,targetType:"order",targetId:{in:sketchOrders.map(o=>o.id)}},
    orderBy:[{createdAt:"desc"},{id:"desc"}],select:{meta:true,targetId:true},
  }):[];
  const sketchByOrder=new Map<string,SketchHandoffState>();
  for(const row of handoffs)if(row.targetId&&!sketchByOrder.has(row.targetId))sketchByOrder.set(row.targetId,sketchHandoffState(row.meta));
  const countByStatus = new Map<string, number>(counts.map((c) => [c.status, c._count._all]));
  const total = counts.reduce((s, c) => s + c._count._all, 0);
  const reviewers = staff.filter(s=>s.role==="QC_REVIEWER").map(s=>({id:s.id,label:s.name??s.email}));
  const estimators = staff.filter(s=>s.role!=="QC_REVIEWER").map((s) => ({ id: s.id, label: s.name ?? s.email }));
  const labelById = new Map(estimators.map((e) => [e.id, e.label]));
  const wl = workload
    .map((w) => ({
      id: w.assignedEstimatorId ?? "none",
      label: labelById.get(w.assignedEstimatorId ?? "") ?? "—",
      n: w._count._all,
    }))
    .sort((a, b) => b.n - a.n);

  return (
    <div className="rd-admin">
      <AdminNav active="orders" user={session.user.name ?? session.user.email} />
      <main className="rd-admin-main" id="admin-content" tabIndex={-1}>
        <p className="rd-admin-kicker">Operations</p>
        <h1 className="rd-admin-h1">Orders</h1>
        <p className="rd-admin-lede">
          Find and assign roof reports. Track due dates, PDF delivery, and editable sketches separately.
        </p>

        {/* Estimator workload */}
        <div className="rd-wl-row">
          <div className={`rd-wl ${unassignedActive ? "rd-wl-alert" : ""}`}>
            <div className="rd-wl-label">Unassigned active</div>
            <div className="rd-wl-n">{unassignedActive}</div>
          </div>
          {wl.map((w) => (
            <div key={w.id} className="rd-wl">
              <div className="rd-wl-label">{w.label}</div>
              <div className="rd-wl-n">{w.n}</div>
            </div>
          ))}
        </div>

        <section className="rd-control-panel" aria-label="Filter orders">
          <form className="rd-order-search" action="/admin/orders" method="get" role="search">
            {filter&&<input type="hidden" name="status" value={filter}/>}
            {sketchOnly&&<input type="hidden" name="sketch" value="1"/>}
            {unassignedOnly&&<input type="hidden" name="unassigned" value="1"/>}
            <label>Find an order
              <input name="q" type="search" defaultValue={q} maxLength={100} placeholder="Report #, property address, or customer" />
            </label>
            <button type="submit" className="nj2-btn nj2-btn-brand">Search</button>
            {q&&<a className="nj2-btn nj2-btn-secondary" href={href({status:filter??undefined,sketch:sketchOnly,unassigned:unassignedOnly})}>Clear search</a>}
          </form>
          <nav className="rd-filterbar" aria-label="Order queue views">
            <Link aria-current={!filter&&!sketchOnly&&!unassignedOnly?"page":undefined} href={href({q})} className={`rd-filter ${!filter&&!sketchOnly&&!unassignedOnly?"rd-filter-active":""}`}>
              All orders <span className="rd-filter-n">{total}</span>
            </Link>
            <Link aria-current={unassignedOnly?"page":undefined} href={href({q,unassigned:true})} className={`rd-filter ${unassignedOnly?"rd-filter-active":""}`}>
              Unassigned <span className="rd-filter-n">{unassignedActive}</span>
            </Link>
            <Link aria-current={sketchOnly?"page":undefined} href={href({q,sketch:true})} className={`rd-filter ${sketchOnly?"rd-filter-active":""}`}>
              Editable sketches <span className="rd-filter-n">{sketchCount}</span>
            </Link>
            {ALL_STATUSES.flatMap(s=>{
              const n=countByStatus.get(s)??0;
              return n||filter===s ? [<Link aria-current={filter===s&&!sketchOnly&&!unassignedOnly?"page":undefined} key={s}
                href={href({q,status:s})} className={`rd-filter ${filter===s&&!sketchOnly&&!unassignedOnly?"rd-filter-active":""}`}>
                {STATUS_META[s].label} <span className="rd-filter-n">{n}</span>
              </Link>] : [];
            })}
          </nav>
        </section>
        <p className="rd-admin-note" role="status">{matches>orders.length?`Showing the latest ${orders.length} of ${matches} matching orders`:`${matches} matching order${matches===1?"":"s"}`}.
          {sketchOnly?" PDF status and sketch handoff are separate.":""}
        </p>
        {orders.length === 0 ? (
          <div className="rd-empty-state">
            <p className="rd-empty-state-title">No orders match</p>
            <p className="rd-empty-state-hint">Try a different search or choose All orders.</p>
          </div>
        ) : (
          <div className="rd-table-scroll orders-table" aria-label="Orders queue" role="region" tabIndex={0}><table className="rd-admin-table">
            <thead>
              <tr>
                <th scope="col">Report &amp; property</th><th scope="col">Status</th><th scope="col">Due</th><th scope="col">Estimator</th><th scope="col">Customer</th>
                <th scope="col" style={{ textAlign: "right" }}>Price</th><th scope="col">Payment</th><th scope="col">Model</th><th scope="col">Team alert</th><th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const meta = STATUS_META[o.status as OrderStatus];
                const t = typeMeta(o.reportType);
                const customer = o.organization?.type === "COMPANY"
                  ? o.organization.name
                  : (o.user.name ?? o.user.email);
                const model = !o.roofModel
                  ? <span className="rd-dim">—</span>
                  : o.roofModel.isMock
                    ? <span className="rd-badge rd-badge-muted">mock</span>
                    : o.roofModel.aiDrafted
                      ? <span className="rd-badge rd-badge-warning">AI draft</span>
                      : <span className="rd-badge rd-badge-success">verified</span>;
                return (
                  <tr key={o.id}>
                    <td className="rd-order-property">
                      <strong className="rd-mono" title={`placed ${relTime(o.createdAt, now)}`}>{o.displayId}</strong>
                      <span className={`rd-type ${t.cls}`}>{t.label}</span>
                      <span className="rd-order-address">{o.address}</span>
                    </td>
                    <td><span className={`rd-badge rd-badge-${meta.tone}`}>{meta.label}</span>
                      {o.reportType==="3d-esx" && o.status!=="CANCELLED" && <SketchHandoff
                        key={o.id+":"+sketchByOrder.get(o.id)} orderId={o.id} format={requestedSketch(o.notes)} state={sketchByOrder.get(o.id)??"waiting"}/>}
                    </td>
                    <td>{slaCell(o.slaDueAt, o.status as OrderStatus, now)}</td>
                    <td><AssignSelect orderId={o.id} current={o.assignedEstimatorId} estimators={estimators} /><AssignSelect orderId={o.id} current={o.assignedReviewerId} estimators={reviewers} reviewer /></td>
                    <td>
                      <span className="rd-id">
                        <span className={`rd-avatar rd-av-${avatarBucket(o.user.email)}`}>
                          {initials(o.user.name, o.user.email)}
                        </span>
                        <span className="rd-id-name">{customer}</span>
                      </span>
                    </td>
                    <td className="rd-num">{fmtUsd(o.priceUsd)}</td>
                    <td>
                      <span className={`rd-pay ${o.paymentStatus === "PAID" ? "rd-pay-paid" : o.paymentStatus === "REFUNDED" ? "rd-pay-refund" : "rd-pay-unpaid"}`}>
                        {o.paymentStatus === "PAID" ? "Paid" : o.paymentStatus === "REFUNDED" ? "Refunded" : "Unpaid"}
                      </span>
                    </td>
                    <td>{model}</td>
                    <td>{alertByOrder.get(o.id) ?? "Not recorded"}</td>
                    <td><Link href={`/estimator/${o.id}`} className="nj2-btn nj2-btn-secondary rd-order-shortcut">Manage order</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </main>
    </div>
  );
}
