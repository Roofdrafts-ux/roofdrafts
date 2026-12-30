export const SINGLE_ORDER_PATH = "/?order=1";
export const SINGLE_ORDER_DRAFT = "roofdrafts.single-order.v1";

/** Only our two fixed ordering destinations can cross the sign-in/sign-up links. */
export function isOrderCallback(value: unknown): value is string {
  return value === SINGLE_ORDER_PATH || value === "/order-multiple";
}

/** Auth server aliases may differ from the browser hostname. Keep navigation local. */
export function sameOriginResume(value: string | null, origin: string): string {
  if (!value) return "/go";
  try {
    const target = new URL(value, origin);
    if (target.origin !== origin || target.username || target.password || !target.pathname.startsWith("/") ||
      target.pathname.startsWith("//")) return "/go";
    return target.pathname + target.search + target.hash;
  } catch {
    return "/go";
  }
}
