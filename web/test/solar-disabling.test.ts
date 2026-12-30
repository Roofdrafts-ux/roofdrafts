import {afterEach,expect,it,vi} from "vitest";
import {getRoofExtractor} from "@/lib/roof-extraction";
import {GoogleSolarExtractor} from "@/lib/roof-extraction/google-solar";
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()});
it("ignores configured Google Solar credentials and the legacy selector in development",async()=>{
  vi.stubEnv("NODE_ENV","test");vi.stubEnv("ROOF_EXTRACTOR","google-solar");vi.stubEnv("GOOGLE_SOLAR_API_KEY","local-fixture");
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
  const extractor=getRoofExtractor();
  expect(extractor.source).toBe("mock");
  expect((await extractor.extract("Synthetic building")).isMock).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});
it("refuses autonomous extraction in production with legacy settings",()=>{
  vi.stubEnv("NODE_ENV","production");vi.stubEnv("GOOGLE_SOLAR_API_KEY","local-fixture");vi.stubEnv("ROOF_EXTRACTOR","google-solar");
  expect(()=>getRoofExtractor()).toThrow(/manual/i);
});
it("refuses direct calls to the retired Google Solar adapter",async()=>{
  const fetch=vi.fn();vi.stubGlobal("fetch",fetch);
  await expect(new GoogleSolarExtractor("local-fixture").extract("Synthetic building")).rejects.toThrow(/unauthorized|disabled/i);
  expect(fetch).not.toHaveBeenCalled();
});
