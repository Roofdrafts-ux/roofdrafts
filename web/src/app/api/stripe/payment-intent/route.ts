import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { stripe } from "@/lib/stripe";
import { getPrice } from "@/lib/pricing";
import { prisma } from "@/lib/prisma";

/**
 * POST /api/stripe/payment-intent  { orderId }
 * Creates (or reuses) a PaymentIntent for the caller's own order. Amount and
 * description are derived SERVER-SIDE from the order — never trusted from the client.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if(session?.user && session.user.role!=="CUSTOMER") return NextResponse.json({error:"Use a customer account for this action."},{status:403});
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const orderId = body?.orderId as string | undefined;
  if (typeof orderId!=="string" || !orderId) {
    return NextResponse.json({ error: "Missing orderId." }, { status: 400 });
  }

  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { organization: { select: { type: true } }, user: { select: { isTestAccount: true } } } });
  if (!order || order.userId !== session.user.id) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (order.user.isTestAccount && !process.env.STRIPE_SECRET_KEY?.includes("_test_")) {
    return NextResponse.json({error:"Live payment processing is disabled for internal test accounts."},{status:403});
  }
  if (order.invoiceId || order.organization?.type === "COMPANY") {
    return NextResponse.json({ error: "Company orders are billed by invoice, not at checkout." }, { status: 409 });
  }
  if (order.organizationId && !(await prisma.organizationMember.findUnique({
    where:{organizationId_userId:{organizationId:order.organizationId,userId:session.user.id}},
    select:{id:true},
  }))) return NextResponse.json({error:"Order not found."},{status:404});
  if (order.status === "CANCELLED" || order.paymentStatus !== "UNPAID") {
    return NextResponse.json({ error: "This order cannot be paid at checkout." }, { status: 409 });
  }

  const amount = order.priceUsd ?? getPrice(order.reportType, order.turnaround);

  const intent = order.stripePaymentIntentId
    ? await stripe.paymentIntents.retrieve(order.stripePaymentIntentId)
    : await stripe.paymentIntents.create({
        amount,
        currency: "usd",
        metadata: { orderId, userId: session.user.id },
        automatic_payment_methods: { enabled: true },
        description: `Roofdrafts report ${order.displayId} — ${order.reportType} / ${order.turnaround}`,
      }, { idempotencyKey: `roofdrafts-order-${orderId}-${amount}` });
  if (intent.amount !== amount || intent.currency !== "usd" ||
      intent.metadata.orderId !== orderId || intent.metadata.userId !== session.user.id ||
      !intent.client_secret || !["requires_payment_method","requires_confirmation","requires_action"].includes(intent.status)) {
    return NextResponse.json({error:"Payment needs reconciliation before retrying."},{status:409});
  }

  // Record consent + persist price + intent id.
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";
  const ua = req.headers.get("user-agent") ?? "unknown";

  const saved = await prisma.$transaction(async tx => {
    const claim = await tx.order.updateMany({
      where: {
        id:orderId, userId:session.user.id, paymentStatus:"UNPAID",
        status:{not:"CANCELLED"}, invoiceId:null,
        priceUsd:order.priceUsd, stripePaymentIntentId:order.stripePaymentIntentId,
        OR:[{organizationId:null},{organization:{type:"INDIVIDUAL",members:{some:{userId:session.user.id}}}}],
      },
      data:{priceUsd:amount,stripePaymentIntentId:intent.id}
    });
    if(claim.count!==1)return false;
    // A retry of the same checkout does not create duplicate consent records.
    if(!order.stripePaymentIntentId)await tx.consentRecord.create({
      data:{userId:session.user.id,orderId,type:"stripe_payment_v1",ipAddress:ip,userAgent:ua}
    });
    return true;
  });
  if(!saved)return NextResponse.json({error:"Order changed. Refresh and retry."},{status:409});

  return NextResponse.json({ clientSecret: intent.client_secret, amount });
}
