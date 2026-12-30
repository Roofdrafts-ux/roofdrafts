import { sketchHandoffState } from "./sketch-handoff";

export const BILLING_ZONE = "America/Chicago";
const calendar = new Intl.DateTimeFormat("en-US", {
  year: "numeric", month: "2-digit", timeZone: BILLING_ZONE,
});
const offset = new Intl.DateTimeFormat("en-US", {
  timeZone: BILLING_ZONE, timeZoneName: "shortOffset",
});
const monthShape = /^20\d\d-(?:0[1-9]|1[0-2])$/;

export function billingMonthAt(date: Date): string {
  const fields = calendar.formatToParts(date);
  return fields.find(x => x.type === "year")!.value + "-" + fields.find(x => x.type === "month")!.value;
}

function centralMidnight(year: number, monthIndex: number): Date {
  const utc = Date.UTC(year, monthIndex, 1);
  const part = offset.formatToParts(utc).find(x => x.type === "timeZoneName")?.value;
  const m = part?.match(/^GMT([+-])(\d{1,2})(?::(\d{2}))?$/);
  if (!m) throw new Error("Unable to compute Central billing boundary");
  const minutes = (Number(m[2]) * 60 + Number(m[3] ?? 0)) * (m[1] === "-" ? -1 : 1);
  return new Date(utc - minutes * 60_000);
}

export function billingPeriod(month: unknown) {
  if (typeof month !== "string" || !monthShape.test(month)) return null;
  const [year, number] = month.split("-").map(Number);
  return { month, start: centralMidnight(year, number - 1), end: centralMidnight(year, number) };
}

export type BillingPeriod = NonNullable<ReturnType<typeof billingPeriod>>;
export function defaultClosedMonth(now: Date = new Date()): string {
  const current = billingPeriod(billingMonthAt(now))!;
  return billingMonthAt(new Date(+current.start - 1));
}

export function billingMonthNote(month: string): string {
  return "RoofDrafts monthly billing " + month;
}

export function invoiceBillingMonth(notes: string | null): string | null {
  const found = notes?.match(/^RoofDrafts monthly billing (20\d\d-\d\d)$/)?.[1];
  return billingPeriod(found)?.month ?? null;
}

export function deliveredForBilling(order: {
  status: string; paymentStatus: string; priceUsd: number | null; invoiceId: string | null;
  stripePaymentIntentId: string | null; deliveredAt: Date | null; reportType: string;
  deliverables: readonly { url: string | null }[];
}, handoff?: { meta: unknown; createdAt: Date }): Date | null {
  if (order.status !== "DELIVERED" || order.paymentStatus !== "UNPAID" || order.invoiceId !== null ||
      order.stripePaymentIntentId !== null || !Number.isSafeInteger(order.priceUsd) || (order.priceUsd ?? 0) <= 0 ||
      !order.deliveredAt || !order.deliverables.some(d => !!d.url?.trim())) return null;
  if (order.reportType !== "3d-esx") return order.deliveredAt;
  if (!handoff || sketchHandoffState(handoff.meta) !== "handed_off") return null;
  return new Date(Math.max(+order.deliveredAt, +handoff.createdAt));
}
