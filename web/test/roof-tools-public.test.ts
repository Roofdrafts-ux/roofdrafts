import {describe,expect,it} from "vitest";
import {authConfig} from "@/lib/auth.config";
import {roofTools} from "@/lib/roof-tool-catalog";
import {MAX_HANDOFF_MS,readToolOrderDraft,toolOrderType} from "@/lib/roof-tool-order-handoff";

const allowed=(pathname:string)=>authConfig.callbacks!.authorized!({
  auth:null,request:{nextUrl:new URL("https://roofdrafts.com"+pathname)}
} as Parameters<NonNullable<NonNullable<typeof authConfig.callbacks>["authorized"]>>[0]);
describe("RoofDrafts free tools remain separate from accounts and orders",()=>{
  it("opens tool pages and their exact public logo, not account views or similar paths",()=>{
    for(const path of ["/tools","/assets/roofdrafts-mark.svg",...roofTools.map(t=>"/tools/"+t.slug)])expect(allowed(path)).toBe(true);
    for(const path of ["/tools-internal","/dashboard","/admin","/report/private"])expect(allowed(path)).toBe(false);
  });
  it("uses only mapped report choices and a short-lived local address",()=>{
    expect(toolOrderType("pdf_plus_sketch")).toBe("threeD");
    expect(toolOrderType("unknown")).toBeNull();
    expect(readToolOrderDraft(JSON.stringify({at:100,address:"123 Fiction Lane, Dallas, TX"}),200)).toEqual({address:"123 Fiction Lane",city:"Dallas, TX"});
    expect(readToolOrderDraft(JSON.stringify({at:100,address:"123 Fiction Lane"}),100+MAX_HANDOFF_MS)).toBeNull();
  });
});
