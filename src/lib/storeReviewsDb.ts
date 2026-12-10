/** Keeping Google Play reviews in Postgres, and the poll that fills them (see src/lib/storeReviews.ts). */
import { prisma } from "@/lib/db";
import { adminEmails } from "@/lib/adminGate";
import { mailConfigured, sendAdminEmail } from "@/lib/mail";
import { fetchPlay, newOnes, newReviewEmail, type Review } from "@/lib/storeReviews";

export type PollStatus = { checkedAt: string; connected: boolean; errors: string[] };
export type ReviewsView = { connected: boolean; checkedAt: string | null; errors: string[]; reviews: (Review & { firstSeen: string })[] };

const STATUS_ID = "__status";
let tableReady = false;

/** The table is in prisma/schema.prisma; this creates it on a host where no `prisma db push` has run since. */
async function ensureTable() {
  if (tableReady) return;
  await prisma.$executeRawUnsafe(`create table if not exists store_review (
    id text primary key, platform text not null, data jsonb not null,
    first_seen timestamp(3) not null default current_timestamp, updated_at timestamp(3) not null default current_timestamp)`);
  tableReady = true;
}

export async function pollPlayReviews(): Promise<PollStatus> {
  const status: PollStatus = { checkedAt: new Date().toISOString(), connected: Boolean(process.env.GOOGLE_PLAY_SA_FILE), errors: [] };
  let fetched: Review[] = [];
  try { const g = await fetchPlay(); fetched = g.reviews; status.connected = g.connected; }
  catch (e) { status.errors.push(`Google Play: ${(e as Error).message}`); }
  try {
    await ensureTable();
    const kept = await prisma.storeReview.findMany({ select: { id: true } });
    const first = !kept.some((k) => k.id === STATUS_ID);
    const fresh = newOnes(new Set(kept.map((k) => k.id.replace(/^android:/, ""))), fetched);
    for (const r of fetched) {
      const id = `android:${r.id}`;
      await prisma.storeReview.upsert({ where: { id }, create: { id, platform: "android", data: r }, update: { data: r } });
    }
    await prisma.storeReview.upsert({ where: { id: STATUS_ID }, create: { id: STATUS_ID, platform: "status", data: status },
      update: { data: status } });
    if (!first && mailConfigured()) {
      for (const r of fresh) {
        const m = newReviewEmail(r);
        for (const to of adminEmails()) {
          try { await sendAdminEmail(to, m.subject, m.text); } catch (e) { console.error("[store-reviews] alert not sent:", (e as Error).message); }
        }
      }
    }
    if (fresh.length) console.log(`[store-reviews] ${fresh.length} new review(s)${first ? " (first poll, no alert)" : ""}`);
  } catch (e) { status.errors.push(`store: ${(e as Error).message}`); }
  return status;
}

export async function loadReviews(): Promise<ReviewsView> {
  try {
    await ensureTable();
    const rows = await prisma.storeReview.findMany();
    const st = rows.find((r) => r.id === STATUS_ID)?.data as PollStatus | undefined;
    const reviews = rows.filter((r) => r.platform === "android")
      .map((r) => ({ ...(r.data as Review), firstSeen: r.firstSeen.toISOString() }))
      .sort((a, b) => String(b.at ?? b.firstSeen).localeCompare(String(a.at ?? a.firstSeen)));
    return { connected: st?.connected ?? Boolean(process.env.GOOGLE_PLAY_SA_FILE), checkedAt: st?.checkedAt ?? null, errors: st?.errors ?? [], reviews };
  } catch (e) {
    return { connected: false, checkedAt: null, errors: [`store: ${(e as Error).message}`], reviews: [] };
  }
}
