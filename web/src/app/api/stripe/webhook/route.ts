import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import { notifyForOrder } from "@/lib/notify";
import type Stripe from "stripe";

/**
 * POST /api/stripe/webhook — Stripe event sink.
 * Verifies the signature against STRIPE_WEBHOOK_SECRET, then marks the order paid
 * on payment_intent.succeeded. Requires the raw request body for verification.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook not configured." }, { status: 500 });
  }

  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  }

  const raw = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, sig, secret);
  } catch {
    return NextResponse.json(
      { error: "Signature verification failed." },
      { status: 400 }
    );
  }

  if (event.type === "payment_intent.succeeded") {
    const intent = event.data.object as Stripe.PaymentIntent;
    const orderId = intent.metadata?.orderId;
    if (orderId) {
      if (intent.currency !== "usd" || !Number.isSafeInteger(intent.amount_received) ||
          intent.amount_received <= 0 || intent.amount_received !== intent.amount) {
        return NextResponse.json({ error: "Payment requires reconciliation." }, { status: 409 });
      }
      // A single conditional transition prevents concurrent deliveries from notifying twice.
      const match = {
        id: orderId, stripePaymentIntentId: intent.id, priceUsd: intent.amount_received,
      };
      const updated = await prisma.order.updateMany({
        where: {
          ...match, paymentStatus: "UNPAID", status: { not: "CANCELLED" }, invoiceId: null,
          OR: [{ organizationId: null }, { organization: { type: "INDIVIDUAL" } }],
        },
        data: { paymentStatus: "PAID", paidAt: new Date() },
      });
      if (updated.count === 1) {
        await notifyForOrder(orderId, "payment_received");
      } else {
        const prior = await prisma.order.findFirst({
          where: { ...match, paymentStatus: { in: ["PAID", "REFUNDED"] } },
          select: { id: true },
        });
        if (!prior) {
          return NextResponse.json({ error: "Payment requires reconciliation." }, { status: 409 });
        }
      }
    }
  }

  return NextResponse.json({ received: true });
}
