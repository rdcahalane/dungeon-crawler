import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({}));

import { CHARACTER_CLASSES } from "../../constants";
import { CLASS_CARD } from "./classCard";
import { LINE, wrap } from "./theme";

describe("class card text", () => {
  for (const cls of Object.values(CHARACTER_CLASSES)) {
    it(`shows the whole ${cls.name} ability`, () => {
      expect(wrap(cls.classAbility.toUpperCase(), CLASS_CARD.cols).length).toBeLessThanOrEqual(CLASS_CARD.abilityLines);
    });
  }
  it("keeps the gear, ability and fit lines apart", () => {
    expect(CLASS_CARD.gearY + (CLASS_CARD.gearLines - 1) * LINE + 16).toBeLessThanOrEqual(CLASS_CARD.abilityY);
    expect(CLASS_CARD.abilityY + (CLASS_CARD.abilityLines - 1) * LINE + 16).toBeLessThanOrEqual(CLASS_CARD.fitY);
  });
});
