/**
 * The black bars beside the game. A phone held sideways is wider than the 3:2 screen, so there is room there that the
 * game does not use: the attack stick goes in the right bar and the room text in the left. Pure, so it is tested.
 * All sizes are CSS pixels.
 */

/** The bar beside the game must be this wide before ATTACK moves out into it. */
export const ATTACK_MIN_BAR = 76;
export const ATTACK_MIN_SIZE = 68;
export const ATTACK_MAX_SIZE = 136;
/** The bar must be this wide before the room card moves out into it (it may then overlap the game's dark edge). */
export const STORY_MIN_BAR = 96;

/** How big to draw the attack stick in a right bar this wide, or null to leave ATTACK on the game. */
export function attackSize(bar: number, viewportH: number): number | null {
  if (!(bar >= ATTACK_MIN_BAR)) return null;
  const most = Math.min(ATTACK_MAX_SIZE, Math.round(viewportH * 0.36));
  return Math.max(ATTACK_MIN_SIZE, Math.min(most, Math.floor(bar - 8)));
}

/** Does the room card fit a left bar this wide? */
export function storyFits(bar: number): boolean {
  return bar >= STORY_MIN_BAR;
}

/** Keep the stick's centre inside its area so the whole circle shows, wherever the thumb lands. */
export function clampCentre(at: number, size: number, length: number): number {
  const half = size / 2;
  if (length <= size) return length / 2;
  return Math.max(half, Math.min(length - half, at));
}
