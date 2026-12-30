import { expect, it } from "vitest";
import { billingMonthAt, billingPeriod, defaultClosedMonth, deliveredForBilling, invoiceBillingMonth, billingMonthNote } from "@/lib/monthly-billing-policy";

it("uses half-open Central calendar months, including DST and year rollover",()=>{
  const march=billingPeriod("2026-03")!;
  expect([march.start.toISOString(),march.end.toISOString()]).toEqual(["2026-03-01T06:00:00.000Z","2026-04-01T05:00:00.000Z"]);
  expect(billingMonthAt(new Date(+march.end-1))).toBe("2026-03");
  expect(billingMonthAt(march.end)).toBe("2026-04");
  expect(defaultClosedMonth(new Date("2027-01-15"))).toBe("2026-12");
  expect(billingPeriod("2026-13")).toBeNull();
  expect(invoiceBillingMonth(billingMonthNote("2026-03"))).toBe("2026-03");
  expect(invoiceBillingMonth("arbitrary memo")).toBeNull();
});

it("requires the delivered PDF, exact unpaid price and optional latest verified native handoff",()=>{
  const pdfAt=new Date("2026-12-31T20:00:00Z"), sketchAt=new Date("2027-01-01T16:00:00Z");
  const o={status:"DELIVERED",paymentStatus:"UNPAID",priceUsd:1700,invoiceId:null,stripePaymentIntentId:null,
    deliveredAt:pdfAt,reportType:"residential",deliverables:[{url:"https://fixtures.example.test/report.pdf"}]};
  expect(deliveredForBilling(o)).toEqual(pdfAt);
  for(const diff of [{status:"QA_REVIEW"},{status:"CANCELLED"},{status:"REVISION_REQUESTED"},{paymentStatus:"PAID"},
    {paymentStatus:"REFUNDED"},{priceUsd:null},{priceUsd:0},{invoiceId:"already-drafted"},{stripePaymentIntentId:"pi_existing"},
    {deliveredAt:null},{deliverables:[{url:" "}]}])expect(deliveredForBilling({...o,...diff})).toBeNull();
  const sketch={...o,reportType:"3d-esx"};
  expect(deliveredForBilling(sketch)).toBeNull();
  expect(deliveredForBilling(sketch,{meta:{state:"waiting"},createdAt:sketchAt})).toBeNull();
  expect(deliveredForBilling(sketch,{meta:{state:"handed_off"},createdAt:sketchAt})).toEqual(sketchAt);
});
