import { afterAll, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { generateInvoiceForOrg, monthlyUnbilledOrders, setInvoiceStatus } from "@/lib/billing";
import { billingPeriod } from "@/lib/monthly-billing-policy";
import { SKETCH_HANDOFF_ACTION } from "@/lib/sketch-handoff";
import { POST as makeIntent } from "@/app/api/stripe/payment-intent/route";
import { NextRequest } from "next/server";
import type { Prisma } from "@/generated/prisma/client";

const mock=vi.hoisted(()=>({userId:"",stripe:vi.fn()}));
vi.mock("@/lib/auth",()=>({auth:async()=>({user:{id:mock.userId}})}));
vi.mock("@/lib/stripe",()=>({stripe:{paymentIntents:{create:mock.stripe}}}));
const fixture=process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE;
const dec=billingPeriod("2026-12")!;
const jan=billingPeriod("2027-01")!;
afterAll(async()=>{if(fixture&&fixture===process.env.DATABASE_URL)await prisma.$disconnect();});

it.runIf(!!fixture)("accounts for exact delivered orders, isolates companies and safely drafts one invoice",async()=>{
  if(fixture!==process.env.DATABASE_URL||fixture!==process.env.DIRECT_URL)throw Error("Dedicated fixture required");
  const d=new URL(fixture!);
  if(d.hostname!=="127.0.0.1"||d.port!=="55481"||d.username!=="roofdrafts_fixture"||d.pathname!=="/roofdrafts_signup_fixture")throw Error("Refusing non-fixture database");
  const user=await prisma.user.create({data:{email:"monthly@example.test",name:"Synthetic owner"}});
  mock.userId=user.id;
  const company=await prisma.organization.create({data:{name:"Synthetic roofing",type:"COMPANY"}});
  const peer=await prisma.organization.create({data:{name:"Synthetic peer",type:"COMPANY"}});
  const individual=await prisma.organization.create({data:{name:"Synthetic individual",type:"INDIVIDUAL"}});
  let n=0;
  const create=async (changes:Partial<Pick<Prisma.OrderUncheckedCreateInput, "organizationId" | "paymentStatus" | "status" | "stripePaymentIntentId" | "reportType" | "priceUsd">>={}, file=true)=>{
    n++;
    return prisma.order.create({data:{
      userId:user.id,organizationId:company.id,address:"Identical fictional address",displayId:"MONTH-FIXTURE-"+n,
      status:"DELIVERED",reportType:"residential",turnaround:"standard",priceUsd:1500,
      deliveredAt:new Date("2026-12-31T22:30:00Z"),
      ...(file?{deliverables:{create:{type:"PDF" as const,url:"https://fictional.example.test/report.pdf"}}}:{}),
      ...changes,
    }});
  };
  const first=await create();
  const paid=await create({paymentStatus:"PAID"});
  await create({paymentStatus:"REFUNDED"});
  const pending=await create({status:"MODELING"});
  const hold=await create({status:"ON_HOLD"});
  const payIntent=await create({stripePaymentIntentId:"pi_synthetic_in_flight"});
  const noPdf=await create({},false);
  const sameAddressPeer=await create({organizationId:peer.id});
  await create({organizationId:individual.id});
  const both=await create({reportType:"3d-esx",priceUsd:1700});
  const sketchLate=await create({reportType:"3d-esx",priceUsd:1700});
  const sketchWaiting=await create({reportType:"3d-esx",priceUsd:1700});
  const handoff=(id:string, createdAt:string, state="handed_off")=>prisma.auditLog.create({
    data:{action:SKETCH_HANDOFF_ACTION,targetType:"order",targetId:id,createdAt:new Date(createdAt),meta:{state,format:"ESX"}},
  });
  await handoff(both.id,"2026-12-31T23:00:00Z");
  await handoff(sketchLate.id,"2027-01-01T16:00:00Z");
  await handoff(sketchWaiting.id,"2026-12-31T23:00:00Z");
  await handoff(sketchWaiting.id,"2026-12-31T23:12:00Z","waiting");
  expect((await monthlyUnbilledOrders([company.id],dec)).map(x=>x.id)).toEqual([first.id,both.id]);
  expect((await monthlyUnbilledOrders([company.id],jan)).map(x=>x.id)).toEqual([sketchLate.id]);
  expect((await monthlyUnbilledOrders([peer.id],dec)).map(x=>x.id)).toEqual([sameAddressPeer.id]);
  const now=new Date("2027-01-05T12:00:00Z");
  await expect(generateInvoiceForOrg(company.id,jan,now)).rejects.toMatchObject({reason:"period-open"});
  await expect(generateInvoiceForOrg(individual.id,dec,now)).rejects.toMatchObject({reason:"not-company"});
  const concurrent=await Promise.allSettled(Array.from({length:4},()=>generateInvoiceForOrg(company.id,dec,now)));
  const successes=concurrent.flatMap(x=>x.status==="fulfilled"?[x.value]:[]);
  expect(successes).toHaveLength(1);
  expect(concurrent.flatMap(x=>x.status==="rejected"?[x.reason.reason]:[])).toEqual(Array(3).fill("already-drafted"));
  const [invoice]=successes;
  expect(invoice).toMatchObject({orderCount:2,subtotalUsd:3200,totalUsd:3200,status:"DRAFT"});
  expect(await prisma.invoice.count({where:{organizationId:company.id}})).toBe(1);
  expect((await prisma.order.findMany({where:{id:{in:[paid.id,pending.id,hold.id,payIntent.id,noPdf.id,sameAddressPeer.id,sketchLate.id,sketchWaiting.id]}}})).every(x=>x.invoiceId===null)).toBe(true);
  expect((await makeIntent(new NextRequest("http://127.0.0.1/api/stripe/payment-intent", {
    method:"POST",body:JSON.stringify({orderId:first.id}) }))).status).toBe(409);
  expect(mock.stripe).not.toHaveBeenCalled();
  await handoff(both.id,"2027-01-05T15:00:00Z","waiting");
  await expect(setInvoiceStatus(invoice.id,"SENT","DRAFT")).rejects.toMatchObject({reason:"orders-changed"});
  expect(await prisma.invoice.findUnique({where:{id:invoice.id},select:{status:true}})).toEqual({status:"DRAFT"});
  expect(await setInvoiceStatus(invoice.id,"VOID","DRAFT")).toMatchObject({status:"VOID"});
  expect(await setInvoiceStatus(invoice.id,"PAID","DRAFT")).toBeNull();
  expect((await monthlyUnbilledOrders([company.id],dec)).map(o=>o.id)).toEqual([first.id]);
},25000);
