import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { getSetting } from "@/lib/settings";
import { writeAudit } from "@/lib/audit";
import { sendVerificationEmail } from "@/lib/account";
import { alertNewAccount } from "@/lib/account-alerts";
import { isReservedTestEmail } from "@/lib/test-account";

const ACCOUNT_TYPES = new Set(["individual", "company"]);
const VOLUMES = new Set(["1-5", "5-20", "20+"]);

export async function POST(req: NextRequest) {
  try {
    // Abuse-dampening: cap signups per IP (best-effort on serverless).
    const rl = rateLimit(`signup:${clientIp(req.headers)}`, 5, 60_000);
    if (!rl.ok) {
      return NextResponse.json(
        { error: "Too many attempts. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const body = await req.json();
    const { name, email: emailRaw, password, accountType, companyName, monthlyVolume } = body as {
      name?: string;
      email?: string;
      password?: string;
      accountType?: string;
      companyName?: string;
      monthlyVolume?: string;
    };

    // Normalize email so casing can't create duplicate/confusable accounts.
    const email = (emailRaw ?? "").trim().toLowerCase();

    // Normalize self-reported segmentation (never trusted for authz — display/routing only).
    const acct = accountType && ACCOUNT_TYPES.has(accountType) ? accountType : null;
    const isCompany = acct === "company";
    const company = isCompany && companyName?.trim() ? companyName.trim().slice(0, 120) : null;
    const volume = isCompany && monthlyVolume && VOLUMES.has(monthlyVolume) ? monthlyVolume : null;

    // ── Validate ──────────────────────────────────────────────────
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json({ error: "An account with that email already exists." }, { status: 409 });
    }

    // ── Create user + credentials account ─────────────────────────
    const hash = await bcrypt.hash(password, 12);

    // Bootstrap admins: emails in BOOTSTRAP_ADMIN_EMAILS get ADMIN on signup.
    // (ADMIN outranks ESTIMATOR, so these accounts can reach every console.)
    const bootstrapAdmins = (process.env.BOOTSTRAP_ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const role = bootstrapAdmins.includes(email.toLowerCase()) ? "ADMIN" : "CUSTOMER";

    const orgName = company || name?.trim() || email.split("@")[0];
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      req.headers.get("x-real-ip") ??
      "unknown";
    const ua = req.headers.get("user-agent") ?? "unknown";

    // Prisma nested writes commit all required signup records together.
    const user = await prisma.user.create({
      data: {
        email,
        name: name ?? null,
        role,
        isTestAccount: isReservedTestEmail(email),
        accountType: acct,
        companyName: company,
        monthlyVolume: volume,
        leadStatus: isCompany ? "NEW" : null,
        leadStatusAt: isCompany ? new Date() : null,
        memberships: {
          create: {
            role: "OWNER",
            organization: { create: { name: orgName, type: isCompany ? "COMPANY" : "INDIVIDUAL" } },
          },
        },
        consentRecords: { create: { type: "terms_v1", ipAddress: ip, userAgent: ua } },
        accounts: {
          create: {
            type: "credentials",
            provider: "credentials",
            providerAccountId: email,
            access_token: hash, // hashed password stored here for credentials provider
          },
        },
      },
    });

    await writeAudit({
      actorId: user.id,
      actorEmail: email,
      action: "user.signup",
      targetType: "user",
      targetId: user.id,
      meta: { accountType: acct, companyName: company, monthlyVolume: volume, role },
      ip: ip === "unknown" ? null : ip,
    });

    // Confirm-your-email link (best-effort; never blocks signup).
    try {
      await sendVerificationEmail({ id: user.id, email, name: name ?? null });
    } catch (e) {
      console.warn(`[signup] verification email failed: ${(e as Error).message}`);
    }

    // Staff alerts happen only after the account transaction commits.
    await alertNewAccount(isCompany ? "company" : "individual", {
      name: name ?? null, email, companyName: company, monthlyVolume: volume,
    });

    // Booking link for high-volume company leads — resolved server-side (gated, never public).
    const bookingUrl = isCompany && volume && volume !== "1-5"
      ? await getSetting("booking_url").catch(() => {
          console.warn("[signup] optional booking link unavailable");
          return "";
        })
      : "";

    return NextResponse.json(
      { ok: true, accountType: acct, monthlyVolume: volume, bookingUrl },
      { status: 201 }
    );
  } catch (err) {
    const e = err as { code?: string; cause?: { originalCode?: string; originalMessage?: string } } | null;
    const dbCode = e?.cause?.originalCode ?? e?.code ?? "";
    const unavailable = ["P1001", "P1002", "P1017", "P2024", "08001", "08006", "57P01", "57P03"].includes(dbCode)
      || (dbCode === "XX000" && /^\(EAUTHQUERY\).*connection to database not available/i.test(e?.cause?.originalMessage ?? ""));
    if (unavailable) {
      console.warn("[signup] database temporarily unavailable", dbCode);
      return NextResponse.json(
        { error: "Signup is temporarily unavailable. Please try again in a minute." },
        { status: 503, headers: { "Retry-After": "60" } },
      );
    }
    console.error("[signup]", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
