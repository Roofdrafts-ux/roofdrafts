export const LEAD_STAGES = ["NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"] as const;
export type LeadStage = typeof LEAD_STAGES[number];
export type LeadDetails = { notes: string; followUp: string; resolution: string };
const PREFIX = "RD_LEAD_V1:";
export function parseLeadDetails(value: string | null): LeadDetails {
  if (value?.startsWith(PREFIX)) {
    try {
      const obj = JSON.parse(value.slice(PREFIX.length));
      if (obj && ["notes", "followUp", "resolution"].every(key => typeof obj[key] === "string")) {
        return { notes: obj.notes, followUp: obj.followUp, resolution: obj.resolution };
      }
    } catch { /* preserve malformed legacy notes as text */ }
  }
  return { notes: value ?? "", followUp: "", resolution: "" };
}
export function encodeLeadDetails(details: LeadDetails) {
  return PREFIX + JSON.stringify(details);
}
export function validFollowUp(date: string) {
  if (!date) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + "T00:00:00Z");
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date;
}
