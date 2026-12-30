import type { SendResult } from "./email/types";

export const ORDER_STAFF_ALERT = "order.staff_alert";
export const ALERT_LABELS = {
  accepted: "Accepted by mail provider",
  partial: "Some alerts failed",
  not_confirmed: "Alert not confirmed",
  dry_run: "Dry run only",
  no_recipient: "No recipient configured",
  throttled: "Alert rate limited",
} as const;
export type StaffAlertStatus = keyof typeof ALERT_LABELS;

export function staffAlertOutcome(results: PromiseSettledResult<SendResult>[]): StaffAlertStatus {
  if (!results.length) return "no_recipient";
  let accepted = 0, dry = 0;
  for (const result of results) {
    if (result.status !== "fulfilled" || !result.value.ok) continue;
    if (result.value.dryRun) dry++;
    else if (result.value.id?.trim()) accepted++;
  }
  if (accepted === results.length) return "accepted";
  if (dry === results.length) return "dry_run";
  return accepted ? "partial" : "not_confirmed";
}

export function staffAlertLabel(meta: unknown): string {
  const status = meta && typeof meta === "object" && "status" in meta ? meta.status : undefined;
  return typeof status === "string" && Object.hasOwn(ALERT_LABELS, status)
    ? ALERT_LABELS[status as StaffAlertStatus] : "Not recorded";
}
