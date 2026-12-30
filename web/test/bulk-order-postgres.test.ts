import { afterAll, expect, it, vi } from "vitest";
import { POST } from "@/app/api/orders/bulk/route";
import { prisma } from "@/lib/prisma";
import { EMPTY_BULK_ROW } from "@/lib/bulk-orders";

const mocks=vi.hoisted(()=>({session:null as null|{user:{id:string;role:string;email:string}},organizationId:null as string|null,alert:vi.fn(async()=>{})}));
vi.mock("@/lib/auth",()=>({auth:async()=>mocks.session}));
vi.mock("@/lib/org",()=>({getCurrentMembership:async()=>mocks.organizationId?{organizationId:mocks.organizationId}:null}));
vi.mock("@/lib/notify",()=>({alertBulkOrders:mocks.alert}));
vi.mock("@/lib/rate-limit",()=>({rateLimit:()=>({ok:true})}));
const fixture=process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE;
afterAll(async()=>{if(fixture&&fixture===process.env.DATABASE_URL)await prisma.$disconnect();});
const reference="c7ef0165-a8ef-4231-99d6-6a61106e01bc";
const single={...EMPTY_BULK_ROW,address:"100 Synthetic Rd",city:"Denver",state:"CO",zip:"80211"};
const rows=[single,{...single,address:"101 Synthetic Rd",format:"esx"}];
const call=(body:Record<string,unknown>)=>POST(new Request("http://127.0.0.1/api/orders/bulk",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({
  key:reference,rows,organizationId:mocks.organizationId,confirm:true,expectedCents:3200,...body
})}));

it.runIf(!!fixture)("writes a 100-roof batch and scoped atomic receipts, with no duplicate orders under retries",async()=>{
  if(fixture!==process.env.DATABASE_URL||fixture!==process.env.DIRECT_URL)throw Error("Dedicated fixture required");
  const d=new URL(fixture!);
  if(d.hostname!=="127.0.0.1"||d.port!=="55481"||d.username!=="roofdrafts_fixture"||d.pathname!=="/roofdrafts_signup_fixture")throw Error("Refusing non-fixture database");
  const email="bulk@example.test";
  const user=await prisma.user.create({data:{email,name:"Fixture"}});
  const org=await prisma.organization.create({data:{name:"Bulk fixture",type:"COMPANY",members:{create:{role:"OWNER",userId:user.id}}}});
  mocks.organizationId=org.id;
  expect((await call({})).status).toBe(401);
  mocks.session={user:{id:user.id,email,role:"ADMIN"}};
  expect((await call({})).status).toBe(403);
  mocks.session.user.role="CUSTOMER";
  expect((await call({confirm:false})).status).toBe(400);
  expect((await call({expectedCents:1})).status).toBe(409);
  expect((await call({organizationId:"other-org"})).status).toBe(409);
  expect((await call({rows:[rows[0],rows[0]]})).status).toBe(400);
  expect(await prisma.order.count()).toBe(0);

  const responses=await Promise.all([call({}),call({}),call({rows:[single,{...rows[1],notes:"Another payload"}]})]);
  const byStatus=responses.map(r=>r.status);
  // The edited payload can race to win; either way only one transaction commits.
  expect(byStatus.filter(x=>x===201)).toHaveLength(1);
  expect(byStatus).toContain(409);
  expect(await prisma.order.count()).toBe(2);
  expect(mocks.alert).toHaveBeenCalledTimes(1);
  const created=await responses[byStatus.indexOf(201)].json();
  expect(created.orders.map((r:{priceUsd:number})=>r.priceUsd)).toEqual([1500,1700]);
  expect(new Set(created.orders.map((r:{displayId:string})=>r.displayId)).size).toBe(2);
  const replay=await call(byStatus[2]===201?{rows:[single,{...rows[1],notes:"Another payload"}]}:{});
  expect(replay.status).toBe(200);
  expect((await replay.json()).orders).toEqual(created.orders);
  expect(mocks.alert).toHaveBeenCalledTimes(1);
  const orders=await prisma.order.findMany();
  expect(orders.every(o=>o.userId===user.id&&o.organizationId===org.id&&o.status==="PENDING"&&o.paymentStatus==="UNPAID"&&o.stripePaymentIntentId===null)).toBe(true);
  expect(orders.find(o=>o.reportType==="3d-esx")?.notes?.startsWith("Requested sketch format: ESX")).toBe(true);

  const large=Array.from({length:100},(_,i)=>({...single,address:(1000+i)+" Fixture Pkwy"}));
  const bulk=await call({key:"8714f353-8126-4d43-8f82-3b551a581ab4",rows:large,expectedCents:150000});
  expect(bulk.status).toBe(201);
  expect((await bulk.json()).orders).toHaveLength(100);
  expect(await prisma.order.count()).toBe(102);
  expect(mocks.alert).toHaveBeenCalledTimes(2);

  const broken={...single,address:"701 Rollback Rd"};
  await prisma.$executeRawUnsafe('ALTER TABLE "orders" ADD CONSTRAINT "bulk_fixture_rollback" CHECK ("address" NOT LIKE \'701 Rollback Rd%\')');
  try{
    await expect(call({key:"dc8789b0-b2f1-4567-b444-80ebab628bcd",rows:[rows[0],broken],expectedCents:3000})).rejects.toThrow();
    expect(await prisma.order.count()).toBe(102);
    expect(mocks.alert).toHaveBeenCalledTimes(2);
  }finally{
    await prisma.$executeRawUnsafe('ALTER TABLE "orders" DROP CONSTRAINT "bulk_fixture_rollback"');
  }
},20000);
