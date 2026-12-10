/**
 * Google Play reviews for the founders-only Adoption page (Ryan, 2026-12-10).
 *
 * The Play Developer API returns only reviews written or edited in the last 7 days, so a page that read them live
 * would lose older ones. A poll (src/instrumentation.ts, every 6 hours) merges every review it sees into the
 * "StoreReview" table, and the page reads the table. A review seen for the first time emails the admins, except on
 * the very first poll, which only fills the table.
 *
 * Credentials: a Google Cloud service account invited to Play Console with "View app information" and "Reply to
 * reviews" on this app. Its JSON key path is GOOGLE_PLAY_SA_FILE. Unset, the page says "not connected".
 */
import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";

export const PLAY_PACKAGE = "io.civops.dungeoncrawler";

export type Review = {
  id: string;
  rating: number;
  body: string;
  author: string;
  version: string;
  at: string | null;
  language: string;
  reply: { body: string; at: string | null } | null;
};

const cap = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const secsToIso = (s: unknown) => (Number.isFinite(Number(s)) && s != null ? new Date(Number(s) * 1000).toISOString() : null);

type PlayComment = {
  userComment?: { text?: string; starRating?: number; appVersionName?: string; reviewerLanguage?: string; lastModified?: { seconds?: string } };
  developerComment?: { text?: string; lastModified?: { seconds?: string } };
};
type PlayJson = { reviews?: { reviewId?: string; authorName?: string; comments?: PlayComment[] }[]; tokenPagination?: { nextPageToken?: string } };

/** reviews.list JSON to reviews. The user's comment carries the rating; a developerComment is our reply. */
export function parsePlayReviews(json: PlayJson): Review[] {
  return (json?.reviews ?? []).map((r) => {
    const u = r.comments?.find((c) => c.userComment)?.userComment ?? {};
    const d = r.comments?.find((c) => c.developerComment)?.developerComment;
    return {
      id: String(r.reviewId ?? ""),
      rating: Math.max(0, Math.min(5, Number(u.starRating) || 0)),
      body: cap(u.text, 4000),
      author: cap(r.authorName, 80),
      version: cap(u.appVersionName, 30),
      at: secsToIso(u.lastModified?.seconds),
      language: cap(u.reviewerLanguage, 10),
      reply: d ? { body: cap(d.text, 4000), at: secsToIso(d.lastModified?.seconds) } : null,
    };
  }).filter((r) => r.id);
}

/** Splits fetched reviews into ones never seen before and ones already kept (which are updated in place). */
export function newOnes(knownIds: Set<string>, fetched: Review[]): Review[] {
  return fetched.filter((r) => !knownIds.has(r.id));
}

export function newReviewEmail(r: Review): { subject: string; text: string } {
  const stars = "★".repeat(r.rating) + "☆".repeat(5 - r.rating);
  return {
    subject: `New Dungeon Crawler Google Play review (${r.rating}/5)`,
    text: [
      `${stars} from ${r.author || "a reviewer"}${r.version ? `, version ${r.version}` : ""}`,
      "",
      r.body || "(rating only, no text)",
      "",
      "All reviews: https://dungeon.civops.io/admin/adoption",
    ].join("\n"),
  };
}

type Fetch = typeof fetch;
async function getJson<T>(fetchFn: Fetch, url: string, init?: RequestInit): Promise<T> {
  const r = await fetchFn(url, { ...init, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return (await r.json()) as T;
}

const b64u = (s: string) => Buffer.from(s).toString("base64url");
async function playToken(fetchFn: Fetch, sa: { client_email: string; private_key: string }): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64u(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/androidpublisher",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const sig = createSign("RSA-SHA256").update(`${head}.${claim}`).sign(sa.private_key, "base64url");
  const tok = await getJson<{ access_token: string }>(fetchFn, "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }),
  });
  return tok.access_token;
}

export async function fetchPlay({ fetchFn = fetch, saFile = process.env.GOOGLE_PLAY_SA_FILE, pkg = PLAY_PACKAGE } = {}):
  Promise<{ connected: boolean; reviews: Review[] }> {
  if (!saFile) return { connected: false, reviews: [] };
  const sa = JSON.parse(await readFile(saFile, "utf8"));
  const token = await playToken(fetchFn, sa);
  const out: Review[] = [];
  let next = "";
  for (let i = 0; i < 10; i++) {
    const json = await getJson<PlayJson>(fetchFn,
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/reviews?maxResults=100${next ? `&token=${encodeURIComponent(next)}` : ""}`,
      { headers: { authorization: `Bearer ${token}` } });
    out.push(...parsePlayReviews(json));
    next = json?.tokenPagination?.nextPageToken ?? "";
    if (!next) break;
  }
  return { connected: true, reviews: out };
}
