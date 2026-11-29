/**
 * Where a trap room's traps go, so that the line read aloud on the way in is true. Pure, no Phaser.
 * "middle": only tiles clear of every wall, so the way along the walls is safe.
 * "walls": only tiles against a wall with open floor beside them, so the way down the middle is safe.
 */
import { TILE, type TileValue } from "../constants";
import type { TrapDanger } from "./roomText";

interface Box { x: number; y: number; w: number; h: number }
interface Spot { tx: number; ty: number }

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const key = (tx: number, ty: number) => `${tx},${ty}`;

export function cluedTrapSpots(
  tiles: TileValue[][], room: Box, danger: TrapDanger, count: number, rand: () => number,
  allowed: (tx: number, ty: number) => boolean = () => true,
): Spot[] {
  const walkable = (tx: number, ty: number) => {
    const t = tiles[ty]?.[tx];
    return t !== undefined && t !== TILE.WALL && t !== TILE.SECRET_DOOR;
  };
  const inside = (tx: number, ty: number) =>
    tx >= room.x && tx < room.x + room.w && ty >= room.y && ty < room.y + room.h;
  const againstWall = (tx: number, ty: number) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (!walkable(tx + dx, ty + dy)) return true;
    }
    return false;
  };

  const floor: Spot[] = [];
  for (let ty = room.y; ty < room.y + room.h; ty++) {
    for (let tx = room.x; tx < room.x + room.w; tx++) if (walkable(tx, ty)) floor.push({ tx, ty });
  }
  // The ways in: room tiles with open floor just outside the room.
  const doors = floor.filter(({ tx, ty }) =>
    SIDES.some(([dx, dy]) => !inside(tx + dx, ty + dy) && walkable(tx + dx, ty + dy)));
  const byDoor = (s: Spot) => doors.some((d) => Math.max(Math.abs(d.tx - s.tx), Math.abs(d.ty - s.ty)) <= 1);
  const onRim = ({ tx, ty }: Spot) =>
    tx === room.x || ty === room.y || tx === room.x + room.w - 1 || ty === room.y + room.h - 1;

  const candidates = floor.filter((s) => {
    if (tiles[s.ty][s.tx] !== TILE.FLOOR || !allowed(s.tx, s.ty)) return false;
    if (danger === "middle") return !onRim(s) && !againstWall(s.tx, s.ty);
    return againstWall(s.tx, s.ty) && !byDoor(s)
      && SIDES.some(([dx, dy]) => walkable(s.tx + dx, s.ty + dy) && !againstWall(s.tx + dx, s.ty + dy));
  });

  /** Can every way in still reach every other without stepping on a trap? */
  const passable = (trapped: Set<string>) => {
    if (doors.length < 2) return true;
    const seen = new Set([key(doors[0].tx, doors[0].ty)]);
    const queue = [doors[0]];
    while (queue.length > 0) {
      const { tx, ty } = queue.pop()!;
      for (const [dx, dy] of SIDES) {
        const n = { tx: tx + dx, ty: ty + dy };
        const k = key(n.tx, n.ty);
        if (seen.has(k) || trapped.has(k) || !inside(n.tx, n.ty) || !walkable(n.tx, n.ty)) continue;
        seen.add(k);
        queue.push(n);
      }
    }
    return doors.every((d) => seen.has(key(d.tx, d.ty)));
  };
  // Some rooms join their doors only by way of the corridors outside; there is nothing to keep open then.
  const joined = passable(new Set());

  const chosen: Spot[] = [];
  const trapped = new Set<string>();
  while (chosen.length < count && candidates.length > 0) {
    const [s] = candidates.splice(Math.floor(rand() * candidates.length), 1);
    trapped.add(key(s.tx, s.ty));
    if (joined && !passable(trapped)) trapped.delete(key(s.tx, s.ty));
    else chosen.push(s);
  }
  return chosen;
}
