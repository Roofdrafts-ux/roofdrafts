import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

export const enabled = () => process.env.ROOFDRAFTS_INTELLIGENCE_ENABLED === "true";
export function workerAuthorized(header: string | null) {
  const secret = process.env.ROOFDRAFTS_INTELLIGENCE_WORKER_KEY;
  if (!enabled() || !secret || secret.length < 32 || !header) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}
export async function queueReview(orderId: string, actor: string) {
  if (!enabled()) throw new Error("Intelligence disabled");
  const model = await prisma.roofModel.findUnique({ where: { orderId }, include: { order: { select: { turnaround: true, status: true } } } });
  if (!model || model.isMock || !model.sourceEvidence || typeof model.sourceEvidence !== "object" || Array.isArray(model.sourceEvidence) || model.sourceEvidence.authorized !== true || !model.modelData || ["mock", "google-solar"].includes(model.source ?? "")) throw new Error("Attested geometry required");
  if (model.order.status === "CANCELLED") throw new Error("Cancelled order");
  const priority = model.order.turnaround === "rush" ? 10 : model.order.turnaround === "bulk" ? -10 : 0;
  // Strip address, user identity, notes, source URLs and document contents.
  const input = { schema: "geometry-review-v1", areaSqFt: model.totalSqFt, pitch: model.predominantPitch,
    ridgeFt: model.ridgeFt, hipFt: model.hipFt, valleyFt: model.valleyFt, rakeFt: model.rakeFt, eaveFt: model.eaveFt };
  const inputHash = createHash("sha256").update(JSON.stringify([orderId, model.updatedAt, input])).digest("hex");
  try {
    return await prisma.intelligenceJob.create({ data: {
      orderId, requestedBy: actor, input, inputHash, priority, events: { create: { action: "QUEUED", actor } },
    } });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      const existing = await prisma.intelligenceJob.findUnique({ where: { inputHash } });
      if (existing) return existing;
    }
    throw error;
  }
}
export async function claimReview(workerId: string, model: string) {
  const now = new Date();
  return prisma.$transaction(async tx => {
    // Serialize claims across worker identities and enforce a global in-flight ceiling.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(74192831)::text`;
    await tx.intelligenceWorker.upsert({ where: { id: workerId }, create: { id: workerId, model, lastSeen: now }, update: { model, lastSeen: now } });
    const expired = await tx.intelligenceJob.findMany({ where: { status: "RUNNING", leaseUntil: { lte: now } } });
    for (const job of expired) {
      const status = job.attempts >= 3 ? "MANUAL" : "QUEUED";
      const changed = await tx.intelligenceJob.updateMany({ where: { id: job.id, status: "RUNNING", leaseToken: job.leaseToken }, data: { status, leaseToken: null, leaseUntil: null, error: "Lease expired" } });
      if (changed.count) await tx.intelligenceEvent.create({ data: { jobId: job.id, action: status, actor: workerId } });
    }
    if (await tx.intelligenceJob.findFirst({ where: { workerId, status: "RUNNING" } })) return null;
    const limit = Math.max(1, Math.min(4, Number(process.env.ROOFDRAFTS_INTELLIGENCE_MAX_ACTIVE) || 1));
    if (await tx.intelligenceJob.count({ where: { status: "RUNNING" } }) >= limit) return null;
    const job = await tx.intelligenceJob.findFirst({ where: { status: "QUEUED", attempts: { lt: 3 } }, orderBy: [{ priority: "desc" }, { createdAt: "asc" }] });
    if (!job) return null;
    const leaseToken = randomUUID();
    const changed = await tx.intelligenceJob.updateMany({ where: { id: job.id, status: "QUEUED" }, data: { status: "RUNNING", workerId, leaseToken, leaseUntil: new Date(now.getTime() + 120000), attempts: { increment: 1 } } });
    if (!changed.count) return null;
    await tx.intelligenceEvent.create({ data: { jobId: job.id, action: "CLAIMED", actor: workerId } });
    return { id: job.id, input: job.input, leaseToken };
  });
}
const REVIEW_RECOMMENDATIONS: Record<string, string> = {
  areaSqFt: "Verify roof surface area against the authorized source geometry.",
  pitch: "Verify pitch against independently calibrated roof geometry.",
  ridgeFt: "Verify ridge lengths and edge classification against source geometry.",
  hipFt: "Verify hip lengths and edge classification against source geometry.",
  valleyFt: "Verify valley lengths and edge classification against source geometry.",
  rakeFt: "Verify rake lengths and edge classification against source geometry.",
  eaveFt: "Verify eave lengths and edge classification against source geometry.",
};
export function validResult(value: unknown): value is { model: string; modelDigest: string; observations: { evidence: string; observation: string; confidence: number }[] } {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).every(key => ["model", "modelDigest", "observations"].includes(key)) && typeof v.model === "string" && v.model.length > 0 && v.model.length <= 100 && typeof v.modelDigest === "string" && /^[a-f0-9]{64}$/i.test(v.modelDigest) && Array.isArray(v.observations) && v.observations.length <= 7 && v.observations.every(o => o && typeof o === "object" && Object.keys(o).every(key => ["evidence", "observation", "confidence"].includes(key)) && typeof o.evidence === "string" && ["areaSqFt", "pitch", "ridgeFt", "hipFt", "valleyFt", "rakeFt", "eaveFt"].includes(o.evidence) && typeof o.observation === "string" && o.observation === REVIEW_RECOMMENDATIONS[o.evidence] && typeof o.confidence === "number" && Number.isFinite(o.confidence) && o.confidence >= 0 && o.confidence <= 1);
}
export async function finishReview(id: string, workerId: string, leaseToken: string, result: unknown) {
  const valid = validResult(result);
  const status = valid ? "REVIEW_REQUIRED" : "MANUAL";
  return prisma.$transaction(async tx => {
    const changed = await tx.intelligenceJob.updateMany({ where: { id, workerId, leaseToken, status: "RUNNING", leaseUntil: { gt: new Date() } }, data: { status, leaseToken: null, leaseUntil: null, ...(valid ? { result: result as Prisma.InputJsonValue } : { error: "Inference unavailable or invalid output" }) } });
    if (changed.count) await tx.intelligenceEvent.create({ data: { jobId: id, actor: workerId, action: status } });
    return changed.count === 1;
  });
}

