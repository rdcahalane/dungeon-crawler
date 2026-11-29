// Run on the server (see reset-link.sh): prints a one-time password reset link for one account.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { makeResetToken } from "../src/lib/resetToken";

async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!email || !secret) throw new Error("usage: reset-link.ts <email>, with the server's environment loaded");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  const user = await db.user.findUnique({ where: { email } });
  await db.$disconnect();
  if (!user) throw new Error(`no account for ${email}`);
  const site = process.env.AUTH_URL ? new URL(process.env.AUTH_URL).origin : "https://dungeon.civops.io";
  console.log(`${site}/reset#${makeResetToken(user, secret)}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
