import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminNav } from "@/components/admin/AdminNav";
import { UserEmailAction } from "@/components/admin/UserEmailAction";
import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { billingOwnerScope, openInvoice, usd } from "@/lib/admin-user-profile";
import "../../admin.css";

export const metadata = { title: "User details | RoofDrafts admin" };
export const dynamic = "force-dynamic";
const date = (value: Date) => value.toISOString().slice(0, 10);

export default async function AdminUserDetail({ params }: { params: Promise<{ userId: string }> }) {
  const session = await requireRole("ADMIN");
  const { userId } = await params;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, name: true, email: true, emailVerified: true, role: true, companyName: true, createdAt: true, lastLoginAt: true, loginCount: true, isTestAccount: true, marketingEmailOptIn: true, marketingEmailConsentAt: true,
      accounts: { where: { provider: "credentials", access_token: { not: null } }, select: { id: true }, take: 1 },
      memberships: { orderBy: { createdAt: "desc" }, take: 25, select: { id: true, role: true, organization: { select: { name: true } } } },
      _count: { select: { orders: true, assignedOrders: true } },
      orders: { orderBy: { createdAt: "desc" }, take: 10, select: {
        id: true, displayId: true, status: true, paymentStatus: true, createdAt: true,
      } },
    },
  });
  if (!user) notFound();
  const billingFilter = { ...openInvoice, ...billingOwnerScope(userId) };
  const [invoices, balance, history] = await Promise.all([
    user.role === "CUSTOMER" && !user.isTestAccount ? prisma.invoice.findMany({
      where: billingFilter, orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }], take: 25,
      select: { id: true, number: true, totalUsd: true, dueAt: true, organization: { select: { name: true } } },
    }) : [],
    user.role === "CUSTOMER" && !user.isTestAccount ? prisma.invoice.aggregate({
      where: billingFilter, _sum: { totalUsd: true }, _count: true,
    }) : null,
    prisma.auditLog.findMany({
      where: { action: { startsWith: "admin.user.email." }, meta: { path: ["userId"], equals: userId } },
      orderBy: { createdAt: "desc" }, take: 12, select: { id: true, action: true, createdAt: true },
    }),
  ]);

  return <div className="rd-admin">
    <AdminNav active="users" user={session.user.name ?? session.user.email} />
    <main className="rd-admin-main" id="admin-content" tabIndex={-1}>
      <Link href="/admin/users" className="rd-user-profile-link">← All users</Link>
      <p className="rd-admin-kicker">Customers &amp; finance / Account profile</p>
      <h1 className="rd-admin-h1">{user.name ?? user.email}</h1>
      <p className="rd-admin-lede">{user.email} <span className="rd-badge rd-badge-info">{user.role.toLowerCase()}</span></p>
      <div className="rd-user-overview">
        <section className="rd-user-panel">
          <h2>Account details</h2>
          <dl className="rd-user-facts">
            <dt>Joined (UTC)</dt><dd>{date(user.createdAt)}</dd>
            <dt>Last sign-in (UTC)</dt><dd>{user.lastLoginAt ? user.lastLoginAt.toISOString().replace("T", " ").slice(0, 16) : "No recorded sign-in"}</dd>
            <dt>Successful sign-ins</dt><dd>{user.loginCount}</dd>
            <dt>Marketing preference</dt><dd>{user.isTestAccount || user.role !== "CUSTOMER" ? "Not eligible" : user.marketingEmailOptIn && user.marketingEmailConsentAt ? (user.emailVerified ? "Eligible" : "Email unverified") : user.marketingEmailConsentAt ? "Opted out" : "Consent unrecorded"}</dd>
            <dt>Company</dt><dd>{user.companyName ?? "Not provided"}</dd>
            <dt>Email</dt><dd>{user.emailVerified ? "Verified" : "Not verified"}</dd>
            <dt>Organization memberships</dt><dd>{user.memberships.length ? user.memberships.map(m => <div key={m.id}>{m.organization.name} · {m.role.toLowerCase()}</div>) : "None"}</dd>
          </dl>
        </section>
        <section className="rd-user-panel">
          <h2>Account access</h2>
          <p>{user.accounts.length ? "Send the existing one-time password reset link. This does not change their password." : "This account has no RoofDrafts password to reset."}</p>
          {!user.isTestAccount && user.accounts.length > 0 && <UserEmailAction action="password-reset" userId={userId} recipient={user.email} />}
        </section>
      </div>
      <section className="rd-user-panel">
        <h2>Open invoices · {usd(balance?._sum.totalUsd ?? 0)}</h2>
        <p>Only issued, unpaid invoices for organizations this customer owns can receive reminders. Drafts and unbilled orders are excluded.</p>
        {invoices.length ? <div className="rd-table-scroll" aria-label="Open invoices" role="region" tabIndex={0}>
          <table className="rd-admin-table rd-user-mobile-table"><thead><tr><th>Invoice</th><th>Organization</th><th>Due (UTC)</th><th>Amount</th><th>Action</th></tr></thead>
            <tbody>{invoices.map(i => <tr key={i.id}><td data-label="Invoice">{i.number}</td><td data-label="Organization">{i.organization.name}</td><td data-label="Due (UTC)">{i.dueAt ? date(i.dueAt) : "Not set"}</td>
              <td data-label="Amount">{usd(i.totalUsd)}</td><td><UserEmailAction action="payment-reminder" recipient={user.email} userId={userId}
                invoiceId={i.id} invoiceNumber={i.number} amountCents={i.totalUsd} amount={usd(i.totalUsd)} /></td></tr>)}</tbody>
          </table>
        </div> : <p>No eligible open invoices.</p>}
        {balance && balance._count > invoices.length && <p>Showing {invoices.length} of {balance._count} open invoices.</p>}
      </section>
      <section className="rd-user-panel">
        <h2>Recent orders</h2><p>{user._count.orders} placed · {user._count.assignedOrders} assigned</p>
        {user.orders.length ? <div className="rd-table-scroll" aria-label="Recent orders" role="region" tabIndex={0}>
          <table className="rd-admin-table rd-user-mobile-table"><thead><tr><th>Order</th><th>Placed (UTC)</th><th>Status</th><th>Payment</th></tr></thead>
            <tbody>{user.orders.map(o => <tr key={o.id}><td data-label="Order"><Link className="rd-user-profile-link" href={`/admin/orders?q=${encodeURIComponent(o.displayId)}`}>{o.displayId}</Link></td>
              <td data-label="Placed (UTC)">{date(o.createdAt)}</td><td data-label="Status">{o.status.toLowerCase().replaceAll("_", " ")}</td><td data-label="Payment">{o.paymentStatus.toLowerCase()}</td></tr>)}</tbody>
          </table>
        </div> : <p>No orders placed.</p>}
      </section>
      <section className="rd-user-panel">
        <h2>Email activity</h2>
        {history.length ? <ul>{history.map(event => {
          const [, , , action, outcome] = event.action.split(".");
          return <li key={event.id}>{event.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC · {action.replaceAll("-", " ")} · {outcome === "accepted" ? "accepted by provider" : outcome === "test" ? "test mode (not sent)" : outcome}</li>;
        })}</ul> : <p>No admin account emails recorded.</p>}
      </section>
    </main>
  </div>;
}
