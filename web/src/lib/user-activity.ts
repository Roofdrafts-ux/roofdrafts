import "server-only";
import { prisma } from "./prisma";

/** Auth.js emits signIn only after a successful authentication. Session reads are excluded. */
export async function recordSuccessfulLogin(userId: string, at = new Date()): Promise<void> {
  try {
    await prisma.$executeRaw`
      UPDATE "users"
      SET "lastLoginAt" = GREATEST("lastLoginAt", ${at}),
          "loginCount" = "loginCount" + 1
      WHERE "id" = ${userId}
    `;
  } catch {
    // Telemetry availability must not prevent a legitimate sign-in.
    console.warn("[auth] successful login activity could not be recorded");
  }
}
