import {it,expect,vi} from "vitest";
import {NextRequest} from "next/server";
import {prisma} from "@/lib/prisma";
import {POST} from "@/app/api/stripe/payment-intent/route";
const mock=vi.hoisted(()=>({userId:"",create:vi.fn(),retrieve:vi.fn()}));
vi.mock("@/lib/auth",()=>({auth:async()=>({user:{id:mock.userId}})}));
vi.mock("@/lib/stripe",()=>({stripe:{paymentIntents:{create:mock.create,retrieve:mock.retrieve}}}));
const url="postgresql://roofdrafts_fixture@127.0.0.1:55481/roofdrafts_signup_fixture";
it.runIf(!!process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE)("reuses a saved payment intent with matching price and identity",async()=>{
  if([process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE,process.env.DATABASE_URL,process.env.DIRECT_URL].some(x=>x!==url))throw Error("Isolated fixture required");
  try{
    const user=await prisma.user.create({data:{email:"intent@example.test"}});
    mock.userId=user.id;
    const org=await prisma.organization.create({data:{name:"Personal fixture",type:"INDIVIDUAL",members:{create:{userId:user.id,role:"OWNER"}}}});
    const order=await prisma.order.create({data:{userId:user.id,organizationId:org.id,address:"Synthetic",reportType:"residential",turnaround:"standard",priceUsd:1500}});
    const intent={id:"pi_fixture",amount:1500,currency:"usd",status:"requires_payment_method",client_secret:"local_fixture",metadata:{orderId:order.id,userId:user.id}};
    mock.create.mockResolvedValue(intent);mock.retrieve.mockResolvedValue(intent);
    const send=()=>POST(new NextRequest("http://localhost/api/stripe/payment-intent",{method:"POST",body:JSON.stringify({orderId:order.id})}));
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    expect(mock.create).toHaveBeenCalledTimes(1);expect(mock.retrieve).toHaveBeenCalledWith("pi_fixture");
    expect(await prisma.consentRecord.count({where:{orderId:order.id}})).toBe(1);
    mock.retrieve.mockResolvedValue({...intent,amount:900});
    expect((await send()).status).toBe(409);
    await prisma.organizationMember.deleteMany({where:{userId:user.id,organizationId:org.id}});
    expect((await send()).status).toBe(404);
  }finally{await prisma.$disconnect()}
});
