import { describe, it, expect } from "vitest";
import { customerOwnsOrder } from "@/lib/order-access";

describe("organization order access",()=>{
  it("revokes the original creator when their organization membership is removed",()=>{
    const order={userId:"creator",organizationId:"company"};
    expect(customerOwnsOrder(order,"creator",false)).toBe(false);
    expect(customerOwnsOrder(order,"peer",true)).toBe(true);
    expect(customerOwnsOrder(order,"outsider",false)).toBe(false);
  });
  it("preserves access to a personal legacy order",()=>{
    const order={userId:"creator",organizationId:null};
    expect(customerOwnsOrder(order,"creator",false)).toBe(true);
    expect(customerOwnsOrder(order,"peer",true)).toBe(false);
  });
});
