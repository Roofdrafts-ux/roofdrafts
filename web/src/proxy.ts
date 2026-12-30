/**
 * Proxy (Next.js 16 — renamed from "middleware"). Edge-safe: uses auth.config.ts
 * which has NO Node.js built-ins. The full auth.ts (PrismaAdapter) is only used
 * in API routes. Role-based route protection lives in authConfig.authorized().
 */
import NextAuth from "next-auth";
import type { NextFetchEvent, NextRequest } from "next/server";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

// The route handler owns the session cookie. Edge auth validates it and applies
// the existing route policy, but must not re-issue or clear the Node session.
// Netlify was rotating a valid vendor JWT on /go, then clearing it on /estimator.
const authorizeRequest = auth as unknown as (request: NextRequest, event: NextFetchEvent) => Promise<Response>;

export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  const response = await authorizeRequest(request, event);
  response.headers.delete("set-cookie");
  return response;
}

export const config = {
  // /api is excluded at the matcher level: handlers enforce their own auth
  // (authorized() already returned true for /api), and letting the Auth.js
  // middleware wrap /api/auth/* makes it set a SECOND csrf cookie that
  // clobbers the route handler's — every credentials login then fails with
  // MissingCSRF in production.
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico).*)"],
};
