import { expect, it } from "vitest";
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream } from "pdf-lib";
import { renderInvoicePdf } from "@/lib/invoice-pdf";

it("prints all one hundred order numbers and the final total in a multipage invoice", async()=>{
  const date = new Date("2026-12-31T20:00:00Z");
  const orders = Array.from({length:100},(_,i)=>({displayId:"RD-"+String(i+100),address:"Synthetic property "+String(i+1),
    reportType:"residential",priceUsd:1500,date}));
  const output = await renderInvoicePdf({number:"INV-FIXTURE",status:"DRAFT",billingMonth:"2026-12",orgName:"Synthetic roofing",
    createdAt:date,dueAt:null,subtotalUsd:150000,discountUsd:0,totalUsd:150000,lines:orders});
  const pdf = await PDFDocument.load(output);
  expect(pdf.getPageCount()).toBeGreaterThan(1);
  const content=pdf.getPages().flatMap(page=>{
    const streams=page.node.Contents();
    return streams instanceof PDFArray ? Array.from({length: streams.size()},(_,i)=>streams.lookup(i,PDFRawStream)) :
      streams instanceof PDFRawStream ? [streams] : [];
  }).map(s=>Buffer.from(decodePDFRawStream(s).decode()).toString("ascii")).join("\n");
  for (const item of orders) expect(content.match(new RegExp("<"+Buffer.from(item.displayId).toString("hex")+">","gi"))?.length).toBe(1);
  expect(content.toUpperCase()).toContain(Buffer.from("$1,500.00").toString("hex").toUpperCase());
});
