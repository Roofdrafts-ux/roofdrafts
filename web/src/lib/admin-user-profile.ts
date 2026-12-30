import type { Prisma } from "@/generated/prisma/client";

export const openInvoice = {
  status: "SENT",
  totalUsd: { gt: 0 },
  sentAt: { not: null },
  paidAt: null,
} satisfies Prisma.InvoiceWhereInput;

export function billingOwnerScope(userId: string) {
  return { organization: { members: { some: { userId, role: "OWNER" as const } } } };
}

export const usd = (cents: number) => new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD",
}).format(cents / 100);
