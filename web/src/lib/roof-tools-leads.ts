import { z } from "zod";

export const ROOF_TOOL_SLUGS = [
  "esx-xml-viewer",
  "satellite-roof-calculator",
  "roof-supplement-calculator",
  "roof-pitch-waste-calculator",
  "rcv-acv-depreciation-calculator",
] as const;
export const ROOF_REPORT_TYPES = ["residential_pdf", "pdf_plus_sketch", "commercial", "volume"] as const;
export const ROOF_LEAD_URGENCIES = ["rush", "standard", "research"] as const;

export type RoofToolSlug = typeof ROOF_TOOL_SLUGS[number];
export type RoofReportType = typeof ROOF_REPORT_TYPES[number];
export type RoofLeadUrgency = typeof ROOF_LEAD_URGENCIES[number];

const plainLine = (min: number, max: number) =>
  z.string().trim().min(min).max(max).refine((value) => !/[\u0000-\u001f\u007f]/.test(value));

export const roofLeadSchema = z.object({
  sourceTool: z.enum(ROOF_TOOL_SLUGS),
  propertyAddress: plainLine(5, 240),
  fullName: plainLine(2, 100),
  email: z.string().trim().max(254).email(),
  phone: z.string().trim().max(30).regex(/^[+\d\s().-]*$/)
    .refine((value) => value === "" || /^[+\d ().-]+$/.test(value) && value.replace(/\D/g, "").length >= 7)
    .optional(),
  reportType: z.enum(ROOF_REPORT_TYPES),
  urgency: z.enum(ROOF_LEAD_URGENCIES),
  diagnosticSummary: z.string().trim().max(500)
    .refine((value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value))
    .optional(),
  timestamp: z.string().max(35).datetime({ offset: true }).optional(),
  consent: z.literal(true),
}).strict();

export type RoofLeadInput = z.input<typeof roofLeadSchema>;
export type RoofLeadResponse =
  | { success: true; leadId: string }
  | { success: false; error: string };
