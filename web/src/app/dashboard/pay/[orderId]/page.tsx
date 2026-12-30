import { ClientPortalNav } from "@/components/dashboard/ClientPortalNav";
import { requireAuth } from "@/lib/auth-helpers";
import { getCurrentMembership } from "@/lib/org";
import { prisma } from "@/lib/prisma";
import { getPrice, formatUsd } from "@/lib/pricing";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import "../../dashboard.css";
import "../pay.css";


export const metadata = { title: "Pay — Roofdrafts" };

export default async function PayPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const session = await requireAuth();
  const membership = await getCurrentMembership(session.user.id);
  const { orderId } = await params;

  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { organization: { select: { type: true } } } });
  if (!order || order.userId !== session.user.id) notFound();
  if (order.invoiceId || order.organization?.type === "COMPANY") redirect("/dashboard/billing");
  if(order.organizationId && membership?.organizationId!==order.organizationId)notFound();
  if (order.paymentStatus !== "UNPAID" || order.status === "CANCELLED") redirect("/dashboard");

  const amount = order.priceUsd ?? getPrice(order.reportType, order.turnaround);
  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";
  const appUrl = process.env.AUTH_URL ?? "http://localhost:3000";

  return (
    <div className="rd-dash">
      <ClientPortalNav active="checkout" membership={membership} user={session.user.name??session.user.email}/>
      <main className="rd-pay-main" id="client-main" tabIndex={-1}>
        <div className="rd-pay-card">
          <Link href={`/dashboard/orders/${order.id}`} className="rd-client-back">← Order details</Link>
          <h1 className="rd-pay-h1">Pay for {order.displayId}</h1>
          <div className="rd-pay-summary">
            <div className="rd-pay-row">
              <span>{order.address}</span>
            </div>
            <div className="rd-pay-row rd-pay-total">
              <span>Total</span>
              <span className="rd-pay-amount">{formatUsd(amount)}</span>
            </div>
          </div>

          {publishableKey ? (
            <CheckoutClient
              orderId={order.id}
              displayId={order.displayId}
              amount={amount}
              publishableKey={publishableKey}
              returnUrl={`${appUrl}/dashboard?paid=${order.displayId}`}
            />
          ) : (
            <p className="rd-pay-err">
              Card checkout is unavailable right now. Your order is still saved.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
