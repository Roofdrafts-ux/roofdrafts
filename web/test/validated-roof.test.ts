import {it,expect} from "vitest";
import {MODEL_GABLE,MODEL_CROSS_GABLE,computeRoof} from "@/lib/roofcalc";
import {validatedRoof} from "@/lib/validated-roof";
it("derives totals only from geometry",()=>{
  for(const m of [MODEL_GABLE,MODEL_CROSS_GABLE])
    expect(validatedRoof({...m,totalArea:1})?.roof).toEqual(computeRoof(m));
});
it("rejects broken references, repeated edges and nonfinite points",()=>{
  const m=MODEL_GABLE;
  for(const diff of [{v:{}},{v:{...m.v,bad:[1,Infinity,3]}},{edges:[...m.edges,m.edges[0]]},{facets:[]}])
    expect(validatedRoof({...m,...diff})).toBeNull();
});
