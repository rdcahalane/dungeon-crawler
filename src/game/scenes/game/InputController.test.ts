import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ Math: { Vector2: class { x = 0; y = 0; } } }));
vi.mock("../ui/panelHost", () => ({ activateBeltSlot: vi.fn() }));
vi.mock("../../touch", () => ({ isTouchDevice: () => false }));

import { InputController } from "./InputController";
import type { GameContext } from "../../GameContext";

const T = 32;

/** A floor `w` by `h` tiles, a hero at the middle of the left end, and found traps. Walks toward a tile's middle. */
function setup(w: number, h: number, found: string[] = []) {
  const player = { x: 0.5 * T, y: (Math.floor(h / 2) + 0.5) * T, moveIntent: null as { x: number; y: number } | null };
  const detectedTraps = new Set(found);
  const status = vi.fn();
  const ctx = {
    player,
    status,
    traps: { detectedTraps },
    isWalkable: (tx: number, ty: number) => tx >= 0 && ty >= 0 && tx < w && ty < h,
    scene: { time: { now: 0 } },
  };
  const input = new InputController(ctx as unknown as GameContext);
  const walk = (tx: number, ty: number, opts: { clicked?: boolean; reveal?: [number, string] } = {}): Set<string> => {
    if (opts.clicked) input["clicked"] = `${tx},${ty}`;
    const trod = new Set<string>();
    for (let i = 0; i < 400; i++) {
      if (opts.reveal && i === opts.reveal[0]) detectedTraps.add(opts.reveal[1]);
      player.moveIntent = null;
      input["walkTo"]((tx + 0.5) * T, (ty + 0.5) * T);
      const m = player.moveIntent as { x: number; y: number } | null;
      if (!m || Math.hypot((tx + 0.5) * T - player.x, (ty + 0.5) * T - player.y) <= 6) break;
      player.x += m.x * 3;
      player.y += m.y * 3;
      trod.add(`${Math.floor(player.x / T)},${Math.floor(player.y / T)}`);
    }
    return trod;
  };
  return { walk, status };
}

describe("click-to-walk and found traps", () => {
  it("goes round a found trap on the way", () => {
    const { walk } = setup(8, 3, ["3,1"]);
    const trod = walk(6, 1);
    expect(trod.has("3,1")).toBe(false);
    expect(trod.has("6,1")).toBe(true);
  });

  it("goes round a trap that is found after the walk began", () => {
    const { walk } = setup(9, 4, ["2,2"]);
    const trod = walk(8, 2, { reveal: [8, "5,1"] });
    expect(trod.has("2,2")).toBe(false);
    expect(trod.has("5,1")).toBe(false);
    expect(trod.has("8,2")).toBe(true);
  });

  it("stops short and says why when the only way is over the trap", () => {
    const { walk, status } = setup(8, 1, ["3,0"]);
    const trod = walk(6, 0);
    expect(trod.has("3,0")).toBe(false);
    expect(status).toHaveBeenCalledOnce();
    expect(status.mock.calls[0][0]).toContain("trap is in the way");
  });

  it("steps onto a found trap when the click was on it", () => {
    const { walk } = setup(8, 1, ["3,0"]);
    expect(walk(3, 0, { clicked: true }).has("3,0")).toBe(true);
  });
});
