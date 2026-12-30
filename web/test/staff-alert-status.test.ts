import {expect,it} from "vitest";
import {staffAlertLabel,staffAlertOutcome} from "@/lib/staff-alert-status";
import type {SendResult} from "@/lib/email/types";
const ok = (value:SendResult): PromiseFulfilledResult<SendResult>=>({status:"fulfilled",value});
it("does not confuse a dry run or a missing provider ID with provider acceptance",()=>{
 expect(staffAlertOutcome([ok({ok:true,dryRun:true})])).toBe("dry_run");
 expect(staffAlertOutcome([ok({ok:true})])).toBe("not_confirmed");
 expect(staffAlertOutcome([ok({ok:true,id:"fixture"}),ok({ok:false})])).toBe("partial");
 expect(staffAlertOutcome([ok({ok:true,id:"fixture"})])).toBe("accepted");
 expect(staffAlertOutcome([{status:"rejected",reason:Error("transient fixture failure")}])).toBe("not_confirmed");
 expect(staffAlertOutcome([])).toBe("no_recipient");
 expect(staffAlertLabel(null)).toBe("Not recorded");
 expect(staffAlertLabel({status:"dry_run"})).toBe("Dry run only");
});
