import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/signup/route";
const mock = vi.hoisted(() => ({find:vi.fn(),create:vi.fn(),org:vi.fn(),consent:vi.fn(),setting:vi.fn(),recipients:vi.fn(),notify:vi.fn(),audit:vi.fn(),verify:vi.fn()}));
vi.mock("@/lib/prisma",()=>({prisma:{user:{findUnique:mock.find,create:mock.create},consentRecord:{create:mock.consent}}}));
vi.mock("@/lib/org",()=>({createOrgForUser:mock.org}));
vi.mock("@/lib/settings",()=>({getSetting:mock.setting,getEmails:mock.recipients}));
vi.mock("@/lib/email",()=>({getEmailer:()=>({send:mock.notify})}));
vi.mock("@/lib/audit",()=>({writeAudit:mock.audit}));
vi.mock("@/lib/account",()=>({sendVerificationEmail:mock.verify}));
vi.mock("@/lib/rate-limit",()=>({rateLimit:()=>({ok:true}),clientIp:()=>"127.0.0.1"}));
vi.mock("bcryptjs",()=>({default:{hash:async()=>"test-hash"}}));
function signup(accountType="company"){
 return POST(new NextRequest("http://127.0.0.1/api/auth/signup",{method:"POST",body:JSON.stringify({email:"TEST@example.test",password:"long-test-password",name:"Test",accountType,companyName:"Test Roofs",monthlyVolume:"5-20"}),headers:{"content-type":"application/json","user-agent":"signup test"}}));
}
beforeEach(()=>{vi.resetAllMocks();mock.find.mockResolvedValue(null);mock.create.mockResolvedValue({id:"test-user"});mock.setting.mockResolvedValue("");mock.recipients.mockResolvedValue([]);mock.notify.mockResolvedValue({ok:true});});
it("writes login, terms, company and owner together in one Prisma nested write",async()=>{
 expect((await signup()).status).toBe(201);
 expect(mock.create).toHaveBeenCalledExactlyOnceWith({data:expect.objectContaining({
  email:"test@example.test",accounts:{create:expect.objectContaining({providerAccountId:"test@example.test"})},
  memberships:{create:{role:"OWNER",organization:{create:{name:"Test Roofs",type:"COMPANY"}}}},
  consentRecords:{create:expect.objectContaining({type:"terms_v1",userAgent:"signup test"})},
 })});
 expect(mock.org).not.toHaveBeenCalled();expect(mock.consent).not.toHaveBeenCalled();
 expect(mock.verify).toHaveBeenCalledOnce();
});
it("keeps individual signup on the same atomic path",async()=>{
 expect((await signup("individual")).status).toBe(201);
 expect(mock.create.mock.calls[0][0].data.memberships.create.organization.create).toEqual({name:"Test",type:"INDIVIDUAL"});
});
it("reports the verified pooler error as temporary and does not send notifications",async()=>{
 mock.find.mockRejectedValue({cause:{originalCode:"XX000",originalMessage:"(EAUTHQUERY) authentication query failed: connection to database not available"}});
 const response=await signup();
 expect(response.status).toBe(503);
 expect(response.headers.get("Retry-After")).toBe("60");
 expect((await response.json()).error).not.toContain("EAUTHQUERY");
 expect(mock.create).not.toHaveBeenCalled();expect(mock.verify).not.toHaveBeenCalled();
});
it("keeps unrelated database errors distinct",async()=>{
 mock.create.mockRejectedValue({code:"P2022"});
 expect((await signup()).status).toBe(500);
 expect(mock.verify).not.toHaveBeenCalled();
});
it("does not report a committed signup failed if optional booking retrieval fails",async()=>{
 mock.setting.mockRejectedValue(Error("booking unavailable"));
 const response=await signup();
 expect(response.status).toBe(201);
 expect((await response.json()).bookingUrl).toBe("");
});
it("preserves the duplicate response",async()=>{
 mock.find.mockResolvedValue({id:"already-present"});
 expect((await signup()).status).toBe(409);
 expect(mock.create).not.toHaveBeenCalled();
});

it("alerts the designated inbox once for each new account, and preserves existing company-only recipients",async()=>{
 mock.recipients.mockImplementation(async (key:string)=>key==="account_alert_emails"?
  ["Billing@example.test","billing@example.test"]:["billing@example.test","sales@example.test"]);
 expect((await signup("individual")).status).toBe(201);
 expect(mock.notify.mock.calls.map(([m])=>[m.to,m.subject])).toEqual([["billing@example.test","New RoofDrafts individual account"]]);
 expect(mock.notify.mock.calls[0][0].text).not.toContain("test@example.test");
 mock.notify.mockClear();
 expect((await signup("company")).status).toBe(201);
 expect(mock.notify.mock.calls.map(([m])=>[m.to,m.subject])).toEqual([["billing@example.test","New RoofDrafts company account"],["sales@example.test","New company lead: Test Roofs"]]);
 mock.notify.mockClear();mock.find.mockResolvedValue({id:"already-present"});
 expect((await signup("company")).status).toBe(409);
 expect(mock.notify).not.toHaveBeenCalled();
});

it("alerts only after the first successful Google signup, not linking or ordinary sign-in",async()=>{
 const {alertNewGoogleAccount}=await import("@/lib/account-alerts");
 mock.recipients.mockImplementation(async (key:string)=>key==="account_alert_emails"?
  ["alerts@example.test","ALERTS@example.test"]:["sales@example.test"]);
 await alertNewGoogleAccount({account:{provider:"google"},isNewUser:false});
 await alertNewGoogleAccount({account:{provider:"credentials"},isNewUser:true});
 await alertNewGoogleAccount({isNewUser:true});
 expect(mock.notify).not.toHaveBeenCalled();
 await alertNewGoogleAccount({account:{provider:"google"},isNewUser:true});
 expect(mock.notify).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
   to:"alerts@example.test",subject:"New RoofDrafts Google sign-in account",
 }));
 expect(mock.recipients).toHaveBeenCalledExactlyOnceWith("account_alert_emails");
});
it("does not block a committed password signup when the staff mail provider rejects",async()=>{
 mock.recipients.mockResolvedValue(["alerts@example.test"]);
 mock.notify.mockRejectedValue(Error("fixture mail unavailable"));
 expect((await signup("individual")).status).toBe(201);
});
