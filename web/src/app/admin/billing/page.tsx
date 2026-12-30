import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { monthlyUnbilledOrders } from "@/lib/billing";
import { billingMonthAt, billingPeriod, defaultClosedMonth, invoiceBillingMonth } from "@/lib/monthly-billing-policy";

import { BillingConsole } from "@/components/admin/BillingConsole";

import "../admin.css";
import { AdminNav } from "@/components/admin/AdminNav";

export const metadata = { title: "Billing — Roofdrafts admin" };
export const dynamic = "force-dynamic";

export default async function AdminBillingPage({searchParams}: {searchParams:Promise<{month?:string|string[]}>}) {
  const session = await requireRole("ADMIN");

  const companies = await prisma.organization.findMany({
    where: { type: "COMPANY" },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
  const now = new Date();
  const currentMonth = billingMonthAt(now);
  const requested = (await searchParams).month;
  const parsed = billingPeriod(requested);
  const period = parsed && parsed.start <= now ? parsed : billingPeriod(defaultClosedMonth(now))!;
  const ready = await monthlyUnbilledOrders(companies.map(c=>c.id), period);
  const byOrg = new Map<string,{count:number;total:number}>();
  for (const item of ready) {
    const stats = byOrg.get(item.organizationId) ?? { count: 0, total: 0 };
    byOrg.set(item.organizationId, { count: stats.count + 1, total: stats.total + item.priceUsd });
  }
  const companyRows = companies.map((c) => ({
    id: c.id,
    name: c.name,
    unbilledCount: byOrg.get(c.id)?.count ?? 0,
    unbilledTotalUsd: byOrg.get(c.id)?.total ?? 0,
  }));

  const invs = await prisma.invoice.findMany({
    orderBy: { createdAt: "desc" },
    include: { organization: { select: { name: true } }, _count: { select: { orders: true } } },
  });
  const invoiceRows = invs.map((i) => ({
    id: i.id,
    number: i.number,
    orgName: i.organization.name,
    status: i.status,
    totalUsd: i.totalUsd,
    orderCount: i._count.orders,
    createdAt: i.createdAt.toISOString(),
    billingMonth: invoiceBillingMonth(i.notes),
  }));

  return (
    <div className="rd-admin">
      <AdminNav active="billing" user={session.user.name ?? session.user.email} />

      <main className="rd-admin-main" id="admin-content" tabIndex={-1}>
        <p className="rd-admin-kicker">Customers & finance</p>
        <h1 className="rd-admin-h1">Billing</h1>
        <p className="rd-admin-empty" style={{ marginTop: -8, marginBottom: 24 }}>
          Completed company orders accrue in the month they are delivered. A PDF plus an editable sketch
          counts only after both are delivered. Review one draft per closed month before sending it.
        </p>
        <form action="/admin/billing" method="get" style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap", marginBottom: 20 }}>
          <label>Billing month (Central time)<br/><input type="month" name="month" required defaultValue={period.month} max={currentMonth}/></label>
          <button type="submit" className="nj2-btn nj2-btn-sm">View month</button>
        </form>
        <BillingConsole companies={companyRows} invoices={invoiceRows} month={period.month} closed={period.end <= now} />
      </main>
    </div>
  );
}
