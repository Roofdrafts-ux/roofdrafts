import { describe, it, expect } from "vitest";
import { validateTransition, ALLOWED_TRANSITIONS } from "@/lib/order-status";

const ctx = (over: Partial<{ hasModel: boolean; isMock: boolean; hasPdf: boolean; aiDrafted: boolean }> = {}) => ({
  hasModel: true,
  hasPdf: true,
  isMock: false,
  aiDrafted: false,
  ...over,
});

describe("order status state machine", () => {
  it("allows PENDING → MODELING", () => {
    expect(validateTransition("PENDING", "MODELING", ctx()).ok).toBe(true);
  });

  it("rejects illegal edges (PENDING → DELIVERED)", () => {
    const r = validateTransition("PENDING", "DELIVERED", ctx());
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/Cannot move/);
  });

  it("CANCELLED is terminal", () => {
    expect(ALLOWED_TRANSITIONS.CANCELLED).toHaveLength(0);
  });

  it("QA_REVIEW requires a saved model", () => {
    expect(validateTransition("MODELING", "QA_REVIEW", ctx({ hasModel: false })).ok).toBe(false);
    expect(validateTransition("MODELING", "QA_REVIEW", ctx({ hasModel: true })).ok).toBe(true);
  });

  // The core safety invariant for the whole product:
  it("BLOCKS delivery of a mock-imagery model", () => {
    const r = validateTransition("QA_REVIEW", "DELIVERED", ctx({ isMock: true }));
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/mock/i);
  });

  it("allows delivery of a real (non-mock) model", () => {
    expect(validateTransition("QA_REVIEW", "DELIVERED", ctx({ isMock: false })).ok).toBe(true);
  });

  it("does not mark a report delivered when no PDF was prepared", () => {
    expect(validateTransition("QA_REVIEW","DELIVERED",ctx({hasPdf:false})).error).toMatch(/prepare the PDF/);
  });

  // AI-assisted measurement: unverified drafts cannot advance.
  it("BLOCKS QA_REVIEW for an unverified AI draft", () => {
    const r = validateTransition("MODELING", "QA_REVIEW", ctx({ aiDrafted: true }));
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/AI draft/i);
  });

  it("BLOCKS delivery of an unverified AI draft", () => {
    expect(validateTransition("QA_REVIEW", "DELIVERED", ctx({ aiDrafted: true })).ok).toBe(false);
  });

  it("allows QA once the AI draft is human-verified (aiDrafted=false)", () => {
    expect(validateTransition("MODELING", "QA_REVIEW", ctx({ aiDrafted: false })).ok).toBe(true);
  });
});
