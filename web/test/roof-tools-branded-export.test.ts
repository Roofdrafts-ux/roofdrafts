import {PDFDocument} from "pdf-lib";
import {expect,it} from "vitest";
import {brandedEstimatePdf} from "@/lib/roof-tool-export";
import {sampleEstimate} from "@/lib/esxParser";

it("creates a separate branded PDF without modifying extracted photos or source rows",async()=>{
  const result=await sampleEstimate();
  const before=JSON.stringify(result.lineItems);
  const photo=new Uint8Array(await result.photos[0].blob.arrayBuffer());
  const output=await brandedEstimatePdf(result);
  const pdf=await PDFDocument.load(await output.arrayBuffer());
  expect(output.type).toBe("application/pdf");
  expect(pdf.getTitle()).toContain("RoofDrafts");
  expect(pdf.getAuthor()).toBe("Exported with RoofDrafts");
  expect(pdf.getPageCount()).toBe(1);
  expect(JSON.stringify(result.lineItems)).toBe(before);
  expect(new Uint8Array(await result.photos[0].blob.arrayBuffer())).toEqual(photo);
});