export async function retryManualReview(id: string, actor: string) {
  if (!enabled()) throw new Error("Intelligence disabled");
  return prisma.$transaction(async tx => {
    const changed = await tx.intelligenceJob.updateMany({ where: { id, status: "MANUAL", attempts: { lt: 3 } }, data: { status: "QUEUED", error: null, workerId: null } });
    if (changed.count) await tx.intelligenceEvent.create({ data: { jobId: id, action: "MANUAL_RETRY_QUEUED", actor } });
    return changed.count === 1;
  });
}

export function staffCanReadIntelligence(order: { assignedEstimatorId: string | null; status: string }, actor: { id: string; role: string }) {
  return actor.role === "ADMIN" || (actor.role === "ESTIMATOR" && order.assignedEstimatorId === actor.id);
}

export async function reviewAdvisory(jobId: string, actor: { id: string; role: string }, decision: "REVIEWED" | "DISMISSED") {
  if (!enabled()) throw new Error("Intelligence disabled");
  if (!["REVIEWED", "DISMISSED"].includes(decision)) throw new Error("Invalid review decision");
  return prisma.$transaction(async tx => {
    const job = await tx.intelligenceJob.findUnique({ where: { id: jobId } });
    if (!job) return false;
    const order = await tx.order.findUnique({ where: { id: job.orderId }, select: { assignedEstimatorId: true, status: true } });
    if (!order || !staffCanReadIntelligence(order, actor)) return false;
    const changed = await tx.intelligenceJob.updateMany({ where: { id: jobId, status: "REVIEW_REQUIRED" }, data: { status: decision } });
    if (changed.count) await tx.intelligenceEvent.create({ data: { jobId, action: `ADVISORY_${decision}`, actor: actor.id } });
    return changed.count === 1;
  });
}
