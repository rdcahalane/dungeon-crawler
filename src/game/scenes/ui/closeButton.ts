/** Where a panel's close button sits and how far a finger may miss it (pure, so it can be tested without Phaser). */

export type Rect = { x: number; y: number; w: number; h: number };

/** Extra reach around the close button on a touch screen: the game is scaled down on a phone, so 24 px is a pinhead. */
export const TOUCH_CLOSE_PAD = 18;

/** The close button in the panel's title bar: a small X with a mouse, a wider CLOSE on a touch screen. */
export function closeButtonRect(panel: Rect, touch: boolean): Rect & { text: string } {
  return touch
    ? { x: panel.x + panel.w - 84, y: panel.y + 3, w: 80, h: 21, text: "CLOSE" }
    : { x: panel.x + panel.w - 32, y: panel.y + 4, w: 24, h: 20, text: "X" };
}

/** Is a point on a button, counting its padding? */
export function hitsButton(b: Rect & { pad?: number }, px: number, py: number): boolean {
  const p = b.pad ?? 0;
  const r = { x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p };
  return px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
}

