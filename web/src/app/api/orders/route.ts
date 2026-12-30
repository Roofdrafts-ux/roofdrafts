import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeReportType, normalizeTurnaround, computeSlaDueAt, makeDisplayId } from "@/lib/orders";
import { getPrice } from "@/lib/pricing";
import { notifyForOrder, alertNewOrder } from "@/lib/notify";
import { getCurrentMembership } from "@/lib/org";
import { rateLimit } from "@/lib/rate-limit";

/** GET /api/orders — list the active org's orders (newest first). */
export async function GET() {
  const session = await auth();
  if(session?.user && ["VENDOR","QC_REVIEWER"].includes(session.user.role)) return NextResponse.json({error:"Forbidden"},{status:403});
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }

  const membership = await getCurrentMembership(session.user.id);
  const orders = await prisma.order.findMany({
    where: membership
      ? { organizationId: membership.organizationId }
      : { userId: session.user.id, organizationId: null },
    orderBy: { createdAt: "desc" },
    include: { deliverables: true },
  });

  return NextResponse.json({ orders });
}

/** POST /api/orders — create a new order for the signed-in user. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if(session?.user && session.user.role!=="CUSTOMER") return NextResponse.json({error:"Use a customer account for this action."},{status:403});
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  }

  // Per-user cap: normal customers place a handful of orders an hour; a
  // hostile account looping order creation floods staff inboxes instead.
  const rl = rateLimit(`orders:create:${session.user.id}`, 15, 3_600_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many orders in a short time — please wait a bit or contact support." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const {
    address,
    city,
    unit,
    rtype,
    turnaround,
    notes,
  } = body as Record<string, string | undefined>;

  if ([address,city,unit,rtype,turnaround,notes].some(value=>value!==undefined && typeof value!=="string")) {
    return NextResponse.json({error:"Expected text order fields."},{status:400});
  }

  // Optional map pin from the order form. Stored only when both are valid numbers.
  const latN = Number((body as Record<string, unknown>).lat);
  const lngN = Number((body as Record<string, unknown>).lng);
  const hasPin =
    (body as Record<string, unknown>).lat != null &&
    (body as Record<string, unknown>).lng != null &&
    Number.isFinite(latN) && Number.isFinite(lngN) &&
    Math.abs(latN) <= 90 && Math.abs(lngN) <= 180;

  if (!address || address.trim().length < 4) {
    return NextResponse.json({ error: "A valid street address is required." }, { status: 400 });
  }

  const reportType = normalizeReportType(rtype ?? "residential");
  const turn = normalizeTurnaround(turnaround ?? "standard");
  const now = new Date();

  const fullAddress = [address.trim(), unit?.trim(), city?.trim()]
    .filter(Boolean)
    .join(", ");

  const membership = await getCurrentMembership(session.user.id);

  const data = {
    userId: session.user.id,
    organizationId: membership?.organizationId ?? null,
    status: "PENDING" as const,
    address: fullAddress,
    lat: hasPin ? latN : null,
    lng: hasPin ? lngN : null,
    reportType,
    turnaround: turn,
    notes: notes?.trim() || null,
    slaDueAt: computeSlaDueAt(turn, now),
    priceUsd: getPrice(reportType, turn),
  };

  // Customer-facing RD-##### number; on the rare collision (unique
  // constraint) retry, widening to 7 digits so the RD format is kept even
  // when the 5-digit space gets crowded. The schema-default cuid remains a
  // last-resort fallback that should be practically unreachable.
  let order = null;
  for (let attempt = 0; attempt < 6 && !order; attempt++) {
    try {
      order = await prisma.order.create({
        data: { ...data, displayId: makeDisplayId(Math.random, attempt < 3 ? 5 : 7) },
      });
    } catch (e) {
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  if (!order) order = await prisma.order.create({ data });

  // Best-effort emails (errors are swallowed, but they do run before the
  // response — on serverless, awaiting is what guarantees delivery):
  // customer confirmation + staff "new order" alert.
  await notifyForOrder(order.id, "received");
  await alertNewOrder(order.id);

  return NextResponse.json({ order }, { status: 201 });
}
