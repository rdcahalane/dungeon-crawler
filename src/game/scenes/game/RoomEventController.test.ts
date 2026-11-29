import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({
  Math: { Between: (a: number) => a, Vector2: class {} },
  Scene: class {},
  GameObjects: { Sprite: class {}, Container: class {} },
  Physics: { Arcade: { Sprite: class {} } },
}));
vi.mock("../../touch", () => ({ isTouchDevice: () => false }));

import { RoomEventController } from "./RoomEventController";
import type { GameContext } from "../../GameContext";

/** A rune room at (0,0) 6x6 holding two traps, one of them already sprung. */
function setup(classKey: string, relics: string[] = []) {
  const detectTrap = vi.fn();
  const status = vi.fn();
  const ctx = {
    player: { stats: { classKey } },
    status,
    hasRelic: (k: string) => relics.includes(k),
    traps: { detectTrap, detectedTraps: new Set<string>() },
    persist: { triggeredTrapKeys: new Set<string>(["4,4"]) },
    dungeon: {
      rooms: [{ x: 0, y: 0, w: 6, h: 6, type: "trap_corridor" }],
      traps: [{ tx: 2, ty: 2, type: "DART" }, { tx: 4, ty: 4, type: "PIT" }, { tx: 20, ty: 20, type: "DART" }],
    },
  };
  const rooms = new RoomEventController(ctx as unknown as GameContext);
  return { rooms, detectTrap, status };
}

describe("entering a rune room", () => {
  it("shows a thief the live traps in it", () => {
    const { rooms, detectTrap, status } = setup("thief");
    rooms["enterRuneRoom"](0);
    expect(detectTrap).toHaveBeenCalledOnce();
    expect(detectTrap.mock.calls[0][0]).toBe("2,2");
    expect(status.mock.calls[0][0]).toContain("1 hazards revealed");
  });

  it.each(["fighter", "wizard", "cleric"])("shows a %s nothing and says to search", (classKey) => {
    const { rooms, detectTrap, status } = setup(classKey);
    rooms["enterRuneRoom"](0);
    expect(detectTrap).not.toHaveBeenCalled();
    expect(status.mock.calls[0][0]).toContain("Press G");
  });

  it("leaves the Black Candle's own message standing", () => {
    const { rooms, status } = setup("fighter", ["black_candle"]);
    rooms["enterRuneRoom"](0);
    expect(status).not.toHaveBeenCalled();
  });
});
