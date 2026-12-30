import {z} from "zod";
import {computeRoof} from "./roofcalc";

const id = z.string().regex(/^[\w.-]{1,100}$/);
const coordinate = z.number().min(-1e6).max(1e6);
const schema = z.object({
  name:z.string().max(512),
  v:z.record(id,z.tuple([coordinate,coordinate,coordinate])),
  facets:z.array(z.object({id,verts:z.array(id).min(3).max(1024)})).min(1).max(2048),
  edges:z.array(z.object({a:id,b:id,type:z.enum(["hip","valley","ridge","eave","rake"])})).max(8192)
});

export function validatedRoof(input:unknown){
  const result=schema.safeParse(input);
  if(!result.success)return null;
  const model=result.data;
  const exists=(key:string)=>Object.hasOwn(model.v,key);
  const seen=new Set<string>();
  for(const {a,b} of model.edges){
    const key=[a,b].sort().join("/");
    if(!exists(a)||!exists(b)||a===b||seen.has(key))return null;
    seen.add(key);
  }
  const names=new Set<string>();
  for(const {id,verts} of model.facets){
    if(names.has(id)||!verts.every(exists)||new Set(verts).size!==verts.length)return null;
    names.add(id);
  }
  const roof=computeRoof(model);
  if(roof.facets.some(f=>f.planArea<=0||!Number.isFinite(f.pitch)))return null;
  return {model,roof};
}
