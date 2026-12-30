import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentMembership } from "@/lib/org";
import { getPrice } from "@/lib/pricing";
import { computeSlaDueAt, makeDisplayId } from "@/lib/orders";
import { rateLimit } from "@/lib/rate-limit";
import { alertBulkOrders } from "@/lib/notify";
import { BULK_KEY_PATTERN, bulkIdentity } from "@/lib/bulk-order-identity";
import { BULK_MAX_BYTES, BULK_MAX_ROWS, checkBulkRows, tryBulkRow } from "@/lib/bulk-orders";

const fail = (error:string,status:number) => NextResponse.json({error},{status});
const fields = {id:true,displayId:true,address:true,priceUsd:true} as const;
type Receipt = {id:string;displayId:string;address:string;priceUsd:number|null};

async function readBody(req:Request) {
  const reader=req.body?.getReader();
  if(!reader)throw new Error("bad body");
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let body="",length=0;
  while(true) {
    const {done,value}=await reader.read();
    if(done) break;
    length+=value.byteLength;
    if(length>BULK_MAX_BYTES){await reader.cancel();throw new RangeError("too large");}
    body+=decoder.decode(value,{stream:true});
  }
  return JSON.parse(body+decoder.decode());
}

export async function POST(req:Request) {
  const session=await auth();
  if(!session?.user) return fail("Sign in before placing a batch.",401);
  const {id:userId,role}=session.user;
  if(role!=="CUSTOMER") return fail("Use a customer account to place a batch.",403);
  if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json") return fail("Use JSON to submit a batch.",415);

  let body;
  try{body=await readBody(req);}catch(e){return fail(e instanceof RangeError?"Batch is too large.":"Invalid batch.",e instanceof RangeError?413:400);}
  if(!body || body.confirm!==true || typeof body.key!=="string" || !BULK_KEY_PATTERN.test(body.key) ||
    !Array.isArray(body.rows)||body.rows.length<1||body.rows.length>BULK_MAX_ROWS) return fail("Review and confirm 1 to 100 properties.",400);
  const parsed=body.rows.map(tryBulkRow);
  if(parsed.some((r:unknown)=>!r)) return fail("Invalid property details.",400);
  const checked=checkBulkRows(parsed);
  if(!checked.valid) return NextResponse.json({error:"Correct the flagged properties.",errors:checked.errors},{status:400});
  if(body.expectedCents!==checked.cents) return fail("The price changed. Reload and review before placing the batch.",409);

  const membership=await getCurrentMembership(userId);
  const organizationId=membership?.organizationId??null;
  if(body.organizationId!==organizationId) return fail("Your active organization changed. Reload and review this batch.",409);

  const identity=bulkIdentity(userId,organizationId,body.key,checked.rows);
  const visibility={userId,organizationId,id:{startsWith:identity.prefix}};
  const earlier=()=>prisma.order.findMany({where:visibility,select:fields,orderBy:{id:"asc"}});
  const receipt=(list:Receipt[],replayed:boolean)=>{
    if(list.length!==identity.ids.length||list.some((o,i)=>o.id!==identity.ids[i]))
      return fail("This draft was already submitted with different property details. Check Your reports.",409);
    return NextResponse.json({orders:list.map(({id:_,...order})=>order),replayed},{status:replayed?200:201});
  };

  const first=await earlier();
  if(first.length) return receipt(first,true);
  const limit=rateLimit("orders:bulk:"+userId,5,3600000);
  if(!limit.ok) return NextResponse.json({error:"Too many batches. Please wait or contact support."},{status:429,headers:{"Retry-After":String(limit.retryAfterSec)}});
  const now=new Date();
  for(let attempt=0;attempt<3;attempt++){
    try{
      const result=await prisma.$transaction(async (tx)=>{
        // Serialize only this account/organization/draft; different payloads cannot both win.
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${identity.prefix}::text,0))`;
        const previous=await tx.order.findMany({where:visibility,select:fields,orderBy:{id:"asc"}});
        if(previous.length) return {orders:previous,replayed:true};
        if(organizationId && !await tx.organizationMember.findFirst({where:{userId,organizationId},select:{id:true}}))
          return null;
        const fresh=await tx.order.createManyAndReturn({data:checked.rows.map((row,i)=>{
          const reportType=row.format==="pdf"?"residential":"3d-esx";
          return {
            id:identity.ids[i],displayId:makeDisplayId(Math.random,7),userId,organizationId,
            address:[row.address,row.unit?[ "Unit",row.unit ].join(" "):"",row.city,row.state+" "+row.zip].filter(Boolean).join(", "),
            reportType,turnaround:"standard",status:"PENDING" as const,
            notes:[row.format==="pdf"?"":("Requested sketch format: "+row.format.toUpperCase()),row.notes].filter(Boolean).join("\n")||null,
            priceUsd:getPrice(reportType,"standard"),slaDueAt:computeSlaDueAt("standard",now)
          };
        }),select:fields});
        return {orders:fresh,replayed:false};
      },{isolationLevel:"ReadCommitted"});
      if(!result) return fail("Your organization access changed.",403);
      const {orders,replayed}=result;
      orders.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
      if(!replayed) await alertBulkOrders(orders.map(o=>o.displayId),session.user.name??session.user.email??"A customer",session.user.email??null,orders.map(o=>o.id));
      return receipt(orders,replayed);
    }catch(e){
      if((e as {code?:string})?.code!=="P2002") throw e;
      const previous=await earlier();
      if(previous.length) return receipt(previous,true);
    }
  }
  return fail("We couldn't assign order numbers. Retry this same draft.",503);
}
