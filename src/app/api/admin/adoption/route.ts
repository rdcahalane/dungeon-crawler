import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminGate";
import { loadAdoption } from "@/lib/adoptionData";

export const dynamic = "force-dynamic";

const notFound = () => new NextResponse("Not Found", { status: 404 });

export async function GET() {
  if (!(await requireAdmin())) return notFound();
  return NextResponse.json(await loadAdoption(), { headers: { "Cache-Control": "no-store" } });
}
