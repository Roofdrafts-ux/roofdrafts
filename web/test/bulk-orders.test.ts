import { describe,it,expect } from "vitest";
import { EMPTY_BULK_ROW, checkBulkRows, parseBulkCsv, tryBulkRow, BULK_MAX_BYTES, bulkAuthLink } from "@/lib/bulk-orders";
import { bulkIdentity, BULK_KEY_PATTERN } from "@/lib/bulk-order-identity";
import { isOrderCallback } from "@/lib/order-resume";

const header="address,city,state,zip,unit,format,notes\r\n";
const row={...EMPTY_BULK_ROW,address:"100 Test Ave",city:"Denver",state:"CO",zip:"80211"};
describe("bulk intake",()=>{
  it("imports spreadsheet CSV without dropping quoted units, newlines or leading zeros",()=>{
    expect(parseBulkCsv("\uFEFF"+header+'"44 Test Rd, Rear","Boston",ma,02108,,esx,"Check ""west"" side\r\nonly"\r\n')).toEqual([
      {address:"44 Test Rd, Rear",city:"Boston",state:"ma",zip:"02108",unit:"",format:"esx",notes:'Check "west" side\r\nonly'}
    ]);
  });
  it("requires unique known headers and rejects malformed quotes and missing cells",()=>{
    for (const csv of ["address,city,state,zip,zip\n1 A,X,CO,80211,80211",header+'"bad field',header+"a,b",header+'a"b,c,co,12345,,,', "address,city,state\nA,B,C",header+"a,b,c,d,e,f,g,h"])
      expect(()=>parseBulkCsv(csv)).toThrow();
  });
  it("accepts exactly 100 and rejects 101 or bulky files",()=>{
    const data=(n:number)=>Array.from({length:n},(_,i)=>[i+" Test Ave","Denver","CO","80211"].join(",")).join("\n");
    expect(parseBulkCsv("address,city,state,zip\n"+data(100))).toHaveLength(100);
    expect(()=>parseBulkCsv("address,city,state,zip\n"+data(101))).toThrow("100");
    expect(()=>parseBulkCsv("é".repeat(BULK_MAX_BYTES))).toThrow("256 KB");
  });
  it("flags each duplicate row, but allows distinct units",()=>{
    const duplicate=checkBulkRows([row,{...row,address:"100  TEST AVE.",zip:"80211-1234"},{...row,unit:"2"}]);
    expect(duplicate.valid).toBe(false);
    expect(duplicate.errors).toEqual([["Duplicate of property 2."],["Duplicate of property 1."],[]]);
  });
  it("uses prices on server, makes unsupported commercial format explicit, and checks bounds",()=>{
    const out=checkBulkRows([row,{...row,address:"101 Test Ave",format:" ESX "},{...row,address:"102 Test Ave",format:"xml"}]);
    expect(out.valid).toBe(true);
    expect(out.cents).toBe(4900);
    expect(out.rows[1].format).toBe("esx");
    expect(checkBulkRows([{...row,format:"commercial"}]).valid).toBe(false);
    expect(checkBulkRows([{...row,zip:"NaN"}]).valid).toBe(false);
    expect(tryBulkRow({...row,notes:42})).toBeNull();
  });
});
describe("scope and draft recovery",()=>{
  it("uses different payloads, order IDs, draft keys, users and organizations correctly",()=>{
    const key="f9cc27fe-9318-4cab-bfda-1c99df5cd20e";
    expect(BULK_KEY_PATTERN.test(key)).toBe(true);
    const a=bulkIdentity("u","o",key,[row,{...row,format:"esx"}]);
    expect(new Set(a.ids).size).toBe(2);
    expect(bulkIdentity("u","o",key,[row,{...row,format:"esx"}])).toEqual(a);
    const edit=bulkIdentity("u","o",key,[row,{...row,format:"xml"}]);
    expect(edit.prefix).toBe(a.prefix);
    expect(edit.ids).not.toEqual(a.ids);
    expect(bulkIdentity("u","other",key,[row]).prefix).not.toBe(a.prefix);
    expect(bulkIdentity("other","o",key,[row]).prefix).not.toBe(a.prefix);
  });
  it("only preserves allowlisted order callback links",()=>{
    expect(isOrderCallback("/?order=1")).toBe(true);
    expect(isOrderCallback("/order-multiple")).toBe(true);
    expect(isOrderCallback("//external.test/order-multiple")).toBe(false);
    expect(isOrderCallback("/order-multiple?next=//external.test")).toBe(false);
    expect(bulkAuthLink("signup")).toBe("/auth/signup?callbackUrl=%2Forder-multiple");
  });
});
