import { describe, expect, it } from "vitest";
import { newOnes, newReviewEmail, parsePlayReviews } from "./storeReviews";

const JSON1 = { reviews: [{ reviewId: "gp:1", authorName: "Sam", comments: [
  { userComment: { text: "Floor 3 boss is brutal", starRating: 4, appVersionName: "1.4", reviewerLanguage: "en", lastModified: { seconds: "1765300000" } } },
  { developerComment: { text: "Thanks!", lastModified: { seconds: "1765400000" } } },
] }] };

describe("store reviews", () => {
  it("parses a Play review with its rating, text and our reply", () => {
    const [r] = parsePlayReviews(JSON1);
    expect(r).toMatchObject({ id: "gp:1", rating: 4, body: "Floor 3 boss is brutal", author: "Sam", version: "1.4" });
    expect(r.at).toBe(new Date(1765300000 * 1000).toISOString());
    expect(r.reply?.body).toBe("Thanks!");
  });
  it("returns nothing for an empty response", () => {
    expect(parsePlayReviews({})).toEqual([]);
  });
  it("reports only reviews not already kept", () => {
    const rs = parsePlayReviews(JSON1);
    expect(newOnes(new Set(), rs)).toHaveLength(1);
    expect(newOnes(new Set(["gp:1"]), rs)).toHaveLength(0);
  });
  it("the alert names the rating and text and links to the admin page", () => {
    const m = newReviewEmail(parsePlayReviews(JSON1)[0]);
    expect(m.subject).toContain("(4/5)");
    expect(m.text).toContain("Floor 3 boss is brutal");
    expect(m.text).toContain("/admin/adoption");
  });
});
