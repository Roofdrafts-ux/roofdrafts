import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/leads/route";
import { __resetRateLimits } from "@/lib/rate-limit";

const origin = "https://roofdrafts.example";
const target = "https://roofdrafts.example/api/leads";
const fixture = {
  sourceTool: "roof-pitch-waste-calculator",
  propertyAddress: "108 Example Way, Fictional City",
  fullName: "Test Roofer",
  email: "roofer@fictional.example",
  phone: "",
  reportType: "residential_pdf",
  urgency: "standard",
  diagnosticSummary: "Example order request.",
  consent: true,
  timestamp: "2000-01-01T00:00:00Z",
};

function post(data: unknown = fixture, headers: Record<string, string> = {}) {
  return POST(new Request(target, {
    method: "POST",
    headers: { "content-type": "application/json", origin, "sec-fetch-site": "same-origin", ...headers },
    body: JSON.stringify(data),
  }));
}

describe("RoofDrafts tool leads, synthetic receiver only", () => {
  const receiver = vi.fn<typeof fetch>();

  beforeEach(() => {
    __resetRateLimits();
    receiver.mockReset();
    vi.stubEnv("LEAD_WEBHOOK_ENABLED", "true");
    vi.stubEnv("LEAD_WEBHOOK_URL", "https://receipts.example/internal/roofdrafts");
    vi.stubEnv("LEAD_WEBHOOK_TOKEN", "fixture-token");
    vi.stubEnv("CONTEXT", "production");
    vi.stubGlobal("fetch", receiver);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("requires the receiver to acknowledge the exact server-generated lead identifier", async () => {
    receiver.mockImplementation(async (url, options) => {
      expect(String(url)).toBe("https://receipts.example/internal/roofdrafts");
      expect(options?.redirect).toBe("error");
      expect(options?.method).toBe("POST");
      expect(options?.signal?.aborted).toBe(false);
      const payload = JSON.parse(String(options?.body));
      expect(payload.propertyAddress).toBe(fixture.propertyAddress);
      expect(payload.timestamp).not.toBe(fixture.timestamp);
      expect(new Date(payload.timestamp).getTime()).toBeGreaterThan(Date.parse(fixture.timestamp));
      expect(payload.phone).toBeUndefined();
      expect(payload).not.toHaveProperty("file");
      expect(payload).not.toHaveProperty("prices");
      expect(payload.leadId).toMatch(/^[a-f0-9-]{36}$/);
      return Response.json({ success: true, leadId: payload.leadId });
    });
    const response = await post();
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const output = await response.json();
    expect(Object.keys(output).sort()).toEqual(["leadId", "success"]);
    expect(output).toMatchObject({ success: true });
    expect(receiver).toHaveBeenCalledOnce();
  });

  it("cannot confirm a send based on a generic or mismatched HTTP success", async () => {
    receiver.mockResolvedValueOnce(Response.json({ accepted: true }))
      .mockResolvedValueOnce(Response.json({ success: true, leadId: "unrelated-fixture" }))
      .mockRejectedValueOnce(Error("not routed"));
    for (let i = 0; i < 3; i++) {
      const response = await post();
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({
        success: false,
        error: "RoofDrafts could not confirm receipt of this request. You can still order directly.",
      });
    }
  });

  it("leaves unconfigured, disabled and preview deployments unable to send", async () => {
    vi.stubEnv("LEAD_WEBHOOK_ENABLED", undefined);
    expect((await post()).status).toBe(503);
    vi.stubEnv("LEAD_WEBHOOK_ENABLED", "true");
    vi.stubEnv("LEAD_WEBHOOK_URL", undefined);
    expect((await post()).status).toBe(503);
    vi.stubEnv("LEAD_WEBHOOK_URL", "https://receipts.example/internal/roofdrafts");
    vi.stubEnv("CONTEXT", "deploy-preview");
    expect((await post()).status).toBe(503);
    expect(receiver).not.toHaveBeenCalled();
  });

  it("accepts only consented form fields from the current origin", async () => {
    expect((await post(fixture, { origin: "https://other.example" })).status).toBe(403);
    expect((await post(fixture, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post(fixture, { "content-type": "multipart/form-data" })).status).toBe(415);
    expect((await post({ ...fixture, consent: false })).status).toBe(400);
    expect((await post({ ...fixture, proprietaryPrices: ["not-accepted"] })).status).toBe(400);
    expect((await post({ ...fixture, sourceTool: "unknown-tool" })).status).toBe(400);
    expect((await post({ ...fixture, propertyAddress: "" })).status).toBe(400);
    expect(receiver).not.toHaveBeenCalled();
  });

  it("bounds body bytes even without a content-length header", async () => {
    expect((await post({ ...fixture, diagnosticSummary: "x".repeat(9000) })).status).toBe(413);
    expect(receiver).not.toHaveBeenCalled();
  });

  it("dampens repeated submissions on the current instance", async () => {
    receiver.mockResolvedValue(new Response(null, { status: 503 }));
    for (let i = 0; i < 6; i++) expect((await post()).status).toBe(502);
    const response = await post();
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(receiver).toHaveBeenCalledTimes(6);
  });
});
