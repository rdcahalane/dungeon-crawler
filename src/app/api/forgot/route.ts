import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { makeResetToken } from "@/lib/resetToken";
import { mailConfigured, sendResetEmail } from "@/lib/mail";
import { createSendLimit } from "@/lib/sendLimit";

const limit = createSendLimit();

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email.includes("@")) return NextResponse.json({ error: "Type your email address first." }, { status: 400 });
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret || !mailConfigured()) {
    return NextResponse.json({ error: "The game cannot send email here. Ask the person who runs it for a reset link." }, { status: 503 });
  }

  // The same answer whether or not the account exists.
  const done = NextResponse.json({ ok: true });
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return done;

  const verdict = limit.take(email);
  if (verdict === "just-sent") return done;
  if (verdict === "busy") {
    return NextResponse.json({ error: "Too many reset emails just now. Try again in an hour." }, { status: 429 });
  }
  // The address of the game comes from the server's settings, never from the request, so a link cannot be redirected.
  const site = (process.env.AUTH_URL || "https://dungeon.civops.io").replace(/\/(api\/auth)?\/?$/, "");
  try {
    await sendResetEmail(user.email, `${site}/reset#${makeResetToken(user, secret)}`);
  } catch (err) {
    limit.undo(email);
    console.error("[forgot] email failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "The email did not send. Try again in a few minutes." }, { status: 502 });
  }
  return done;
}
