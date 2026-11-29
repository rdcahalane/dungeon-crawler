import { NextResponse } from "next/server";
import { auth, hasAuthSecret } from "@/auth";
import { prisma } from "@/lib/db";

function classKeyOf(data: unknown): string | undefined {
  const k = (data as { classKey?: unknown } | null)?.classKey;
  return typeof k === "string" ? k : undefined;
}

/** Returns all 5 save slots for the current user (empty slots included as null). */
export async function GET() {
  if (!hasAuthSecret) {
    return NextResponse.json({ saves: Array(5).fill(null), offline: true });
  }

  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ saves: [] }, { status: 401 });
  }

  const rows = await prisma.saveGame.findMany({
    where: { userId: session.user.id },
    select: { slot: true, name: true, level: true, floor: true, updatedAt: true, data: true },
    orderBy: { slot: "asc" },
  });

  // Normalise into a fixed 5-slot array
  const saves: ({ slot: number; name: string; level: number; floor: number; updatedAt: string; classKey?: string } | null)[] =
    Array(5).fill(null);

  for (const row of rows) {
    if (row.slot >= 1 && row.slot <= 5) {
      saves[row.slot - 1] = {
        slot: row.slot,
        name: row.name,
        level: row.level,
        floor: row.floor,
        updatedAt: row.updatedAt.toISOString(),
        // The save list shows each character's class icon; only the key leaves the server, not the whole save.
        classKey: classKeyOf(row.data),
      };
    }
  }

  return NextResponse.json({ saves });
}
