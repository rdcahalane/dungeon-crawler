import { describe, expect, it } from "vitest";
import { TILE, TOMB_FLOOR } from "../constants";
import { generateDungeon } from "../systems/DungeonGenerator";
import { roomKind } from "../scenes/game/narrationRules";
import { ROOM_POOLS, textForRoom, type ThemeIdx } from "./roomText";

const THEMES: ThemeIdx[] = [0, 1, 2, 3];

describe("trap room clues", () => {
  it("says where the danger is on every trap-room line, with both kinds in every theme", () => {
    for (const th of THEMES) {
      const kinds = (ROOM_POOLS[th]?.trap_corridor ?? []).map((t) => t.danger);
      expect(kinds, `theme ${th}`).not.toContain(undefined);
      expect(new Set(kinds), `theme ${th}`).toEqual(new Set(["middle", "walls"]));
    }
  });

  it("reads only lines that match where the traps are", () => {
    for (const th of THEMES) {
      for (const danger of ["middle", "walls"] as const) {
        for (let seed = 0; seed < 20; seed++) {
          expect(textForRoom(th, "trap_corridor", seed, danger)?.danger).toBe(danger);
        }
      }
    }
  });

  it("reads the trap line even when the room also has a modifier", () => {
    const room = { x: 1, y: 1, w: 6, h: 6, type: "trap_corridor", modifier: "healing_font" };
    expect(roomKind(room)).toBe("trap_corridor");
  });

  it("puts a trap room's traps where its line says, on generated floors", () => {
    const seen = { middle: 0, walls: 0 };
    for (let floor = 1; floor < TOMB_FLOOR; floor++) {
      for (let n = 0; n < 60; n++) {
        const d = generateDungeon(floor);
        d.rooms.forEach((room) => {
          if (room.type !== "trap_corridor") return;
          const danger = room.trapDanger!;
          const traps = d.traps.filter((t) =>
            t.tx >= room.x && t.tx < room.x + room.w && t.ty >= room.y && t.ty < room.y + room.h);
          for (const t of traps) {
            let againstWall = false;
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const v = d.tiles[t.ty + dy][t.tx + dx];
                if (v === TILE.WALL || v === TILE.SECRET_DOOR) againstWall = true;
              }
            }
            expect(againstWall, `floor ${floor} ${danger} ${t.tx},${t.ty}`).toBe(danger === "walls");
          }
          seen[danger] += traps.length;
        });
      }
    }
    expect(seen.middle).toBeGreaterThan(100);
    expect(seen.walls).toBeGreaterThan(100);
  });
});
