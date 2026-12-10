import { prisma } from "@/lib/db";
import { computeAdoption } from "@/lib/adoption";

/** Reads only the columns the aggregation needs (no email, name or save payload). */
export async function loadAdoption() {
  const [users, saves] = await Promise.all([
    prisma.user.findMany({ select: { id: true, createdAt: true } }),
    prisma.saveGame.findMany({ select: { userId: true, floor: true, playtime: true, createdAt: true, updatedAt: true } }),
  ]);
  return computeAdoption(users, saves);
}
