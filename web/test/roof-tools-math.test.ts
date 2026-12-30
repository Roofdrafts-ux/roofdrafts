import { isRoofReferenceBitmap } from "../src/components/RoofSatelliteMap";
import { describe, expect, it } from "vitest";
import { calculateAccessories, calculateClaim, calculateRoof, pitchMultiplier, polygonMeasure, referenceScale } from "../src/lib/roofMath";

describe("local roof geometry", () => {
  const corners = [{x:2,y:2},{x:8,y:2},{x:8,y:6},{x:2,y:6}];
  it("calibrates the outline, including reversed orientation", () => {
    expect(polygonMeasure(corners, 10)).toEqual({area:2400,perimeter:200});
    expect(polygonMeasure(corners.slice().reverse(), 10)).toEqual({area:2400,perimeter:200});
  });
  it("rejects self-crossing, overlaps, duplicate corners and invalid scale", () => {
    expect(()=>polygonMeasure([corners[0],corners[2],corners[1],corners[3]],10)).toThrow(/crossing/);
    expect(()=>polygonMeasure([corners[0],corners[1],{x:5,y:2},corners[3]],10)).toThrow(/overlapping/);
    expect(()=>polygonMeasure([corners[0],corners[1],corners[1],corners[3]],10)).toThrow(/duplicate/);
    expect(()=>polygonMeasure(corners,0)).toThrow(/Scale/);
  });
  it("computes square and package quantities without rounding an exact pack up", () => {
    expect(pitchMultiplier(12)).toBeCloseTo(Math.SQRT2);
    const roof=calculateRoof(1000,0,20,3);
    expect(roof).toEqual({multiplier:1,degrees:0,slopedArea:1000,baseSquares:10,orderSquares:12,bundles:36,fourSquareRolls:3,tenSquareRolls:2,sheets:38});
    expect(calculateRoof(1000,12,10,4).bundles).toBe(63);
    expect(()=>calculateRoof(0,6,10,3)).toThrow(/Footprint/);
    expect(()=>calculateRoof(1000,19,10,3)).toThrow(/Pitch/);
  });
});

describe("accessory estimates", () => {
  const fixture={eaves:100,rakes:40,valleys:20,ridgeHip:45,wall:12,overhang:12,rise:6,courses:1 as const,shieldRollArea:195,starterBundleFeet:100,ridgeBundleFeet:25,valleyWidth:3};
  it("projects horizontal overhang plus 24 inches onto slope and includes valley coverage", () => {
    const out=calculateAccessories(fixture);
    expect(out.eaveShieldWidth).toBeCloseTo(3*Math.hypot(1,.5));
    expect(out.shieldArea).toBeCloseTo(100*3*Math.hypot(1,.5)+60);
    expect(out.shieldRolls).toBe(3);
    expect(out.drip).toBeCloseTo(154);
    expect(out.dripSticks).toBe(16);
    expect(out.starterBundles).toBe(2);
    expect(out.ridgeBundles).toBe(2);
    expect(out.wall).toBe(12);
  });
  it("applies selected coverage and rejects zero packaging and negative lengths", () => {
    expect(calculateAccessories({...fixture,courses:2}).eaveShieldWidth).toBe(6);
    expect(calculateAccessories({...fixture,overhang:72,rise:12}).eaveShieldWidth).toBeCloseTo(8*Math.SQRT2);
    expect(()=>calculateAccessories({...fixture,shieldRollArea:0})).toThrow(/coverage/);
    expect(()=>calculateAccessories({...fixture,eaves:-3})).toThrow(/Eaves/);
  });
});

describe("illustrative claim estimates", () => {
  const fixture={rcv:30_000,deductible:1000,age:15,lifespan:30,recoverable:true,op:"compound" as const,depreciableBasis:20_000};
  it("separates depreciation, compound O&P and deductible once", () => {
    expect(calculateClaim(fixture)).toEqual({replacement:36300,acv:26300,deductible:1000,overhead:3000,profit:3300,depreciation:10000,initial:25300,holdback:10000,final:35300});
    expect(calculateClaim({...fixture,op:"simple"}).replacement).toBe(36000);
    expect(calculateClaim({...fixture,op:"none"}).replacement).toBe(30000);
  });
  it("supports nonrecoverable depreciation, caps and values below deductible", () => {
    expect(calculateClaim({...fixture,recoverable:false,maxDepreciationPercent:25})).toMatchObject({initial:30300,holdback:0,final:30300,depreciation:5000});
    expect(calculateClaim({...fixture,deductible:50_000})).toMatchObject({initial:0,holdback:0,final:0});
    expect(()=>calculateClaim({...fixture,depreciableBasis:30001})).toThrow(/Depreciable amount/);
  });
});

describe("local reference image", () => {
  it("accepts only recognized raster signatures", () => {
    expect(isRoofReferenceBitmap(Uint8Array.from([137,80,78,71,13,10,26,10]))).toBe(true);
    expect(isRoofReferenceBitmap(Uint8Array.from([255,216,255]))).toBe(true);
    expect(isRoofReferenceBitmap(new TextEncoder().encode("RIFF1234WEBP"))).toBe(true);
    expect(isRoofReferenceBitmap(new TextEncoder().encode("RIFF1234WAVE"))).toBe(false);
    expect(isRoofReferenceBitmap(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBe(false);
  });
  it("calibrates a diagonal without stretching image coordinates", () => {
    expect(referenceScale([{x:1,y:1},{x:4,y:5}], 50)).toBe(10);
    expect(()=>referenceScale([{x:1,y:1},{x:1,y:1}],50)).toThrow(/Separate/);
    expect(()=>referenceScale([{x:1,y:1}],50)).toThrow(/two endpoints/);
    expect(()=>referenceScale([{x:1,y:1},{x:4,y:5}],0)).toThrow(/Known distance/);
  });
});
