import {it,expect,vi} from "vitest";
import {NextRequest} from "next/server";
import {prisma} from "@/lib/prisma";
import {MODEL_GABLE,computeRoof} from "@/lib/roofcalc";
import {POST} from "@/app/api/orders/[orderId]/revision/route";

const mock=vi.hoisted(()=>({userId:"",audit:vi.fn()}));
vi.mock("@/lib/auth",()=>({auth:async()=>({user:{id:mock.userId,email:"fixture@example.test"}})}));
vi.mock("@/lib/settings",()=>({getEmails:async()=>[]}));
vi.mock("@/lib/audit",()=>({writeAudit:mock.audit,ipFromHeaders:()=>"127.0.0.1"}));
const url="postgresql://roofdrafts_fixture@127.0.0.1:55481/roofdrafts_signup_fixture";

it.runIf(!!process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE)("revokes creator access and allows precisely one concurrent revision request",async()=>{
  if([process.env.ROOFDRAFTS_SIGNUP_FIXTURE_DATABASE,process.env.DATABASE_URL,process.env.DIRECT_URL].some(x=>x!==url))throw Error("Isolated fixture required");
  try{
    const creator=await prisma.user.create({data:{email:"creator@example.test"}});
    const peer=await prisma.user.create({data:{email:"peer@example.test"}});
    const company=await prisma.organization.create({data:{name:"Fixture",type:"COMPANY",members:{create:{userId:peer.id,role:"OWNER"}}}});
    const order=await prisma.order.create({data:{userId:creator.id,organizationId:company.id,address:"Synthetic address",reportType:"residential",turnaround:"standard",status:"DELIVERED"}});
    const model=computeRoof(MODEL_GABLE);
    await prisma.roofModel.create({data:{orderId:order.id,totalSqFt:model.totalArea,squares:model.squares,predominantPitch:model.predominantPitch,
      pitchData:model.facets.map(f=>({id:f.id,pitch:f.pitch,planArea:f.planArea,area:f.area})),ridgeFt:model.byType.ridge,hipFt:model.byType.hip,valleyFt:model.byType.valley,
      rakeFt:model.byType.rake,eaveFt:model.byType.eave,modelData:MODEL_GABLE as unknown as object,isMock:false}});
    const request=()=>POST(new NextRequest("http://localhost/api/revision",{method:"POST",body:JSON.stringify({reason:"Check facet"})}),{params:Promise.resolve({orderId:order.id})});
    mock.userId=creator.id;
    expect((await request()).status).toBe(403);
    mock.userId=peer.id;
    const responses=await Promise.all([request(),request()]);
    expect(responses.filter(r=>r.status===200)).toHaveLength(1);
    expect(responses.some(r=>r.status===409||r.status===422)).toBe(true);
    expect(mock.audit).toHaveBeenCalledTimes(1);
    expect((await prisma.order.findUniqueOrThrow({where:{id:order.id}})).status).toBe("REVISION_REQUESTED");
    const revisions=await prisma.reportRevision.findMany({where:{orderId:order.id}});
    expect(revisions).toHaveLength(1);expect(revisions[0].origin).toBe("RETROSPECTIVE");
  }finally{await prisma.$disconnect()}
});
