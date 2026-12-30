import {it,expect,vi} from "vitest";
import Stripe from "stripe";
import {NextRequest} from "next/server";
import {POST} from "@/app/api/stripe/webhook/route";
import {prisma} from "@/lib/prisma";
const notify=vi.hoisted(()=>vi.fn());
vi.mock("@/lib/notify",()=>({notifyForOrder:notify}));
const url="postgresql://roofdrafts_fixture@127.0.0.1:55481/roofdrafts_signup_fixture";
it.runIf(!!process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE)("settles only once under concurrent signed retries and preserves refunds",async()=>{
  if([process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE,process.env.DATABASE_URL,process.env.DIRECT_URL].some(x=>x!==url))
    throw Error("Isolated fixture required");
  const secret="whsec_local_fixture";
  vi.stubEnv("STRIPE_WEBHOOK_SECRET",secret);
  vi.stubEnv("STRIPE_SECRET_KEY","sk_test_local_fixture");
  try{
    const user=await prisma.user.create({data:{email:"billing@example.test"}});
    const order=await prisma.order.create({data:{userId:user.id,address:"Local fixture",reportType:"residential",
      turnaround:"standard",stripePaymentIntentId:"pi_test",priceUsd:1500}});
    async function send(amount=1500){
      const payload=JSON.stringify({type:"payment_intent.succeeded",data:{object:{
        id:"pi_test",metadata:{orderId:order.id},amount,amount_received:amount,currency:"usd"
      }}});
      return POST(new NextRequest("http://localhost/api/stripe/webhook",{method:"POST",body:payload,
        headers:{"stripe-signature":Stripe.webhooks.generateTestHeaderString({payload,secret})}}));
    }
    expect((await send(1499)).status).toBe(409);
    expect((await Promise.all([send(),send(),send()])).map(r=>r.status)).toEqual([200,200,200]);
    expect(notify).toHaveBeenCalledTimes(1);
    const where={id:order.id};
    expect((await prisma.order.findUniqueOrThrow({where})).paymentStatus).toBe("PAID");
    await prisma.order.update({where,data:{paymentStatus:"REFUNDED"}});
    expect((await send()).status).toBe(200);
    expect((await prisma.order.findUniqueOrThrow({where})).paymentStatus).toBe("REFUNDED");
    expect(notify).toHaveBeenCalledTimes(1);
  }finally{vi.unstubAllEnvs();await prisma.$disconnect()}
});
