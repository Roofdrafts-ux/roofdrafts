// Retired Google Solar adapter. Pure geometry conversion is retained for existing synthetic tests.
import type { RoofModel, Vec3, Edge } from "@/lib/roofcalc";
import type { ExtractedRoof, RoofExtractor } from "./types";

const M_TO_FT = 3.280839895;
const M2_TO_FT2 = 10.7639104;

export interface SolarRoofSegment {
  pitchDegrees: number;
  azimuthDegrees: number;
  /** Sloped surface area of the segment, m². */
  areaMeters2: number;
}

/**
 * Best-effort mapping of Solar roof segments into a valid RoofModel: each segment becomes a
 * pitched rectangular facet (eave→ridge), laid out in a row. Approximate topology (no shared
 * ridges/valleys) — a draft for the estimator to correct — but totals/pitch are faithful and
 * the geometry is valid for the engine. Pure.
 */
export function solarToRoofModel(segments: SolarRoofSegment[], name = "Google Solar draft"): RoofModel {
  const v: Record<string, Vec3> = {};
  const facets: RoofModel["facets"] = [];
  const edges: Edge[] = [];
  let cursorX = 0;
  const GAP = 2;

  segments.forEach((seg, i) => {
    const pitch12 = Math.max(0, 12 * Math.tan((seg.pitchDegrees * Math.PI) / 180));
    const slope = Math.sqrt(1 + (pitch12 / 12) ** 2) || 1;
    // surface area → plan (footprint) area, then a square footprint of side s.
    const planFt2 = (seg.areaMeters2 * M2_TO_FT2) / slope;
    const s = Math.max(6, Math.sqrt(planFt2)); // floor to keep tiny segments valid
    const rise = (pitch12 / 12) * s; // ridge height over the run `s`
    const x0 = cursorX;
    const ids = [`s${i}a`, `s${i}b`, `s${i}c`, `s${i}d`];
    v[ids[0]] = [x0, 0, 0]; // eave-left
    v[ids[1]] = [x0 + s, 0, 0]; // eave-right
    v[ids[2]] = [x0 + s, s, rise]; // ridge-right
    v[ids[3]] = [x0, s, rise]; // ridge-left
    facets.push({ id: `S${i}`, verts: ids });
    edges.push(
      { type: "eave", a: ids[0], b: ids[1] },
      { type: "ridge", a: ids[3], b: ids[2] },
      { type: "rake", a: ids[0], b: ids[3] },
      { type: "rake", a: ids[1], b: ids[2] }
    );
    cursorX += s + GAP;
  });

  return { name, v, facets, edges };
}

/** Retained for compatibility with tests and historic references. Network calls are disabled. */
export class GoogleSolarExtractor implements RoofExtractor {
  readonly source = "google-solar";
  constructor(_apiKey: string) {}
  async extract(_address: string): Promise<ExtractedRoof> {
    throw new Error("Google Solar extraction is disabled for unauthorized general roofing measurements.");
  }
}
