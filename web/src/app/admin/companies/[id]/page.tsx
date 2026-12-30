import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminNav } from "@/components/admin/AdminNav";
import { requireRole } from "@/lib/auth-helpers";
import { fmtUsd } from "@/lib/admin-format";
import { STATUS_META } from "@/lib/orders";
import { prisma } from "@/lib/prisma";
import type { OrderStatus } from "@/generated/prisma/enums";
import "../../admin.css";
import "../companies.css";

export const metadata = { title: "Company details — Roofdrafts admin" };
export const dynamic = "force-dynamic";

const statuses: OrderStatus[] = ["PENDING", "MODELING", "QA_REVIEW", "REVISION_REQUESTED", "ON_HOLD", "DELIVERED", "CANCELLED"];

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole("ADMIN");
  const { id } = await params;
  if (!/^[\w-]{1,128}$/.test(id)) notFound();
  const company = await prisma.organization.findFirst({
    where: { id, type: "COMPANY" },
    select: {
      id: true, name: true,
      members: {
        orderBy: { createdAt: "asc" },
        select: { id: true, role: true, user: { select: { name: true, email: true, leadStatus: true } } },
      },
    },
  });
  if (!company) notFound();
  const invoiceScope = { organizationId: company.id, status: { in: ["SENT", "PAID"] as ("SENT" | "PAID")[] } };
  const [counts, invoices, invoiceSummary] = await Promise.all([
    prisma.order.groupBy({ by: ["status"], where: { organizationId: company.id }, _count: { _all: true } }),
    prisma.invoice.findMany({
      where: invoiceScope,
      orderBy: [{ sentAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "asc" }],
      take: 20,
      select: { id: true, number: true, status: true, totalUsd: true, dueAt: true, _count: { select: { orders: true } } },
    }),
    prisma.invoice.groupBy({ by: ["status"], where: invoiceScope, _count: { _all: true }, _sum: { totalUsd: true } }),
  ]);
  const countByStatus = new Map(counts.map((row) => [row.status, row._count._all]));
  const orderCount = counts.reduce((sum, row) => sum + row._count._all, 0);
  const bill = new Map(invoiceSummary.map((row) => [row.status, row]));
  const invoiceCount = invoiceSummary.reduce((sum, row) => sum + row._count._all, 0);
  const ordersHref = "/admin/orders?" + new URLSearchParams({ q: company.name });
  const memberHadLead = company.members.some((member) => member.user.leadStatus !== null);

  return (
    <div className="rd-admin">
      <AdminNav active="companies" user={session.user.name ?? session.user.email} />
      <main className="rd-admin-main rd-companies" id="admin-content" tabIndex={-1}>
        <nav aria-label="Company breadcrumb"><Link href="/admin/companies">All companies</Link></nav>
        <p className="rd-admin-kicker">Company account</p>
        <h1 className="rd-admin-h1">{company.name}</h1>
        <nav className="rd-company-links" aria-label="Go to related admin areas">
          <Link href="/admin/users">Manage users</Link>
          <Link href={ordersHref}>Search orders by company name</Link>
          {memberHadLead && <Link href="/admin/leads">Open lead pipeline</Link>}
          <Link href="/admin/billing">Open billing console</Link>
        </nav>

        <section className="rd-company-block" aria-labelledby="company-members">
          <h2 id="company-members">Members ({company.members.length})</h2>
          {company.members.length === 0 ? <p>No members yet.</p> :
            <div className="rd-table-scroll" role="region" aria-labelledby="company-members" tabIndex={0}>
              <table className="rd-admin-table">
                <thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Company role</th><th scope="col">Lead stage</th></tr></thead>
                <tbody>{company.members.map(({ id: memberId, role, user }) => (
                  <tr key={memberId}><th scope="row">{user.name ?? user.email}</th><td>{user.email}</td><td>{role.toLowerCase()}</td><td>{user.leadStatus?.toLowerCase() ?? "—"}</td></tr>
                ))}</tbody>
              </table>
            </div>}
        </section>

        <section className="rd-company-block" aria-labelledby="company-orders">
          <h2 id="company-orders">Orders ({orderCount})</h2>
          <dl className="rd-company-stats">{statuses.map((status) => (
            <div key={status}><dt>{STATUS_META[status].label}</dt><dd>{countByStatus.get(status) ?? 0}</dd></div>
          ))}</dl>
        </section>

        <section className="rd-company-block" aria-labelledby="company-invoices">
          <h2 id="company-invoices">Issued invoices ({invoiceCount})</h2>
          <dl className="rd-company-stats">
            <div><dt>Sent, not marked paid</dt><dd>{fmtUsd(bill.get("SENT")?._sum.totalUsd ?? 0)}</dd></div>
            <div><dt>Marked paid</dt><dd>{fmtUsd(bill.get("PAID")?._sum.totalUsd ?? 0)}</dd></div>
          </dl>
          <p>Shows sent and paid invoices only. Drafts and voided invoices are excluded.</p>
          {invoiceCount > invoices.length && <p>Showing the latest {invoices.length} issued invoices.</p>}
          {invoices.length > 0 &&
            <div className="rd-table-scroll" role="region" aria-labelledby="company-invoices" tabIndex={0}>
              <table className="rd-admin-table">
                <thead><tr><th scope="col">Invoice</th><th scope="col">Status</th><th scope="col">Orders</th><th scope="col">Amount</th><th scope="col">Due (UTC)</th></tr></thead>
                <tbody>{invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <th scope="row">{invoice.number}</th><td>{invoice.status === "PAID" ? "Paid" : "Sent"}</td>
                    <td>{invoice._count.orders}</td><td>{fmtUsd(invoice.totalUsd)}</td>
                    <td>{invoice.dueAt ? <time dateTime={invoice.dueAt.toISOString()}>{invoice.dueAt.toLocaleDateString("en-US", { timeZone: "UTC" })}</time> : "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>}
        </section>
      </main>
    </div>
  );
}
