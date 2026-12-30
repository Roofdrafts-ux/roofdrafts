import { requireAuth } from "@/lib/auth-helpers";
import { getCurrentMembership } from "@/lib/org";
import { prisma } from "@/lib/prisma";
import { ClientPortalNav } from "@/components/dashboard/ClientPortalNav";
import { AccountActions } from "@/components/dashboard/AccountActions";
import { ChangePasswordForm } from "@/components/dashboard/ChangePasswordForm";
import { EmailVerifyBanner } from "@/components/dashboard/EmailVerifyBanner";
import { MarketingPreference } from "@/components/dashboard/MarketingPreference";
import "../dashboard.css";


export const metadata = { title: "Account — Roofdrafts" };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await requireAuth();
  const membership = await getCurrentMembership(session.user.id);

  const [user, cred] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, emailVerified: true, mustChangePassword: true, role: true, isTestAccount: true, marketingEmailOptIn: true },
    }),
    prisma.account.findFirst({
      where: { userId: session.user.id, provider: "credentials" },
      select: { id: true },
    }),
  ]);

  const email = user?.email ?? session.user.email ?? "";
  const hasPassword = !!cred;
  const verified = !!user?.emailVerified;
  const mustChange = !!user?.mustChangePassword;

  return (
    <div className="rd-dash">
      <ClientPortalNav active="account" membership={membership} user={session.user.name??session.user.email}/>
      <main className="rd-dash-main" id="client-main" tabIndex={-1}>
        <h1 className="rd-dash-h1">Account &amp; security</h1>
        <p className="rd-dash-sub" style={{ marginBottom: 24 }}>Signed in as {email}.</p>

        {!verified && <EmailVerifyBanner email={email} />}

        <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 560 }}>
          <ChangePasswordForm hasPassword={hasPassword} mustChange={mustChange} />
          {user?.role === "CUSTOMER" && !user.isTestAccount && <MarketingPreference initialOptIn={user.marketingEmailOptIn} verified={verified} />}
          <div style={{ borderTop: "1px solid var(--nj2-border-subtle,#eee)", paddingTop: 24 }}>
            <AccountActions />
          </div>
        </div>
      </main>
    </div>
  );
}
