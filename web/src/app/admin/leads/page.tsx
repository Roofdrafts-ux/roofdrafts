import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { AdminNav } from "@/components/admin/AdminNav";
import { LeadsBoard, type Lead } from "@/components/admin/LeadsBoard";
import "../admin.css";
import "./leads.css";
import { parseLeadDetails } from "@/lib/lead-details";
import type { LeadStatus } from "@/generated/prisma/enums";

export const metadata = { title: "Leads — Roofdrafts admin" };
export const dynamic = "force-dynamic";

const ORDER: Record<LeadStatus, number> = { NEW: 0, CONTACTED: 1, QUALIFIED: 2, CONVERTED: 3, LOST: 4 };

export default async function AdminLeadsPage() {
  const session = await requireRole("ADMIN");

  const rows = await prisma.user.findMany({
    where: { leadStatus: { not: null }, isTestAccount: false },
    select: { id: true, name: true, email: true, companyName: true, monthlyVolume: true, leadStatus: true, leadNotes: true, leadStatusAt: true, createdAt: true, orders: { where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "desc" }, take: 3, select: { displayId: true, status: true } } },
  });

  // Surface open leads (NEW first) ahead of converted/lost; newest within a stage.
  const leads: Lead[] = rows
    .map((r) => ({
      id: r.id, name: r.name, email: r.email, companyName: r.companyName,
      monthlyVolume: r.monthlyVolume, leadStatus: r.leadStatus as LeadStatus,
      details: parseLeadDetails(r.leadNotes), version: r.leadStatusAt?.toISOString() ?? null,
      orders: r.orders, createdAt: r.createdAt.toISOString(),
    }))
    .sort((a, b) =>
      ORDER[a.leadStatus] - ORDER[b.leadStatus] ||
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  return (
    <div className="rd-admin">
      <AdminNav active="leads" user={session.user.name ?? session.user.email} />

      <main className="rd-admin-main" id="admin-content" tabIndex={-1}>
        <p className="rd-admin-kicker">Customers & finance</p>
        <h1 className="rd-admin-h1">Leads</h1>
        <p className="rd-admin-empty" style={{ marginTop: -8, marginBottom: 24 }}>
          Company signups start here. Record outreach, schedule your next follow-up, and close the lead when you can confirm its first order. Follow-up dates are internal and do not send emails.
        </p>
        <LeadsBoard leads={leads} />
      </main>
    </div>
  );
}
