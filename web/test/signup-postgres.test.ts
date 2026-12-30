import { afterAll, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/auth/signup/route";
import { prisma } from "@/lib/prisma";

vi.mock("@/lib/audit",()=>({writeAudit:async()=>{}}));
vi.mock("@/lib/account",()=>({sendVerificationEmail:async()=>{}}));
vi.mock("@/lib/settings",()=>({getSetting:async()=>"",getEmails:async()=>[]}));
vi.mock("@/lib/rate-limit",()=>({rateLimit:()=>({ok:true}),clientIp:()=>"127.0.0.1"}));
vi.mock("bcryptjs",()=>({default:{hash:async()=>"test-hash"}}));

const fixture=process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE;
const email="atomic-signup@example.test";
function signup(){
  return POST(new NextRequest("http://127.0.0.1/api/auth/signup",{method:"POST",body:JSON.stringify({
    email,password:"synthetic-password",name:"Atomic Test",accountType:"company",companyName:"Atomic Fixture",
  }),headers:{"content-type":"application/json","user-agent":"roofdrafts-synthetic-rollback-fixture"}}));
}
afterAll(async()=>{if(fixture&&fixture===process.env.DATABASE_URL)await prisma.$disconnect();});
it.runIf(!!fixture)("rolls back all required PostgreSQL rows and lets the same applicant retry cleanly",async()=>{
  if(!fixture||fixture!==process.env.DATABASE_URL)throw Error("This test requires its own fixture database");
  const d=new URL(fixture);
  if(d.hostname!=="127.0.0.1"||d.port!=="55481"||d.username!=="roofdrafts_fixture"||d.pathname!=="/roofdrafts_signup_fixture")
    throw Error("Refusing a non-fixture database");
  await prisma.$executeRawUnsafe(`ALTER TABLE "consent_records" ADD CONSTRAINT "signup_fixture_failure" CHECK ("userAgent" <> 'roofdrafts-synthetic-rollback-fixture')`);
  try{
    expect((await signup()).status).toBe(500);
    expect(await prisma.user.count({where:{email}})).toBe(0);
    expect(await prisma.account.count({where:{providerAccountId:email}})).toBe(0);
    expect(await prisma.organization.count({where:{name:"Atomic Fixture"}})).toBe(0);
    expect(await prisma.organizationMember.count()).toBe(0);
    expect(await prisma.consentRecord.count()).toBe(0);
  }finally{
    await prisma.$executeRawUnsafe('ALTER TABLE "consent_records" DROP CONSTRAINT "signup_fixture_failure"');
  }
  expect((await signup()).status).toBe(201);
  const user=await prisma.user.findUniqueOrThrow({where:{email},include:{accounts:true,memberships:{include:{organization:true}},consentRecords:true}});
  expect(user.accounts).toHaveLength(1);
  expect(user.memberships).toHaveLength(1);
  expect(user.memberships[0]).toMatchObject({role:"OWNER",organization:{name:"Atomic Fixture",type:"COMPANY"}});
  expect(user.consentRecords).toHaveLength(1);
  expect((await signup()).status).toBe(409);
},15000);
