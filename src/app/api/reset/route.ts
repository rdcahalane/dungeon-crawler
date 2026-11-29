import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { checkResetToken, resetTokenUserId } from "@/lib/resetToken";

const DEAD_LINK = "That reset link has expired or was already used. Ask for a new one.";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!secret) return NextResponse.json({ error: "Password reset is not set up." }, { status: 503 });
  if (password.length < 6) {
    return NextResponse.json({ error: "Password needs at least 6 characters." }, { status: 400 });
  }

  const id = resetTokenUserId(token);
  const user = id ? await prisma.user.findUnique({ where: { id } }) : null;
  if (!user || !checkResetToken(token, user, secret)) {
    return NextResponse.json({ error: DEAD_LINK }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  // Matching on the old hash too means a link used twice at once still only works once.
  const { count } = await prisma.user.updateMany({
    where: { id: user.id, passwordHash: user.passwordHash },
    data: { passwordHash },
  });
  if (count !== 1) return NextResponse.json({ error: DEAD_LINK }, { status: 400 });

  return NextResponse.json({ ok: true, email: user.email });
}
