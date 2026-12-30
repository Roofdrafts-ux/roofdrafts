import Link from "next/link";
import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { RoleSelect } from "@/components/admin/RoleSelect";
import { AdminNav } from "@/components/admin/AdminNav";
import { AddUserForm } from "@/components/admin/AddUserForm";
import { initials, avatarBucket, relTime } from "@/lib/admin-format";
import type { Prisma, Role } from "@/generated/prisma/client";
import "../admin.css";

export const metadata = { title: "Users — Roofdrafts admin" };
export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin", ESTIMATOR: "Employee", VENDOR: "Vendor", QC_REVIEWER: "QC reviewer", CUSTOMER: "Customer",
};
const DAY = 86_400_000;
const PAGE_SIZE = 50;
const DATE_TIME = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});
const DATE = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const VIEWS = ["all", "customers", "staff", "test"] as const;
const ACTIVITIES = ["any", "week", "month", "inactive", "unrecorded"] as const;
const CONSENTS = ["any", "eligible", "unrecorded", "declined"] as const;
const SORTS = ["login", "joined", "name"] as const;

function option<T extends string>(value: string | undefined, values: readonly T[], fallback: T): T {
  return values.includes(value as T) ? value as T : fallback;
}

export default async function AdminUsersPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireRole("ADMIN");
  const now = new Date();
  const week = new Date(now.getTime() - 7 * DAY);
  const month = new Date(now.getTime() - 30 * DAY);
  const input = await searchParams;
  const param = (key: string) => typeof input[key] === "string" ? input[key] as string : undefined;
  const view = option(param("view"), VIEWS, "all");
  const activity = option(param("activity"), ACTIVITIES, "any");
  const consent = option(param("consent"), CONSENTS, "any");
  const sort = option(param("sort"), SORTS, "login");
  const q = (param("q") ?? "").trim().slice(0, 100);
  const requestedPage = Math.max(1, Math.min(10000, Number(param("page")) || 1));
  const page = Math.floor(requestedPage);

  const liveCustomer: Prisma.UserWhereInput = { role: "CUSTOMER", isTestAccount: false };
  const eligible: Prisma.UserWhereInput = {
    ...liveCustomer, emailVerified: { not: null }, marketingEmailOptIn: true,
    marketingEmailConsentAt: { not: null },
  };

  const where: Prisma.UserWhereInput = {
    AND: [
      view === "test" ? { isTestAccount: true } : { isTestAccount: false },
      view === "customers" ? { role: "CUSTOMER" } : view === "staff" ? { role: { not: "CUSTOMER" } } : {},
      activity === "week" ? { lastLoginAt: { gte: week } } :
        activity === "month" ? { lastLoginAt: { gte: month } } :
        activity === "inactive" ? { lastLoginAt: { lt: month } } :
        activity === "unrecorded" ? { lastLoginAt: null } : {},
      consent === "eligible" ? eligible :
        consent === "unrecorded" ? { ...liveCustomer, marketingEmailConsentAt: null } :
        consent === "declined" ? { ...liveCustomer, marketingEmailConsentAt: { not: null }, marketingEmailOptIn: false } : {},
      q ? { OR: [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { companyName: { contains: q, mode: "insensitive" } },
      ] } : {},
    ],
  };
  const orderBy: Prisma.UserOrderByWithRelationInput[] =
    sort === "joined" ? [{ createdAt: "desc" }, { id: "asc" }] :
    sort === "name" ? [{ name: { sort: "asc", nulls: "last" } }, { email: "asc" }] :
    [{ lastLoginAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }, { id: "asc" }];

  const [matchCount, customers, staff, activeCustomers, eligibleCustomers, testAccounts] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.count({ where: liveCustomer }),
    prisma.user.count({ where: { role: { not: "CUSTOMER" }, isTestAccount: false } }),
    prisma.user.count({ where: { ...liveCustomer, lastLoginAt: { gte: month } } }),
    prisma.user.count({ where: eligible }),
    prisma.user.count({ where: { isTestAccount: true } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(matchCount / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const users = await prisma.user.findMany({
    where, orderBy, skip: (currentPage - 1) * PAGE_SIZE, take: PAGE_SIZE,
    select: {
      id: true, name: true, email: true, role: true, createdAt: true,
      accountType: true, companyName: true, leadStatus: true,
      lastLoginAt: true, loginCount: true, isTestAccount: true,
      emailVerified: true, marketingEmailOptIn: true, marketingEmailConsentAt: true,
      orders: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      _count: { select: { orders: true, assignedOrders: true } },
    },
  });
  const pageHref = (next: number) => "/admin/users?" + new URLSearchParams({
    view, activity, consent, sort, q, page: String(next),
  }).toString();

  return (
    <div className="rd-admin">
      <AdminNav active="users" user={session.user.name ?? session.user.email} />
      <main className="rd-admin-main" id="admin-content" tabIndex={-1}>
        <p className="rd-admin-kicker">Customers & finance</p>
        <div className="rd-users-header">
          <div>
            <h1 className="rd-admin-h1">Users <span className="rd-admin-count">{customers + staff}</span></h1>
            <p className="rd-admin-lede">Manage account access and customer engagement. Activity is recorded from the first successful sign-in after tracking starts.</p>
          </div>
          <AddUserForm />
        </div>

        <div className="rd-users-metrics" aria-label="Account overview">
          {[
            ["Customers", customers, "all customer accounts"],
            ["Active customers", activeCustomers, "signed in within 30 days"],
            ["Marketing eligible", eligibleCustomers, "verified email and opt-in"],
            ["Team", staff, "all staff roles"],
            ["Internal tests", testAccounts, "excluded from customer metrics"],
          ].map(([label, value, hint]) => (
            <div className="rd-users-metric" key={label}>
              <span>{label}</span><strong>{value}</strong><small>{hint}</small>
            </div>
          ))}
        </div>

        <form className="rd-users-filters" action="/admin/users" method="get" aria-label="Filter users">
          <label className="rd-users-search">Search<input name="q" defaultValue={q} placeholder="Name, email or company" type="search" /></label>
          <label>Accounts<select name="view" defaultValue={view}>
            <option value="all">All live accounts</option><option value="customers">Customers</option>
            <option value="staff">Team</option><option value="test">Internal tests</option>
          </select></label>
          <label>Last sign-in<select name="activity" defaultValue={activity}>
            <option value="any">Any activity</option><option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option><option value="inactive">Over 30 days ago</option>
            <option value="unrecorded">No recorded sign-in</option>
          </select></label>
          <label>Marketing permission<select name="consent" defaultValue={consent}>
            <option value="any">Any status</option><option value="eligible">Eligible customers</option>
            <option value="unrecorded">Consent unrecorded</option><option value="declined">Opted out</option>
          </select></label>
          <label>Sort by<select name="sort" defaultValue={sort}>
            <option value="login">Most recent sign-in</option><option value="joined">Newest joined</option>
            <option value="name">Name</option>
          </select></label>
          <div className="rd-users-filter-actions"><button className="rd-adduser-submit" type="submit">Apply</button><Link className="rd-filter" href="/admin/users">Clear</Link></div>
        </form>
        <div className="rd-users-result">
          <span>{matchCount ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, matchCount)} of {matchCount} accounts</span>
          <span>Times shown in UTC</span>
        </div>
        <div className="rd-table-scroll rd-users-table" aria-label="Users and activity" role="region" tabIndex={0}>
          <table className="rd-admin-table" role="table">
            <thead><tr><th>User</th><th>Company / type</th><th>Joined</th><th>Last sign-in</th>
              <th style={{ textAlign: "right" }}>Sign-ins</th><th>Orders / last order</th><th>Marketing</th><th>Role</th></tr></thead>
            <tbody>
              {users.map(u => {
                const lastOrder = u.orders[0]?.createdAt;
                const permission = u.isTestAccount || u.role !== "CUSTOMER" ? "Not eligible" :
                  u.marketingEmailOptIn && u.marketingEmailConsentAt ? (u.emailVerified ? "Eligible" : "Email unverified") :
                  u.marketingEmailConsentAt ? "Opted out" : "Consent unrecorded";
                return (
                  <tr key={u.id}>
                    <td data-label="User"><span className="rd-id">
                      <span className={`rd-avatar rd-av-${avatarBucket(u.email)}`}>{initials(u.name, u.email)}</span>
                      <span className="rd-users-identity"><Link className="rd-id-name rd-user-profile-link" href={`/admin/users/${u.id}`}>{u.name ?? "Unnamed account"}</Link>
                        {u.id === session.user.id && <span className="rd-badge rd-badge-accent">You</span>}
                        {u.isTestAccount && <span className="rd-badge rd-badge-muted">Test</span>}
                        <span className="rd-id-sub">{u.email}</span></span>
                    </span></td>
                    <td data-label="Company / type"><span>{u.accountType === "company" ? u.companyName ?? "Company" : "Individual"}</span>
                      {u.leadStatus && <small className="rd-users-secondary">Lead: {u.leadStatus.toLowerCase()}</small>}</td>
                    <td data-label="Joined"><time dateTime={u.createdAt.toISOString()}>{DATE.format(u.createdAt)}</time></td>
                    <td data-label="Last sign-in">{u.lastLoginAt ? <><strong>{relTime(u.lastLoginAt, now)}</strong>
                      <time className="rd-users-secondary" dateTime={u.lastLoginAt.toISOString()}>{DATE_TIME.format(u.lastLoginAt)}</time></> :
                      <span className="rd-dim">No recorded sign-in</span>}</td>
                    <td data-label="Sign-ins" className="rd-num">{u.loginCount}</td>
                    <td data-label="Orders / last order">{u.role === "CUSTOMER" ? <>{u._count.orders} {u._count.orders === 1 ? "order" : "orders"}
                      {lastOrder && <time className="rd-users-secondary" dateTime={lastOrder.toISOString()}>{DATE.format(lastOrder)}</time>}</> :
                      <>{u._count.assignedOrders} assigned</>}</td>
                    <td data-label="Marketing"><span className={`rd-badge rd-badge-${permission === "Eligible" ? "info" : "muted"}`}>{permission}</span>
                      {u.marketingEmailConsentAt && <time className="rd-users-secondary" dateTime={u.marketingEmailConsentAt.toISOString()}>{DATE.format(u.marketingEmailConsentAt)}</time>}</td>
                    <td data-label="Role"><span className="rd-users-secondary">{ROLE_LABEL[u.role]}</span>
                      <RoleSelect userId={u.id} role={u.role} self={u.id === session.user.id} label={u.name ?? u.email} /></td>
                  </tr>
                );
              })}
              {users.length === 0 && <tr><td colSpan={8} className="rd-users-empty">No accounts match these filters. <Link href="/admin/users">Clear filters</Link></td></tr>}
            </tbody>
          </table>
        </div>
        {pageCount > 1 && <nav className="rd-users-pagination" aria-label="User list pages">
          {currentPage > 1 && <Link className="rd-filter" href={pageHref(currentPage - 1)}>Previous</Link>}
          <span>Page {currentPage} of {pageCount}</span>
          {currentPage < pageCount && <Link className="rd-filter" href={pageHref(currentPage + 1)}>Next</Link>}
        </nav>}
      </main>
    </div>
  );
}
