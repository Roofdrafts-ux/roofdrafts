// Pure pricing config — no server-only imports, safe in client, server, and tests.

/**
 * Per-report price table, in US cents. Matches the published price list
 * (final pitch deck, Dec 2026): residential PDF $15, PDF + one ESX or XML
 * sketch $17, commercial from $25 (larger roofs are re-quoted before work
 * starts). Volume tiers ($14 / $13) are agreed per customer, not automatic.
 * Rush and bulk are no longer offered in the order form; the keys remain so
 * existing orders and older clients still resolve, at the standard price.
 */
export const REPORT_PRICES = {
  residential_standard: 1500,
  residential_rush: 1500,
  commercial_standard: 2500,
  commercial_rush: 2500,
  "3d-esx_standard": 1700,
  "3d-esx_rush": 1700,
  residential_bulk: 1500,
  commercial_bulk: 2500,
  "3d-esx_bulk": 1700,
} as const;

export type PriceKey = keyof typeof REPORT_PRICES;

/** Resolve the price for a (reportType, turnaround) pair; falls back to residential/standard. */
export function getPrice(reportType: string, turnaround: string): number {
  const key = `${reportType}_${turnaround}` as PriceKey;
  return REPORT_PRICES[key] ?? REPORT_PRICES.residential_standard;
}

/** Display helper: cents → "$15.00". */
export function formatUsd(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const REPORT_TYPE_LABEL: Record<string, string> = {
  residential: "Residential",
  commercial: "Commercial",
  "3d-esx": "PDF + ESX or XML",
};
export const TURNAROUND_LABEL: Record<string, string> = {
  standard: "Standard · 6–10 hr",
  rush: "Rush · 3 hr",
  bulk: "Bulk · overnight",
};
