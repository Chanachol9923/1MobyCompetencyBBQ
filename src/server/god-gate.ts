import "server-only";
import { db } from "@/lib/db";
import { LOGIN_DOMAIN } from "@/lib/login-id";
import { hashPassword } from "@/lib/password";

/** What is typed at the login screen, and the account it stands for. */
export const DEV_ID = "dev";
export const DEV_LOGIN = `dev@${LOGIN_DOMAIN}`;

/**
 * Whether god mode may exist here at all: a development server AND a database
 * on this very machine. The password is in a public repository, so both halves
 * matter; do not loosen this.
 */
export function godAllowed(): boolean {
  if (process.env.NODE_ENV !== "development") return false;
  try {
    return ["127.0.0.1", "localhost", "[::1]"].includes(new URL(process.env.DATABASE_URL ?? "").hostname);
  } catch {
    return false;
  }
}

/** Makes the dev account the first time somebody signs in with it. */
export async function ensureDev(): Promise<void> {
  if (!godAllowed()) return;
  const found = await db.user.findUnique({ where: { email: DEV_LOGIN }, select: { id: true } });
  if (found) return;
  const admin = await db.role.findUnique({ where: { key: "admin" }, select: { id: true } });
  await db.user.create({
    data: {
      email: DEV_LOGIN,
      name: "Dev (God mode)",
      status: "ACTIVE",
      roleId: admin?.id,
      passwordHash: await hashPassword(DEV_ID),
    },
  });
}
