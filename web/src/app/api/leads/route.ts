import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { roofLeadSchema, type RoofLeadResponse } from "@/lib/roof-tools-leads";

export const runtime = "nodejs";

const requestLimit = 8192;
const acknowledgementLimit = 1024;
const noCache = { "Cache-Control": "no-store" };
const unavailable = "Report requests are unavailable here right now. You can still use the tools or order directly.";

class BodyTooLarge extends Error {}

async function boundedJson(
  message: Pick<Request, "body" | "headers">,
  maxBytes: number,
): Promise<unknown> {
  const length = message.headers.get("content-length");
  if (length !== null && (!/^\d{1,9}$/.test(length) || Number(length) > maxBytes)) {
    throw new BodyTooLarge();
  }
  if (!message.body) throw new Error("Missing request body");
  const reader = message.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let json = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw new BodyTooLarge();
      json += decoder.decode(value, { stream: true });
    }
    return JSON.parse(json + decoder.decode()) as unknown;
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function result(body: RoofLeadResponse, status: number, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...noCache, ...headers } });
}

function isJson(headers: Headers) {
  return headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() === "application/json";
}

function webhookUrl() {
  // Configuration is deliberately off until the receiving service is approved.
  // Netlify previews and branch deploys never forward real lead information.
  if (process.env.LEAD_WEBHOOK_ENABLED !== "true" ||
      (process.env.CONTEXT && process.env.CONTEXT !== "production")) return null;
  try {
    const url = new URL(process.env.LEAD_WEBHOOK_URL ?? "");
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.hash ||
        isIP(host.replace(/^\[|\]$/g, "")) || !host.includes(".") ||
        /\.(local|internal|localhost)\.?$/.test(host)) return null;
    return url;
  } catch {
    return null;
  }
}

function matchingOrigin(origin:string|null,requestUrl:string){
  if(!origin)return false;
  const target=new URL(requestUrl);
  if(origin===target.origin)return true;
  // Next's local adapter may normalize 127.0.0.1 into localhost internally.
  // Keep this alias scoped to the same development scheme and port only.
  if(process.env.NODE_ENV!=="development")return false;
  try{
    const from=new URL(origin);
    const loop=(host:string)=>host==="localhost"||host==="127.0.0.1";
    return from.origin===origin&&loop(from.hostname)&&loop(target.hostname)&&
      from.protocol===target.protocol&&from.port===target.port;
  }catch{return false;}
}

export async function POST(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");
  const fetchSite = req.headers.get("sec-fetch-site");
  if (!matchingOrigin(origin,req.url) || (fetchSite && fetchSite !== "same-origin")) {
    return result({ success: false, error: "Open the RoofDrafts tool to submit this request." }, 403);
  }
  if (!isJson(req.headers)) {
    return result({ success: false, error: "Only the report request form is accepted." }, 415);
  }

  const destination = webhookUrl();
  if (!destination) return result({ success: false, error: unavailable }, 503);
  // Existing per-instance Netlify limiter; this is not a distributed abuse quota.
  const rl = rateLimit(`tools-lead:${clientIp(req.headers).slice(0, 64)}`, 6, 60_000);
  if (!rl.ok) {
    return result({ success: false, error: "Too many requests. Please try again shortly." }, 429,
      { "Retry-After": String(rl.retryAfterSec) });
  }

  let input: unknown;
  try {
    input = await boundedJson(req, requestLimit);
  } catch (error) {
    if (error instanceof BodyTooLarge) {
      return result({ success: false, error: "The report request is too large." }, 413);
    }
    return result({ success: false, error: "The report request could not be read." }, 400);
  }

  const parsed = roofLeadSchema.safeParse(input);
  if (!parsed.success) {
    return result({ success: false, error: "Check the report details and confirm you want to submit them." }, 400);
  }
  const leadId = randomUUID();
  const { sourceTool, propertyAddress, fullName, email, phone, reportType, urgency, diagnosticSummary } = parsed.data;
  const token = process.env.LEAD_WEBHOOK_TOKEN?.trim();

  try {
    const response = await fetch(destination, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        leadId, sourceTool, propertyAddress, fullName, email, phone: phone || undefined,
        reportType, urgency, diagnosticSummary: diagnosticSummary || undefined,
        timestamp: new Date().toISOString(), consent: true,
      }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    // A 2xx alone is not proof that the receiver accepted a named lead.
    if (!response.ok || !isJson(response.headers)) throw new Error("No receipt");
    const ack = await boundedJson(response, acknowledgementLimit);
    if (typeof ack !== "object" || ack === null ||
        !("success" in ack) || ack.success !== true ||
        !("leadId" in ack) || ack.leadId !== leadId) throw new Error("No matching receipt");

    return result({ success: true, leadId }, 201);
  } catch {
    // Never return or log destination URLs, contact data, tokens or receiver bodies.
    return result({
      success: false,
      error: "RoofDrafts could not confirm receipt of this request. You can still order directly.",
    }, 502);
  }
}
