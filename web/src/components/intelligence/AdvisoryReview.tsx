import { requireRole } from "@/lib/auth-helpers";
import { reviewAdvisory, validResult } from "@/lib/intelligence-queue";
import { revalidatePath } from "next/cache";

async function decide(form: FormData) {
  "use server";
  const session = await requireRole("ESTIMATOR");
  const decision = form.get("decision");
  if (decision !== "REVIEWED" && decision !== "DISMISSED") return;
  await reviewAdvisory(String(form.get("jobId")), { id: session.user.id!, role: session.user.role }, decision);
  revalidatePath("/admin/intelligence");
  revalidatePath("/estimator/[orderId]", "page");
}

export function AdvisoryReview({ job }: { job: { id: string; status: string; result: unknown; error: string | null } }) {
  const result = validResult(job.result) ? job.result : null;
  return <section aria-label="Advisory review">
    {result && <><p>Model {result.model} · {result.modelDigest.slice(0,12)}</p>{result.observations.length ? <ul>{result.observations.map((observation, index) => <li key={index}><strong>{observation.evidence}</strong> {observation.observation} · Model confidence {Math.round(observation.confidence*100)}% (uncalibrated)</li>)}</ul> : <p>No observations returned.</p>}</>}
    {job.error && <p>{job.error}</p>}
    {job.status === "REVIEW_REQUIRED" && <form action={decide}><input type="hidden" name="jobId" value={job.id}/><button name="decision" value="REVIEWED">Acknowledge observations</button> <button name="decision" value="DISMISSED">Dismiss observations</button></form>}
  </section>;
}
