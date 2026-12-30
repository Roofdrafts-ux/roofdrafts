import { claimReview, finishReview, workerAuthorized } from "@/lib/intelligence-queue";
export async function POST(request: Request) {
  if (!workerAuthorized(request.headers.get("authorization"))) return new Response(null, { status: 404 });
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400 });
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 20000) {
      await reader.cancel();
      return new Response(null, { status: 413 });
    }
    chunks.push(value);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  let data;
  try { data = JSON.parse(raw); } catch { return new Response(null, { status: 400 }); }
  if (!data || typeof data.workerId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(data.workerId)) return new Response(null, { status: 400 });
  if (data.action === "claim" && typeof data.model === "string" && data.model.length <= 100) return Response.json(await claimReview(data.workerId, data.model));
  if (data.action === "finish" && typeof data.id === "string" && typeof data.leaseToken === "string") return Response.json({ accepted: await finishReview(data.id, data.workerId, data.leaseToken, data.result) });
  return new Response(null, { status: 400 });
}
