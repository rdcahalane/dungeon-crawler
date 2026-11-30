import { describe, expect, it } from "vitest";
import { ATTACK_MAX_SIZE, ATTACK_MIN_SIZE, attackSize, clampCentre, storyFits } from "./sideBars";

describe("attackSize", () => {
  it("fills the bar of a modern phone with a thumb-sized stick", () => {
    // 874 x 402 points: a 3:2 game leaves about 151 beside it.
    expect(attackSize(151, 402)).toBe(ATTACK_MAX_SIZE);
  });

  it("shrinks to fit a narrower bar", () => {
    expect(attackSize(98, 390)).toBe(90);
    expect(attackSize(76, 390)).toBe(ATTACK_MIN_SIZE);
  });

  it("stays on the game where there is no room, as on an iPhone SE or an iPad", () => {
    expect(attackSize(52, 375)).toBeNull();
    expect(attackSize(0, 768)).toBeNull();
    expect(attackSize(Number.NaN, 400)).toBeNull();
  });

  it("does not outgrow a short screen", () => {
    expect(attackSize(200, 300)).toBe(108);
  });
});

describe("storyFits", () => {
  it("needs a readable column", () => {
    expect(storyFits(151)).toBe(true);
    expect(storyFits(98)).toBe(true);
    expect(storyFits(52)).toBe(false);
  });
});

describe("clampCentre", () => {
  it("follows the thumb but keeps the circle on screen", () => {
    expect(clampCentre(200, 100, 400)).toBe(200);
    expect(clampCentre(4, 100, 400)).toBe(50);
    expect(clampCentre(399, 100, 400)).toBe(350);
    expect(clampCentre(10, 100, 80)).toBe(40);
  });
});
