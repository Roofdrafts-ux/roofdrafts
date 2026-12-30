import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Record an explicit email preference from the authenticated customer. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (typeof body?.optIn !== "boolean") return NextResponse.json({ error: "Choose an email preference." }, { status: 400 });
  const optIn = body.optIn as boolean;

  const result = await prisma.$transaction(async tx => {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "users" WHERE id = ${session.user.id} FOR UPDATE`;
    if (!rows.length) return { status: 403, error: "Account unavailable." };
    const user = await tx.user.findUniqueOrThrow({
      where: { id: session.user.id },
      select: { role: true, isTestAccount: true, emailVerified: true, marketingEmailOptIn: true, marketingEmailConsentAt: true },
    });
    if (user.role !== "CUSTOMER" || user.isTestAccount) return { status: 403, error: "This preference is available to customer accounts." };
    if (optIn && !user.emailVerified) return { status: 409, error: "Verify your email before opting in." };
    if (user.marketingEmailConsentAt && user.marketingEmailOptIn === optIn) return { status: 200, optIn };
    const at = new Date();
    await tx.user.update({ where: { id: session.user.id }, data: { marketingEmailOptIn: optIn, marketingEmailConsentAt: at } });
    await tx.consentRecord.create({
      data: {
        userId: session.user.id,
        type: optIn ? "marketing_email_opt_in_v1" : "marketing_email_opt_out_v1",
        ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown",
        userAgent: req.headers.get("user-agent") ?? "unknown",
        createdAt: at,
      },
    });
    return { status: 200, optIn };
  });
  return NextResponse.json("error" in result ? { error: result.error } : { optIn: result.optIn }, { status: result.status });
}
