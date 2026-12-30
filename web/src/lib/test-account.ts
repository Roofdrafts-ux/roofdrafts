/** RFC-reserved or conventional loopback addresses used for internal testing. */
export function isReservedTestEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@").at(-1) ?? "";
  return /\.(example|invalid|test|localhost)$/.test(domain) ||
    ["example.com", "example.net", "example.org", "localhost"].includes(domain);
}
