import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Clears every sign-in cookie variant this site has ever set, then sends the player to the login page.
 *
 * Why (2026-12-10): signing in "didn't take" for Ryan, and the server logged "no matching decryption secret" on every
 * session read since 2026-11-16. The server decrypts its own fresh cookies fine; the browser was also sending an older
 * session cookie (from before the move to Canoe) that a new sign-in does not replace, so every read failed and the
 * player looked signed out. The login page links here after a failed attempt.
 *
 * Only cookie NAMES are read; nothing is logged or returned except which names were cleared.
 */
const BASES = ["authjs.session-token", "__Secure-authjs.session-token", "next-auth.session-token", "__Secure-next-auth.session-token"];

export async function GET(req: Request) {
  const jar = await cookies();
  const names = new Set<string>();
  for (const c of jar.getAll()) {
    if (BASES.some((b) => c.name === b || c.name.startsWith(`${b}.`))) names.add(c.name);
  }
  for (const b of BASES) for (const suffix of ["", ".0", ".1", ".2", ".3"]) names.add(`${b}${suffix}`);
  const url = new URL(req.url);
  // ?check=1 only lists the sign-in cookie names the browser sent, and clears nothing.
  if (url.searchParams.get("check") === "1") {
    return NextResponse.json({ sent: jar.getAll().map((c) => c.name).filter((n) => /auth/i.test(n)) });
  }
  const res = NextResponse.redirect(new URL("/login", process.env.AUTH_URL || url.origin));
  for (const name of names) {
    for (const path of ["/", "/api/auth", "/api"]) {
      res.headers.append("set-cookie", `${name}=; Path=${path}; Max-Age=0; Secure; HttpOnly; SameSite=Lax`);
      res.headers.append("set-cookie", `${name}=; Path=${path}; Domain=dungeon.civops.io; Max-Age=0; Secure; HttpOnly; SameSite=Lax`);
      res.headers.append("set-cookie", `${name}=; Path=${path}; Domain=.civops.io; Max-Age=0; Secure; HttpOnly; SameSite=Lax`);
    }
  }
  return res;
}
