import { NextRequest, NextResponse } from "next/server";
import { getSessionWithRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { ipFromHeaders } from "@/lib/audit";
import { LEAD_STAGES, encodeLeadDetails, parseLeadDetails, validFollowUp } from "@/lib/lead-details";
import { z } from "zod";

const Update = z.object({
  leadStatus: z.enum(LEAD_STAGES),
  notes: z.string().trim().max(2000),
  followUp: z.string().refine(validFollowUp),
  resolution: z.string().trim().max(400),
  version: z.string().nullable(),
}).strict();

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await getSessionWithRole("ADMIN");
  const problem = (error: string, status: number) => NextResponse.json({ error }, { status });
  if (!session) return problem("Forbidden", 403);
  const parsed = Update.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return problem("Check the stage, notes, follow-up date and resolution.", 400);
  const { userId } = await params;
  const { leadStatus, version, ...details } = parsed.data;
  if (leadStatus === "LOST" && !details.resolution) return problem("Enter a loss reason.", 422);
  if (leadStatus === "QUALIFIED" && !details.notes) return problem("Add a note explaining what qualified the lead.", 422);
  if (leadStatus === "LOST" || leadStatus === "CONVERTED") details.followUp = "";
  else details.resolution = "";

  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({
        where: { id: userId },
        select: { leadStatus: true, leadStatusAt: true, leadNotes: true },
      });
      if (!existing?.leadStatus) return problem("Lead not found.", 404);
      if (leadStatus === "CONVERTED") {
        const order = await tx.order.findFirst({
          where: { userId, status: { not: "CANCELLED" } },
          select: { displayId: true },
        });
        if (!order && !details.resolution) return problem("Link a portal order by having this customer place it, or document the first confirmed order placed outside the portal.", 422);
      }
      const unchanged = existing.leadStatus === leadStatus && JSON.stringify(parseLeadDetails(existing.leadNotes)) === JSON.stringify(details);
      const current = existing.leadStatusAt?.toISOString() ?? null;
      const result = (revision: string | null) => NextResponse.json({ ok: true, leadStatus, details, version: revision });
      if (unchanged) return result(current);
      if (version !== current) return problem("Another admin changed this lead. Reload the board before saving again.", 409);

      const now = new Date(Math.max(Date.now(), (existing.leadStatusAt?.getTime() ?? 0) + 1));
      const saved = await tx.user.updateMany({
        where: { id: userId, leadStatus: existing.leadStatus, leadStatusAt: existing.leadStatusAt },
        data: { leadStatus, leadStatusAt: now, leadNotes: encodeLeadDetails(details) },
      });
      if (!saved.count) return problem("Another admin changed this lead. Reload the board before saving again.", 409);
      await tx.auditLog.create({ data: {
        actorId: session.user.id, actorEmail: session.user.email,
        action: "lead.update", targetType: "user", targetId: userId,
        meta: { from: existing.leadStatus, to: leadStatus, hasFollowUp: !!details.followUp, hasResolution: !!details.resolution },
        ip: ipFromHeaders(req.headers),
      }});
      return result(now.toISOString());
    });
  } catch {
    return problem("Could not save this lead. Please try again.", 500);
  }
}
