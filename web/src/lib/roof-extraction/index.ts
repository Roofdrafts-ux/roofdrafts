import "server-only";
import { MockExtractor } from "./mock";
import type { RoofExtractor } from "./types";

/** General roofing has no authorized Solar agreement. Legacy environment
 * settings cannot enable Google Solar or synthetic production measurements. */
export function getRoofExtractor(): RoofExtractor {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Automated roof extraction is unavailable. Continue with manual drafting using authorized measurement sources.");
  }
  return new MockExtractor();
}

export type { ExtractedRoof, RoofExtractor } from "./types";
