import { requireOrg } from "@/lib/org";
import { prisma } from "@/lib/prisma";
import { monthlyUnbilledOrders } from "@/lib/billing";
import { billingMonthAt, billingPeriod, invoiceBillingMonth } from "@/lib/monthly-billing-policy";
import { ClientPortalNav } from "@/components/dashboard/ClientPortalNav";
import "../dashboard.css";
import "../../admin/admin.css";

export const metadata = { title: "Billing — Roofdrafts" };
export const dynamic = "force-dynamic";

const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
const fmt = (d: Date | null) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

export default async function CustomerBillingPage() {
  const { session, membership } = await requireOrg("ADMIN");
  const isCompany = membership.orgType === "COMPANY";

  const invoices = isCompany
    ? await prisma.invoice.findMany({
        where: { organizationId: membership.organizationId, status: { in: ["SENT", "PAID"] } },
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { orders: true } } },
      })
    : [];
  const currentMonth = billingMonthAt(new Date());
  const pending = isCompany ? await monthlyUnbilledOrders([membership.organizationId], billingPeriod(currentMonth)!) : [];

  return (
    <div className="rd-dash">
      <ClientPortalNav active="billing" membership={membership} user={session.user.name??session.user.email}/>
      <main className="rd-dash-main" id="client-main" tabIndex={-1}>
        <h1 className="rd-dash-h1">{membership.orgName} · Billing</h1>
        {isCompany && <section aria-label="Completed orders awaiting invoice" style={{marginTop: 18, marginBottom: 18}}>
          <h2>Completed orders this month</h2>
          <p className="rd-dash-sub">{currentMonth} · Central time. These unbilled orders are not a payment request.</p>
          {pending.length ? <><ul>{pending.map(o=><li key={o.id}>{o.displayId} · {usd(o.priceUsd)}</li>)}</ul>
            <p>Subtotal before any invoice adjustments: <strong>{usd(pending.reduce((sum,o)=>sum+o.priceUsd,0))}</strong></p></>
            : <p>No completed orders awaiting an invoice for this month.</p>}
        </section>}
        {!isCompany ? (
          <p className="rd-dash-sub" style={{ marginTop: 8 }}>
            Individual accounts pay per report at checkout — there are no invoices to show. Switch to a
            company account for consolidated invoicing.
          </p>
        ) : invoices.length === 0 ? (
          <p className="rd-dash-sub" style={{ marginTop: 8 }}>
            No invoices yet. As your team orders reports, we&apos;ll roll them into a consolidated invoice.
          </p>
        ) : (
          <div className="rd-client-table" role="region" aria-label="Company invoices" tabIndex={0}><table className="rd-admin-table">
            <thead>
              <tr><th>Invoice</th><th>Billing month</th><th>Orders</th><th>Total</th><th>Status</th><th>Due</th><th>Download</th></tr>
            </thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id}>
                  <td className="rd-mono">{i.number}</td>
                  <td>{invoiceBillingMonth(i.notes) ?? "—"}</td>
                  <td className="rd-dim">{i._count.orders}</td>
                  <td>{usd(i.totalUsd)}</td>
                  <td><span className={`rd-badge rd-badge-${i.status==="PAID"?"success":"info"}`}>{i.status==="PAID"?"Paid":"Issued"}</span></td>
                  <td className="rd-dim">{fmt(i.dueAt)}</td>
                  <td><a href={`/api/invoices/${i.id}/pdf`} target="_blank" rel="noreferrer" style={{ color: "var(--nj2-brand-600,#A2451F)", fontWeight: 600, textDecoration: "none" }}>PDF ↗</a></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </main>
    </div>
  );
}
