import { describe, expect, it } from "vitest";
import { dialogOpen, panelHold, type Panel } from "./worldHold";

describe("panelHold", () => {
  it("runs the dungeon with nothing open", () => {
    expect(panelHold([])).toEqual({ world: false, sound: false });
  });

  it.each<Panel>(["inventory", "spellbook", "quest", "shop", "inn"])("holds the world while %s is open", (p) => {
    expect(panelHold([p])).toEqual({ world: true, sound: false });
  });

  it.each<Panel>(["menu", "help"])("holds the world and the sound while %s is open", (p) => {
    expect(panelHold([p])).toEqual({ world: true, sound: true });
  });
});

describe("dialogOpen", () => {
  it("is false in ordinary play", () => {
    expect(dialogOpen({ modalOpen: false, rooms: { isModalOpen: false }, floor: { restDialogOpen: false } })).toBe(false);
    expect(dialogOpen({})).toBe(false);
  });

  it("sees a puzzle dialog, a boon or shrine, and the rest choice", () => {
    expect(dialogOpen({ modalOpen: true })).toBe(true);
    expect(dialogOpen({ rooms: { isModalOpen: true } })).toBe(true);
    expect(dialogOpen({ floor: { restDialogOpen: true } })).toBe(true);
  });
});
