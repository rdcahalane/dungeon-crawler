import { describe, expect, it, vi, afterEach } from "vitest";

vi.mock("phaser", () => ({}));
vi.mock("../../touch", () => ({ isTouchDevice: () => false }));

import { TrapController } from "./TrapController";
import { TILE } from "../../constants";
import type { GameContext } from "../../GameContext";

/** A dart trap at (3,4) on floor 5, a hero with no reflex bonus, and a record of what happened to them. */
function setup() {
  const mark = { destroy: vi.fn() };
  const player = {
    x: 0, y: 0, takeDamage: vi.fn(), addEffect: vi.fn(),
    stats: { classKey: "fighter", reflexSave: 0, fortSave: 0, disableBonus: 0, searchBonus: 0, hp: 10 },
  };
  const ctx = {
    player,
    currentFloor: 5,
    enemies: [],
    status: vi.fn(),
    floatText: vi.fn(),
    bus: { emit: vi.fn() },
    persist: { triggeredTrapKeys: new Set<string>() },
    dungeon: { tiles: Array.from({ length: 8 }, () => Array(8).fill(TILE.TRAP)) },
    scene: { add: { image: () => ({ setDepth: () => ({ setAlpha: () => mark }) }) }, cameras: { main: { shake: vi.fn() } } },
  };
  const traps = new TrapController(ctx as unknown as GameContext);
  traps.trapMap.set("3,4", "DART");
  return { traps, ctx, player, mark };
}

/** Makes every die roll the given d20 face (damage dice scale with it). */
const roll = (face: number) => vi.spyOn(Math, "random").mockReturnValue((face - 1) / 20);

describe("walking onto a trap", () => {
  afterEach(() => vi.restoreAllMocks());

  it("springs a found trap and takes its red X away", () => {
    const { traps, ctx, player, mark } = setup();
    traps.detectTrap("3,4", 3, 4, "DART", "search");
    roll(2);
    traps["checkTrapTriggering"](3, 4);
    expect(player.takeDamage).toHaveBeenCalledOnce();
    expect(traps.trapMap.has("3,4")).toBe(false);
    expect(traps.detectedTraps.has("3,4")).toBe(false);
    expect(ctx.persist.triggeredTrapKeys.has("3,4")).toBe(true);
    expect(mark.destroy).toHaveBeenCalledOnce();
  });

  it("gives +4 on the save for a trap seen coming, and nothing for a hidden one", () => {
    // Dart DC 13: a 9 saves only with the +4.
    const seen = setup();
    seen.traps.detectTrap("3,4", 3, 4, "DART", "search");
    roll(9);
    seen.traps["checkTrapTriggering"](3, 4);
    expect(seen.player.takeDamage).not.toHaveBeenCalled();

    const hidden = setup();
    hidden.traps["checkTrapTriggering"](3, 4);
    expect(hidden.player.takeDamage).toHaveBeenCalledOnce();
  });

  it("takes the red X away when a failed disarm sets the trap off", () => {
    const { traps, mark } = setup();
    traps.detectTrap("3,4", 3, 4, "DART", "search");
    roll(2);
    traps.triggerTrap("DART", 3, 4, "3,4");
    expect(traps.detectedTraps.size).toBe(0);
    expect(mark.destroy).toHaveBeenCalledOnce();
  });
});
