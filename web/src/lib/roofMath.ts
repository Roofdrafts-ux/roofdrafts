export type Point = { x: number; y: number };

function numberIn(value: number, min: number, max: number, name: string) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name} must be between ${min} and ${max}.`);
  }
  return value;
}

export const pitchMultiplier = (rise: number) =>
  Math.hypot(1, numberIn(rise, 0, 18, "Pitch rise") / 12);

function cross(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function touches(a: Point, b: Point, p: Point) {
  return Math.abs(cross(a,b,p)) < 1e-8 && p.x >= Math.min(a.x,b.x) - 1e-8 &&
    p.x <= Math.max(a.x,b.x) + 1e-8 && p.y >= Math.min(a.y,b.y) - 1e-8 &&
    p.y <= Math.max(a.y,b.y) + 1e-8;
}

function intersects(a: Point, b: Point, c: Point, d: Point) {
  if (touches(a,b,c) || touches(a,b,d) || touches(c,d,a) || touches(c,d,b)) return true;
  return Math.sign(cross(a,b,c)) * Math.sign(cross(a,b,d)) < 0 &&
    Math.sign(cross(c,d,a)) * Math.sign(cross(c,d,b)) < 0;
}

export function referenceScale(points: readonly Point[], knownFeet: number) {
  if (points.length !== 2) throw new Error("Mark two endpoints for a known distance on the image.");
  const units = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
  if (!Number.isFinite(units) || units < 0.1) throw new Error("Separate the scale points or choose a longer reference line.");
  return numberIn(numberIn(knownFeet, 0.01, 10_000, "Known distance") / units, 0.01, 1000, "Scale");
}

export function polygonMeasure(points: readonly Point[], feetPerUnit: number) {
  numberIn(feetPerUnit, 0.01, 1000, "Scale");
  if (points.length < 3 || points.length > 50) throw new Error("Add 3 to 50 roof corners.");
  if (points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error("Every corner needs valid coordinates.");
  let twiceArea = 0;
  let perimeter = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length], p = points[(i + points.length - 1) % points.length];
    const edge = Math.hypot(b.x - a.x, b.y - a.y);
    if (edge < 1e-8 || (Math.abs(cross(p,a,b)) < 1e-8 && (touches(a,b,p) || touches(p,a,b)))) {
      throw new Error("Remove duplicate corners or overlapping edges.");
    }
    twiceArea += a.x * b.y - b.x * a.y;
    perimeter += edge;
  }
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue;
      if (intersects(a,b,points[j],points[(j + 1) % points.length])) {
        throw new Error("Trace the outline in order without crossing edges.");
      }
    }
  }
  const area = Math.abs(twiceArea / 2) * feetPerUnit ** 2;
  if (!Number.isFinite(area) || area < 0.01 || !Number.isFinite(perimeter)) throw new Error("The outline must enclose an area.");
  return { area, perimeter: perimeter * feetPerUnit };
}

// Avoid rounding an essentially integer float up by a full package.
const packs = (qty: number, coverage: number) => Math.max(0, Math.ceil(qty / coverage - 1e-10));

export function calculateRoof(area: number, rise: number, waste: number, bundlesPerSquare: number) {
  numberIn(area, 0.01, 10_000_000, "Footprint area");
  numberIn(waste, 0, 100, "Waste percentage");
  numberIn(bundlesPerSquare, 1, 20, "Bundles per square");
  const multiplier = pitchMultiplier(rise);
  const slopedArea = area * multiplier;
  const orderArea = slopedArea * (1 + waste / 100);
  return {
    multiplier, degrees: Math.atan(rise / 12) * 180 / Math.PI, slopedArea,
    baseSquares: slopedArea / 100, orderSquares: orderArea / 100,
    bundles: packs(orderArea, 100 / bundlesPerSquare),
    fourSquareRolls: packs(orderArea, 400), tenSquareRolls: packs(orderArea, 1000),
    sheets: packs(orderArea, 32),
  };
}

export function calculateAccessories(input: {
  eaves: number; rakes: number; valleys: number; ridgeHip: number; wall: number;
  overhang: number; rise: number; courses: 1 | 2; shieldRollArea: number;
  starterBundleFeet: number; ridgeBundleFeet: number; valleyWidth: number;
}) {
  const { eaves, rakes, valleys, ridgeHip, wall, overhang, rise, courses, shieldRollArea, starterBundleFeet, ridgeBundleFeet, valleyWidth } = input;
  for (const [label, length] of Object.entries({ Eaves: eaves, Rakes: rakes, Valleys: valleys, "Ridges and hips": ridgeHip, "Wall flashing": wall })) {
    numberIn(length, 0, 1_000_000, label);
  }
  numberIn(overhang, 0, 240, "Overhang in inches");
  numberIn(valleyWidth, 0, 30, "Valley coverage width");
  if (courses !== 1 && courses !== 2) throw new Error("Select one or two courses.");
  const slope = pitchMultiplier(rise);
  const eaveShieldWidth = Math.max(courses * 3, (overhang / 12 + 2) * slope, rise >= 8 ? 3 : 0);
  const shieldArea = eaves * eaveShieldWidth + valleys * valleyWidth;
  const drip = (eaves + rakes) * 1.1;
  const starter = eaves + rakes;
  return {
    eaveShieldWidth, shieldArea, shieldRolls: packs(shieldArea, numberIn(shieldRollArea, 1, 10_000, "Shield roll coverage")),
    drip, dripSticks: packs(drip, 10), starter,
    starterBundles: packs(starter, numberIn(starterBundleFeet, 1, 10_000, "Starter bundle coverage")),
    ridge: ridgeHip, ridgeBundles: packs(ridgeHip, numberIn(ridgeBundleFeet, 1, 10_000, "Ridge bundle coverage")),
    wall,
  };
}

export function calculateClaim(input: {
  rcv: number; deductible: number; age: number; lifespan: number; recoverable: boolean;
  op: "none" | "simple" | "compound"; depreciableBasis?: number; maxDepreciationPercent?: number;
}) {
  const cents = (n: number) => Math.round((n + Number.EPSILON) * 100);
  const base = cents(numberIn(input.rcv, 0, 10_000_000, "Replacement cost"));
  const deductible = cents(numberIn(input.deductible, 0, 10_000_000, "Deductible"));
  const lifespan = numberIn(input.lifespan, 1, 100, "Material lifespan");
  const age = numberIn(input.age, 0, 150, "Roof age");
  const basis = cents(numberIn(input.depreciableBasis ?? input.rcv, 0, input.rcv, "Depreciable amount"));
  const cap = numberIn(input.maxDepreciationPercent ?? 100, 0, 100, "Depreciation cap") / 100;
  const overhead = input.op === "none" ? 0 : Math.round(base / 10);
  const profit = input.op === "none" ? 0 : Math.round((base + (input.op === "compound" ? overhead : 0)) / 10);
  const replacement = base + overhead + profit;
  const depreciation = Math.round(basis * Math.min(cap, age / lifespan));
  const acv = replacement - depreciation;
  const initial = Math.max(0, acv - deductible);
  const final = Math.max(0, (input.recoverable ? replacement : acv) - deductible);
  return {
    replacement: replacement / 100, acv: acv / 100, deductible: deductible / 100, overhead: overhead / 100,
    profit: profit / 100, depreciation: depreciation / 100, initial: initial / 100,
    holdback: (final - initial) / 100, final: final / 100,
  };
}
