import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionWithRole } from "@/lib/rbac";
import { getEmailer } from "@/lib/email";
import { sendPasswordResetEmail } from "@/lib/account";
import { prisma } from "@/lib/prisma";
import { billingOwnerScope, openInvoice, usd } from "@/lib/admin-user-profile";
import { escapeHtml } from "@/lib/chat";
import { ipFromHeaders, writeAudit } from "@/lib/audit";
import type { SendResult } from "@/lib/email/types";

const confirmed = { confirmed: z.literal(true), recipient: z.string().email().max(320) };
const payload = z.discriminatedUnion("action", [
  z.object({ ...confirmed, action: z.literal("password-reset") }).strict(),
  z.object({ ...confirmed, action: z.literal("payment-reminder"), invoiceId: z.string().min(1).max(128), amountCents: z.number().int().positive() }).strict(),
]);

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const appUrl = process.env.AUTH_URL ?? "http://localhost:3000";

export async function POST(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await getSessionWithRole("ADMIN");
  if (!session) return fail("Forbidden", 403);
  const origin = req.headers.get("origin");
  if (!origin || (origin !== new URL(req.url).origin && origin !== new URL(appUrl).origin)) {
    return fail("Cross-origin request rejected.", 403);
  }
  if (!/^application\/json(?:;|$)/i.test(req.headers.get("content-type") ?? "")) {
    return fail("Expected JSON.", 415);
  }
  const parsed = payload.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Confirm the exact recipient and action before continuing.", 400);
  const input = parsed.data;
  const { userId } = await params;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, isTestAccount: true, accounts: {
      where: { provider: "credentials", access_token: { not: null } }, select: { id: true }, take: 1,
    } },
  });
  if (!user) return fail("User not found.", 404);
  if (user.isTestAccount) return fail("Email is disabled for internal test accounts.", 403);
  if (input.recipient !== user.email) return fail("The recipient changed. Refresh and review before sending.", 409);
  if (input.action === "password-reset" && !user.accounts.length) {
    return fail("This user does not have a RoofDrafts password.", 409);
  }
  const invoice = input.action === "payment-reminder" && user.role === "CUSTOMER"
    ? await prisma.invoice.findFirst({
      where: { id: input.invoiceId, ...openInvoice, ...billingOwnerScope(userId) },
      select: { number: true, totalUsd: true },
    }) : null;
  if (input.action === "payment-reminder" && (!invoice || input.amountCents !== invoice.totalUsd)) {
    return fail("The invoice is no longer eligible or the amount changed. Refresh and review before sending.", 409);
  }

  const targetId = input.action === "payment-reminder" ? input.invoiceId : user.id;
  const requestAction = `admin.user.email.${input.action}.requested`;
  // A database-backed claim prevents double clicks / parallel instances sending twice.
  // Also leaves a record if a provider accepts mail but the request is interrupted.
  const claimed = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${requestAction + ":" + targetId}))`;
    const previous = await tx.auditLog.findFirst({
      where: { action: requestAction, targetId, createdAt: { gte: new Date(Date.now() - (invoice ? 86400000 : 300000)) } },
      select: { id: true },
    });
    if (previous) return false;
    await tx.auditLog.create({ data: {
      actorId: session.user.id, actorEmail: session.user.email, action: requestAction,
      targetType: invoice ? "invoice" : "user", targetId,
      meta: { userId, ...(invoice ? { amountCents: invoice.totalUsd } : {}) },
      ip: ipFromHeaders(req.headers),
    } });
    return true;
  });
  if (!claimed) return fail(invoice
    ? "This invoice already had a reminder attempt in the last 24 hours. Check the activity log."
    : "A reset link was requested in the last five minutes. Try again shortly.", 429);

  let result: SendResult;
  try {
    if (invoice) {
      const subject = "Payment reminder from RoofDrafts";
      const text = `A balance of ${usd(invoice.totalUsd)} is due on invoice ${invoice.number}. Review your invoice and payment instructions at ${appUrl}/dashboard/billing. If you’ve already paid, please contact RoofDrafts support.`;
      result = await getEmailer().send({ to: user.email, subject, text, html: `<p>${escapeHtml(text)}</p>` });
    } else {
      result = await sendPasswordResetEmail(user);
    }
  } catch {
    result = { ok: false };
  }
  const outcome = result.dryRun ? "test" : result.ok && result.id ? "accepted" : "unconfirmed";
  await writeAudit({
    actorId: session.user.id, actorEmail: session.user.email,
    action: `admin.user.email.${input.action}.${outcome}`, targetId,
    targetType: invoice ? "invoice" : "user",
    meta: { userId, ...(invoice ? { amountCents: invoice.totalUsd } : {}) },
  });
  if (outcome === "unconfirmed") return fail("Mail provider acceptance could not be confirmed. Check the activity log before retrying.", 502);
  return NextResponse.json({ outcome });
}
