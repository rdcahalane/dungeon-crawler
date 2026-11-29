import { describe, expect, it } from "vitest";
import { PATRON_LINES, patronLine } from "./patrons";

describe("tavern patrons", () => {
  it("cycles through each patron's lines", () => {
    const lines = PATRON_LINES["Old Sage"];
    expect(patronLine("Old Sage", 0)).toBe(lines[0]);
    expect(patronLine("Old Sage", lines.length)).toBe(lines[0]);
    expect(patronLine("Old Sage", 1)).toBe(lines[1]);
  });
  it("shrugs for a stranger", () => {
    expect(patronLine("Nobody", 0)).toBe("...");
  });
  it("keeps every line short enough for a speech bubble", () => {
    for (const lines of Object.values(PATRON_LINES)) {
      for (const l of lines) for (const row of l.split("\n")) expect(row.length).toBeLessThanOrEqual(26);
    }
  });
});
