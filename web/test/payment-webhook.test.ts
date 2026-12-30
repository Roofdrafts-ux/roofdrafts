import { expect,it,vi } from "vitest";
import Stripe from "stripe";
import {NextRequest} from "next/server";
import {POST} from "@/app/api/stripe/webhook/route";
const {updateMany,findFirst,notify}=vi.hoisted(()=>({updateMany:vi.fn(),findFirst:vi.fn(),notify:vi.fn()}));
vi.mock("@/lib/prisma",()=>({prisma:{order:{updateMany,findFirst}}}));
vi.mock("@/lib/notify",()=>({notifyForOrder:notify}));
async function event(diff={},invalid=false){
  const secret="whsec_local_fixture";
  vi.stubEnv("STRIPE_WEBHOOK_SECRET",secret);
  vi.stubEnv("STRIPE_SECRET_KEY","sk_test_local_fixture");
  const payload=JSON.stringify({type:"payment_intent.succeeded",data:{object:{
    id:"pi_test",metadata:{orderId:"local"},currency:"usd",amount:1500,amount_received:1500,...diff
  }}});
  const signature=Stripe.webhooks.generateTestHeaderString({payload,secret});
  return POST(new NextRequest("http://localhost/api/stripe/webhook",{method:"POST",body:payload,
    headers:{"stripe-signature":invalid?"bad":signature}}));
}
it("requires a signed matching payment and notifies only for the transition",async()=>{
  try {
    expect((await event({},true)).status).toBe(400);
    expect((await event({amount_received:10})).status).toBe(409);
    expect((await event({currency:"eur"})).status).toBe(409);
    expect(updateMany).not.toHaveBeenCalled();
    updateMany.mockResolvedValueOnce({count:1}).mockResolvedValue({count:0});
    findFirst.mockResolvedValueOnce({id:"local"}).mockResolvedValue(null);
    expect((await event()).status).toBe(200);
    expect(updateMany.mock.calls[0][0].where).toMatchObject({id:"local",stripePaymentIntentId:"pi_test",
      priceUsd:1500,paymentStatus:"UNPAID",invoiceId:null,status:{not:"CANCELLED"}});
    expect((await event()).status).toBe(200);
    expect((await event({id:"pi_other"})).status).toBe(409);
    expect(notify).toHaveBeenCalledTimes(1);
  } finally {vi.unstubAllEnvs()}
});
