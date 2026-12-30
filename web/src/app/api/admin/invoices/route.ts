import { NextRequest, NextResponse } from "next/server";
import { getSessionWithRole } from "@/lib/rbac";
import { generateInvoiceForOrg, MonthlyInvoiceError } from "@/lib/billing";
import { billingPeriod } from "@/lib/monthly-billing-policy";
import { writeAudit, ipFromHeaders } from "@/lib/audit";

/** POST /api/admin/invoices  body: { organizationId, month } — draft a closed month for one company. */
export async function POST(req: NextRequest) {
  const session = await getSessionWithRole("ADMIN");
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const organizationId = typeof body?.organizationId === "string" ? body.organizationId : "";
  const period = billingPeriod(body?.month);
  if (!organizationId || !period) return NextResponse.json({ error: "Choose a company and a billing month (YYYY-MM)." }, { status: 400 });

  let invoice;
  try { invoice = await generateInvoiceForOrg(organizationId, period); }
  catch (error) {
    if (!(error instanceof MonthlyInvoiceError)) throw error;
    const errors = {
      "not-company": [404, "Company billing account not found."],
      "period-open": [422, "This month is still open. Draft the invoice after it closes."],
      "nothing-ready": [422, "No completed, unpaid orders are ready to invoice for this month."],
      "already-drafted": [409, "An active invoice already exists for this company and month."],
      "orders-changed": [409, "Orders changed while drafting. Refresh billing before trying again."],
    } as const;
    const [status, message] = errors[error.reason];
    return NextResponse.json({ error: message }, { status });
  }

  await writeAudit({
    actorId: session.user.id, actorEmail: session.user.email, action: "invoice.create",
    targetType: "invoice", targetId: invoice.id,
    meta: { number: invoice.number, organizationId, totalUsd: invoice.totalUsd, orders: invoice.orderCount, month: period.month },
    ip: ipFromHeaders(req.headers),
  });
  return NextResponse.json({ ok: true, invoice }, { status: 201 });
}
