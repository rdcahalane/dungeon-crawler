import { describe, expect, it } from "vitest";
import { aboutLines } from "./aboutText";
import { PRIVACY_URL, SUPPORT_URL } from "./links";

describe("privacy and help screen", () => {
  for (const native of [true, false]) {
    const lines = aboutLines(native);
    it(`${native ? "app" : "web"} text fits the panel in the bitmap font`, () => {
      expect(lines.length).toBeLessThanOrEqual(8);
      for (const line of lines) {
        expect(line).toMatch(/^[ -~]*$/);
        expect(line.length).toBeLessThanOrEqual(60);
      }
    });
    it(`${native ? "app" : "web"} text names a way to get help`, () => {
      expect(lines.join(" ")).toContain("ADMIN@DRAWWISE.AI");
    });
  }
  it("links to the public https pages", () => {
    expect(PRIVACY_URL).toBe("https://dungeon.civops.io/privacy");
    expect(SUPPORT_URL).toBe("https://dungeon.civops.io/support");
  });
});
