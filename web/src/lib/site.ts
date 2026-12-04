// Canonical site config. Production domain is roofdrafts.com; override per-env
// with NEXT_PUBLIC_SITE_URL (e.g. a preview or staging host).

export const SITE = {
  name: "Roofdrafts",
  domain: "roofdrafts.com",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://roofdrafts.com").replace(/\/$/, ""),
  description:
    "Your outsourced roof measurement, drafting and estimation partner. Order a roof measurement report by address: pitch, area, squares and line lengths delivered as a PDF, with a 6–10 hour target turnaround.",
  twitter: "@roofdrafts",
} as const;
