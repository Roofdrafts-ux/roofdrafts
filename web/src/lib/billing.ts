import "server-only";
import { prisma } from "./prisma";
import { getSetting } from "./settings";
import type { InvoiceStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { billingMonthNote, billingPeriod, deliveredForBilling, invoiceBillingMonth, type BillingPeriod } from "./monthly-billing-policy";
import { SKETCH_HANDOFF_ACTION } from "./sketch-handoff";

async function num(key: string, fallback: number): Promise<number> {
  const n = parseFloat(await getSetting(key));
  return Number.isFinite(n) ? n : fallback;
}

const unbilled = { invoiceId: null, paymentStatus: "UNPAID" as const, stripePaymentIntentId: null };

export async function monthlyUnbilledOrders(organizationIds: string[], period: BillingPeriod, db: Prisma.TransactionClient = prisma, attachedInvoiceId: string | null = null) {
  if (!organizationIds.length) return [];
  const orders = await db.order.findMany({
    where: { ...unbilled, invoiceId: attachedInvoiceId, organizationId: { in: organizationIds }, organization: { type: "COMPANY" },
      status: "DELIVERED", priceUsd: { gt: 0 }, deliveredAt: { lt: period.end },
      OR: [{ deliveredAt: { gte: period.start } }, { reportType: "3d-esx" }] },
    select: { id: true, organizationId: true, displayId: true, status: true, paymentStatus: true, priceUsd: true,
      invoiceId: true, stripePaymentIntentId: true, reportType: true, deliveredAt: true, updatedAt: true,
      deliverables: { where: { type: "PDF" }, select: { url: true } } },
    orderBy: [{ deliveredAt: "asc" }, { id: "asc" }],
  });
  const sketchIds = orders.filter(o => o.reportType === "3d-esx").map(o => o.id);
  const events = sketchIds.length ? await db.auditLog.findMany({
    where: { action: SKETCH_HANDOFF_ACTION, targetType: "order", targetId: { in: sketchIds } },
    select: { targetId: true, meta: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  }) : [];
  const latest = new Map<string, typeof events[number]>();
  for (const e of events) if (e.targetId && !latest.has(e.targetId)) latest.set(e.targetId, e);
  return orders.flatMap(order => {
    const completedAt = deliveredForBilling({...order,invoiceId:null}, latest.get(order.id));
    if (!completedAt || completedAt < period.start || completedAt >= period.end ||
      !order.organizationId || order.priceUsd === null) return [];
    return [{ id: order.id, displayId: order.displayId, organizationId: order.organizationId,
      priceUsd: order.priceUsd, completedAt, updatedAt: order.updatedAt }];
  }).sort((a, b) => +a.completedAt - +b.completedAt || a.id.localeCompare(b.id));
}

export class MonthlyInvoiceError extends Error {
  constructor(public reason: "not-company" | "period-open" | "nothing-ready" | "already-drafted" | "orders-changed") {
    super(reason);
  }
}

/** A single active draft/issued invoice per organization and closed Central month. */
export async function generateInvoiceForOrg(organizationId: string, period: BillingPeriod, now: Date = new Date()) {
  if (period.end > now) throw new MonthlyInvoiceError("period-open");
  const pct = Math.min(100, Math.max(0, await num("company_volume_discount_pct", 0)));
  const netDays = Math.min(365, Math.max(0, Math.trunc(await num("invoice_net_days", 15))));
  const marker = billingMonthNote(period.month);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${"monthly-billing:"+organizationId}::text,0))`;
        if (!await tx.organization.findFirst({ where: { id: organizationId, type: "COMPANY" }, select: { id: true } })) {
          throw new MonthlyInvoiceError("not-company");
        }
        if (await tx.invoice.findFirst({
          where: { organizationId, notes: marker, status: { not: "VOID" } }, select: { id: true },
        })) throw new MonthlyInvoiceError("already-drafted");
        const orders = await monthlyUnbilledOrders([organizationId], period, tx);
        if (!orders.length) throw new MonthlyInvoiceError("nothing-ready");
        // Handoff confirmation/reopening shares this lock. Reread after waiting
        // before attaching anything, including the PDF eligibility and price.
        for (const {id} of [...orders].sort((a,b) => a.id.localeCompare(b.id))) {
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${"native-handoff:"+id}::text,0))`;
        }
        const actual = await monthlyUnbilledOrders([organizationId], period, tx);
        if (actual.length !== orders.length || actual.some((o,i)=>o.id!==orders[i].id || +o.updatedAt!==+orders[i].updatedAt)) {
          throw new MonthlyInvoiceError("orders-changed");
        }
        const subtotal = actual.reduce((s, o) => s + o.priceUsd, 0);
        if (!Number.isSafeInteger(subtotal) || subtotal > 2_147_483_647) throw new MonthlyInvoiceError("orders-changed");
        const discount = Math.round((subtotal * pct) / 100);
        const count = await tx.invoice.count();
        const invoice = await tx.invoice.create({ data: {
          number: `INV-${String(count + 1).padStart(4, "0")}`, organizationId, notes: marker,
          subtotalUsd: subtotal, discountUsd: discount, totalUsd: subtotal - discount,
          dueAt: new Date(+now + netDays * 86_400_000),
        }});
        const attached = await tx.order.updateMany({
          where: { ...unbilled, organizationId, status:"DELIVERED",
            OR: actual.map(o=>({id:o.id,updatedAt:o.updatedAt,priceUsd:o.priceUsd})) },
          data: { invoiceId: invoice.id },
        });
        if (attached.count !== orders.length) throw new MonthlyInvoiceError("orders-changed");
        return { ...invoice, orderCount: attached.count };
      }, { isolationLevel: "ReadCommitted", timeout: 15_000 });
    } catch (e) {
      if (attempt < 3 && ["P2002", "P2034"].includes((e as { code?: string }).code ?? "")) continue;
      throw e;
    }
  }
  throw new MonthlyInvoiceError("orders-changed");
}

