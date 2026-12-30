import { createHash } from "node:crypto";
import type { BulkRow } from "./bulk-orders";

function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export const BULK_KEY_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
export function bulkIdentity(userId:string, organizationId:string|null, key:string, rows:BulkRow[]) {
  const prefix = "batch_" + digest([userId,organizationId,key.toLowerCase()]) + "_";
  const payload = digest(rows);
  return {prefix, ids:rows.map((_,i)=>prefix+payload+"_"+String(i).padStart(3,"0"))};
}
