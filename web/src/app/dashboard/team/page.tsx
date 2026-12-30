import { requireOrg, orgAtLeast } from "@/lib/org";
import { prisma } from "@/lib/prisma";
import { ClientPortalNav } from "@/components/dashboard/ClientPortalNav";
import { TeamManager } from "@/components/dashboard/TeamManager";
import "../dashboard.css";


export const metadata = { title: "Team — Roofdrafts" };
export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const { session, membership } = await requireOrg("MEMBER");
  const canManage = orgAtLeast(membership.role, "ADMIN");

  const rawMembers = await prisma.organizationMember.findMany({
    where: { organizationId: membership.organizationId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });
  const members = rawMembers.map((m) => ({
    id: m.id,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
    isSelf: m.userId === session.user.id,
  }));

  const invitations = canManage
    ? (
        await prisma.invitation.findMany({
          where: { organizationId: membership.organizationId, status: "PENDING" },
          orderBy: { createdAt: "desc" },
        })
      ).map((i) => ({ id: i.id, email: i.email, role: i.role }))
    : [];

  return (
    <div className="rd-dash">
      <ClientPortalNav active="team" membership={membership} user={session.user.name??session.user.email}/>
      <main className="rd-dash-main" id="client-main" tabIndex={-1}>
        <h1 className="rd-dash-h1">{membership.orgName} · Team</h1>
        <p className="rd-dash-sub" style={{ marginBottom: 24 }}>
          {canManage
            ? "Invite teammates and manage their access. Everyone in the organization shares its reports."
            : "Members of your organization. Ask an admin to invite teammates or change roles."}
        </p>
        <TeamManager
          members={members}
          invitations={invitations}
          canManage={canManage}
          isOwner={membership.role === "OWNER"}
        />
      </main>
    </div>
  );
}
