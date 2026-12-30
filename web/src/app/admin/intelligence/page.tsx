import { requireRole } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { enabled, queueReview, retryManualReview } from "@/lib/intelligence-queue";
import { revalidatePath } from "next/cache";
import Link from "next/link";
import { AdvisoryReview } from "@/components/intelligence/AdvisoryReview";
import { AdminNav } from "@/components/admin/AdminNav";
import "../admin.css";
export const metadata = { title: "Intelligence — Roofdrafts admin" };
export const dynamic = "force-dynamic";
async function submit(form: FormData) {
  "use server";
  const session = await requireRole("ADMIN");
  await queueReview(String(form.get("orderId")), session.user.id!);
  revalidatePath("/admin/intelligence");
}
async function retry(form: FormData) {
  "use server";
  const session = await requireRole("ADMIN");
  await retryManualReview(String(form.get("jobId")), session.user.id!);
  revalidatePath("/admin/intelligence");
}
export default async function IntelligencePage() {
  const session = await requireRole("ADMIN");
  if (!enabled()) return <div className="rd-admin"><AdminNav active="intelligence" user={session.user.name ?? session.user.email}/><main className="rd-admin-main" id="admin-content" tabIndex={-1}><h1 className="rd-admin-h1">Intelligence workbench</h1><p className="rd-admin-lede">Review advisory geometry observations and worker status.</p><div className="rd-empty-state"><p className="rd-empty-state-title">Local intelligence is disabled</p><p className="rd-empty-state-hint">Commercial delivery remains disabled.</p></div></main></div>;
  const [jobs, workers, orders] = await Promise.all([
    prisma.intelligenceJob.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { events: { orderBy: { createdAt: "asc" } } } }),
    prisma.intelligenceWorker.findMany({ orderBy: { lastSeen: "desc" } }),
    prisma.order.findMany({ where: { roofModel: { isMock: false, sourceEvidence: { path: ["authorized"], equals: true } } }, select: { id: true, displayId: true }, take: 100 }),
  ]);
  return <div className="rd-admin"><AdminNav active="intelligence" user={session.user.name ?? session.user.email}/><main className="rd-admin-main" id="admin-content"><h1 className="rd-admin-h1">Intelligence workbench</h1><p className="rd-admin-lede">Shadow review. All observations require human review. Commercial delivery remains disabled.</p>
    <form action={submit} className="rd-control-panel rd-order-search"><label>Order <select name="orderId" required>{orders.map(o => <option value={o.id} key={o.id}>{o.displayId}</option>)}</select></label><button type="submit" className="nj2-btn nj2-btn-brand">Queue geometry review</button></form>
    <h2>Workers</h2>{workers.map(w => <p key={w.id}>{w.id} · {w.model} · {Date.now() - w.lastSeen.getTime() < 120000 ? "Recently seen" : "Offline"} · {w.lastSeen.toISOString()}</p>)}
    <h2>Review queue</h2><p>{jobs.length} recent jobs · {jobs.filter(j=>j.status==="QUEUED").length} queued · {jobs.filter(j=>j.status==="RUNNING").length} running · {jobs.filter(j=>j.status==="MANUAL").length} manual fallback</p>{jobs.map(j => <article key={j.id} style={{ borderTop: "1px solid #aaa", padding: 16 }}><Link href={`/estimator/${j.orderId}`}>{j.orderId}</Link><p>{j.status} · {j.attempts} attempts · {j.createdAt.toISOString()}</p><AdvisoryReview job={j}/>{j.status === "MANUAL" && j.attempts < 3 && <form action={retry}><input type="hidden" name="jobId" value={j.id}/><button type="submit" className="nj2-btn nj2-btn-secondary">Retry shadow review</button></form>}<details><summary>Evidence and audit history</summary><pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify({ input: j.input, events: j.events }, null, 2)}</pre></details></article>)}
  </main></div>;
}
