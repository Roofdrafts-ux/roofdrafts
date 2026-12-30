import { expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { queueReview, reviewAdvisory } from "@/lib/intelligence-queue";
import { POST } from "@/app/api/intelligence/worker/route";

const url = "postgresql://roofdrafts_fixture@127.0.0.1:55481/roofdrafts_signup_fixture";
const key = "fixture-only-capacity-worker-key-0123456789012345";
const call = async (body: unknown) => POST(new Request("http://localhost/api/intelligence/worker", {
  method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify(body),
}));

it.runIf(!!process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE)("50 isolated queue cases reach advisory or manual terminal state without delivery", async () => {
  if ([process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE, process.env.DATABASE_URL, process.env.DIRECT_URL].some(value => value !== url)) throw Error("Isolated fixture required");
  process.env.ROOFDRAFTS_INTELLIGENCE_WORKER_KEY = key;
  process.env.ROOFDRAFTS_INTELLIGENCE_ENABLED = "true";
  process.env.ROOFDRAFTS_INTELLIGENCE_MAX_ACTIVE = "2";
  const user = await prisma.user.create({ data: { email: "capacity50@fixture.test" } });
  const ids: string[] = [];
  const started = performance.now();
  for (let i = 0; i < 50; i++) {
    const order = await prisma.order.create({ data: { userId: user.id, address: "synthetic private fixture", reportType: "residential", turnaround: "standard" } });
    await prisma.roofModel.create({ data: {
      orderId: order.id, totalSqFt: 1000 + i, squares: (1000 + i) / 100, pitchData: [],
      ridgeFt: 12, hipFt: 0, valleyFt: 0, rakeFt: 30, eaveFt: 40, predominantPitch: "5/12",
      modelData: { fixture: true }, sourceEvidence: { authorized: true, fixture: true }, isMock: false,
    } });
    ids.push(order.id);
    const [first, duplicate] = await Promise.all([queueReview(order.id, user.id), queueReview(order.id, user.id)]);
    expect(duplicate.id).toBe(first.id);
  }
  const result = { model: "fixture-qwen", modelDigest: "a".repeat(64), observations: [{
    evidence: "areaSqFt", observation: "Verify roof surface area against the authorized source geometry.", confidence: 0.5,
  }] };
  let processed = 0;
  for (let i = 0; i < 25; i++) {
    const workers = ["capacity-a", "capacity-b"];
    const claims = await Promise.all(workers.map(async workerId => (await call({ action: "claim", workerId, model: "fixture-qwen" })).json()));
    expect(claims.every(Boolean)).toBe(true);
    expect((await (await call({ action: "claim", workerId: "capacity-third", model: "fixture-qwen" })).json())).toBeNull();
    for (let j = 0; j < claims.length; j++) {
      const job = claims[j];
      expect(JSON.stringify(job)).not.toContain("synthetic private fixture");
      const completion = await call({ action: "finish", workerId: workers[j], id: job.id, leaseToken: job.leaseToken, result: processed % 10 === 0 ? null : result });
      expect((await completion.json()).accepted).toBe(true);
      processed++;
    }
  }
  expect(processed).toBe(50);
  expect(await prisma.intelligenceJob.count()).toBe(50);
  expect(await prisma.intelligenceJob.count({ where: { status: "MANUAL" } })).toBe(5);
  expect(await prisma.intelligenceJob.count({ where: { status: "REVIEW_REQUIRED" } })).toBe(45);
  expect(await prisma.intelligenceEvent.count()).toBe(150);
  for (const [index, orderId] of ids.entries()) {
    expect((await prisma.order.findUnique({ where: { id: orderId } }))?.status).toBe("PENDING");
    expect((await prisma.roofModel.findUnique({ where: { orderId } }))?.totalSqFt).toBe(1000 + index);
  }
  const review = await prisma.intelligenceJob.findFirstOrThrow({ where: { status: "REVIEW_REQUIRED" } });
  expect(await reviewAdvisory(review.id, { id: "unassigned", role: "ESTIMATOR" }, "REVIEWED")).toBe(false);
  console.log(JSON.stringify({ fixtureJobs: processed, manual: 5, reviewRequired: 45, delivered: 0, elapsedMs: Math.round(performance.now() - started) }));
  await prisma.$disconnect();
}, 30000);
