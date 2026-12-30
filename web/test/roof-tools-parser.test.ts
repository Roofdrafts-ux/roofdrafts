import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { extractedPhotosZip, lineItemsCsv, parseEstimate, sampleEstimate } from "../src/lib/esxParser";

describe("offline estimate viewer",()=>{
  it("parses the actual synthetic ZIP sample and exports its local photo",async()=>{
    const parsed=await sampleEstimate();
    expect(parsed.metadata.claim).toBe("SAMPLE-001");
    expect(parsed.rooms).toEqual(["Main roof"]);
    expect(parsed.totals).toEqual({rcv:4220,depreciation:844,acv:3376,roofItems:2});
    expect(parsed.photos[0]?.blob.type).toBe("image/png");
    const zip=await JSZip.loadAsync(await (await extractedPhotosZip(parsed.photos)).arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(["RoofDrafts-README.txt","sample.png"]);
    expect(await zip.file("RoofDrafts-README.txt")?.async("string")).toContain("Exported with RoofDrafts\nhttps://roofdrafts.com");
    expect(await zip.file("sample.png")?.async("uint8array")).toEqual(new Uint8Array(await parsed.photos[0].blob.arrayBuffer()));
    expect(lineItemsCsv(parsed.lineItems)).toContain('"Architectural shingles"');
  });
  it("reads RoofDrafts neutral geometry without inventing prices",async()=>{
    const p=await parseEstimate(new Blob(['<RoofMeasurementReport><Meta><ReportId>RD-DEMO</ReportId></Meta><Facets><Facet id="north" pitch="6/12" planAreaSqFt="120" surfaceAreaSqFt="134.16"/></Facets></RoofMeasurementReport>']));
    expect(p.metadata.claim).toBe("RD-DEMO");
    expect(p.facets).toEqual([{name:"north",pitch:"6/12",areaSqFt:134.16,planAreaSqFt:120}]);
    expect(p.totals.rcv).toBeNull();
  });
  it("reads only explicit square-foot roof polygons from plain geometry exports",async()=>{
    const p=await parseEstimate(new Blob(['<APPLICAD_EXPORT><STRUCTURES><ROOF><FACES><FACE><POLYGON type="Roof" size="50.25" sizeuom="sf" pitch="4" pitchuom="slope"/><POLYGON type="Roof" size="5" sizeuom="m2"/><POLYGON type="Wall" size="12" sizeuom="sf"/></FACE></FACES></ROOF></STRUCTURES></APPLICAD_EXPORT>']));
    expect(p.facets).toEqual([{name:"Facet 1",areaSqFt:50.25,planAreaSqFt:null,pitch:"4/12"}]);
    expect(p.totals.rcv).toBeNull();
    expect(p.lineItems).toHaveLength(0);
  });
  it("declines unsupported XML instead of displaying zero results",async()=>{
    await expect(parseEstimate(new Blob(["<other/>"]))).rejects.toMatchObject({code:"schema"});
  });
  it("leaves incomplete totals blank and protects free-text CSV cells",async()=>{
    const p=await parseEstimate(new Blob(['<XACTDOC><ROOM name="Demo"><LINEITEM description="+Estimate"/><LINEITEM description="Other" rcv="22"/></ROOM></XACTDOC>']));
    expect(p.totals.rcv).toBeNull();
    expect(lineItemsCsv(p.lineItems)).toContain('"\'+Estimate"');
  });
});