/** Compare-and-set invoice transitions; never reopen a paid or void invoice. */
export async function setInvoiceStatus(invoiceId: string, status: InvoiceStatus, expected: InvoiceStatus) {
  const allowed: Record<InvoiceStatus, InvoiceStatus[]> = {
    DRAFT:["SENT","PAID","VOID"], SENT:["PAID","VOID"], PAID:[], VOID:[],
  };
  if (!allowed[expected].includes(status)) return null;
  return prisma.$transaction(async tx => {
    const invoice = await tx.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice || invoice.status !== expected) return null;
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${"monthly-billing:"+invoice.organizationId}::text,0))`;
    const period = billingPeriod(invoiceBillingMonth(invoice.notes));
    if (period && expected === "DRAFT" && status !== "VOID") {
      const lines = await tx.order.findMany({where:{invoiceId},select:{id:true,reportType:true},orderBy:{id:"asc"}});
      for (const l of lines) if (l.reportType === "3d-esx") {
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${"native-handoff:"+l.id}::text,0))`;
      }
      const candidates = await monthlyUnbilledOrders([invoice.organizationId], period, tx, invoiceId);
      if (!lines.length || candidates.length !== lines.length ||
        candidates.reduce((sum,o)=>sum+o.priceUsd,0)!==invoice.subtotalUsd) {
        throw new MonthlyInvoiceError("orders-changed");
      }
    }
    const now = new Date();
    const moved = await tx.invoice.updateMany({
      where: { id: invoiceId, status: expected },
      data: { status, ...(status==="PAID"?{paidAt:now}:status==="SENT"?{sentAt:now}:{}) },
    });
    if (moved.count !== 1) return null;
    if (status==="PAID") {
      await tx.order.updateMany({ where:{invoiceId,paymentStatus:"UNPAID"}, data:{paymentStatus:"PAID",paidAt:now} });
    } else if (status==="VOID") {
      await tx.order.updateMany({ where:{invoiceId,paymentStatus:"UNPAID"}, data:{invoiceId:null} });
    }
    return tx.invoice.findUnique({where:{id:invoiceId}});
  },{isolationLevel:"ReadCommitted",timeout:15_000});
}
