/** Runs once when the Next.js server starts. Polls Google Play reviews a minute after start, then every 6 hours. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const { pollPlayReviews } = await import("@/lib/storeReviewsDb");
  const run = () => pollPlayReviews().catch((e) => console.error("[store-reviews] poll failed:", e));
  setTimeout(run, 60_000).unref();
  setInterval(run, 6 * 60 * 60 * 1000).unref();
}
