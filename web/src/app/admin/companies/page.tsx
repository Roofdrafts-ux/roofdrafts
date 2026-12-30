import Link from "next/link";
import { AdminNav } from "@/components/admin/AdminNav";
import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import "../admin.css";
import "./companies.css";

export const metadata = { title: "Companies — Roofdrafts admin" };
export const dynamic = "force-dynamic";
const href = "/admin/companies";
const pageSize = 30;

export default async function CompaniesPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  const session = await requireRole("ADMIN");
  const { q: input, page: inputPage } = await searchParams;
  const q = typeof input === "string" ? input.trim().slice(0, 100) : "";
  const where = { type: "COMPANY" as const, ...(q ? { name: { contains: q, mode: "insensitive" as const } } : {}) };
  const total = await prisma.organization.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = typeof inputPage === "string" && /^[1-9]\d{0,6}$/.test(inputPage) ? Math.min(Number(inputPage), pages) : 1;
  const companies = await prisma.organization.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: { id: true, name: true, createdAt: true, _count: { select: { members: true, orders: true } } },
  });
  const pageHref = (target: number) => href + "?" + new URLSearchParams({ q, page: String(target) });

  return (
    <div className="rd-admin">
      <AdminNav active="companies" user={session.user.name ?? session.user.email} />
      <main className="rd-admin-main rd-companies" id="admin-content" tabIndex={-1}>
        <p className="rd-admin-kicker">Customers & finance</p>
        <h1 className="rd-admin-h1">Companies <span className="rd-admin-count">{total}</span></h1>
        <p className="rd-admin-lede">Open a company to see its members, orders and issued invoices.</p>
        <form method="get" action={href} role="search" aria-label="Search companies" className="rd-company-search">
          <label htmlFor="company-search">Company name</label>
          <div className="rd-company-links">
            <input id="company-search" type="search" name="q" defaultValue={q} maxLength={100} />
            <button className="nj2-btn nj2-btn-primary" type="submit">Search</button>
            {q && <Link href={href}>Clear search</Link>}
          </div>
        </form>
        {companies.length ? <>
          <div className="rd-table-scroll" aria-label="Company directory" role="region" tabIndex={0}>
            <table className="rd-admin-table">
              <thead><tr><th scope="col">Company</th><th scope="col">Members</th><th scope="col">Orders</th><th scope="col">Created (UTC)</th></tr></thead>
              <tbody>{companies.map((c) => (
                <tr key={c.id}>
                  <th scope="row"><Link href={href + "/" + encodeURIComponent(c.id)}>{c.name}</Link></th>
                  <td>{c._count.members}</td><td>{c._count.orders}</td>
                  <td><time dateTime={c.createdAt.toISOString()}>{c.createdAt.toLocaleDateString("en-US", { timeZone: "UTC" })}</time></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {pages > 1 && <nav className="rd-company-links" aria-label="Company directory pages">
            {page > 1 && <Link href={pageHref(page - 1)}>Previous</Link>}
            <span>Page {page} of {pages}</span>
            {page < pages && <Link href={pageHref(page + 1)}>Next</Link>}
          </nav>}
        </> : <p className="rd-admin-empty">{q ? "No companies match this search." : "No company accounts yet."}</p>}
      </main>
    </div>
  );
}
