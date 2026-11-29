/**
 * One-time password reset tokens, with nothing to store: the signature covers the current password hash, so a token
 * stops working the moment the password changes, and after it expires.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const RESET_TTL_MS = 24 * 60 * 60 * 1000;

interface ResetUser { id: string; passwordHash: string }

function sign(user: ResetUser, expiresAt: number, secret: string): string {
  return createHmac("sha256", secret).update(`reset|${user.id}|${expiresAt}|${user.passwordHash}`).digest("base64url");
}

export function makeResetToken(user: ResetUser, secret: string, now = Date.now()): string {
  const expiresAt = now + RESET_TTL_MS;
  return `${user.id}.${expiresAt}.${sign(user, expiresAt, secret)}`;
}

/** Which account a token claims to be for. Says nothing about whether it is genuine. */
export function resetTokenUserId(token: string): string | null {
  const parts = token.split(".");
  return parts.length === 3 && parts[0] ? parts[0] : null;
}

export function checkResetToken(token: string, user: ResetUser, secret: string, now = Date.now()): boolean {
  const [id, exp, sig] = token.split(".");
  const expiresAt = Number(exp);
  if (id !== user.id || !sig || !Number.isInteger(expiresAt) || expiresAt < now) return false;
  const want = Buffer.from(sign(user, expiresAt, secret));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}
