/**
 * Fingers beside the game. A phone held sideways is wider than the 3:2 screen, so a thumb often lands in the black
 * bars. Phaser hears such a press (`pointerdownoutside`) but stops following any finger once it is off the canvas,
 * which would leave the thumb stick frozen. This keeps those fingers up to date.
 */
import type * as Phaser from "phaser";
import { SIDE_CARD_CLASS } from "./scenes/ui/storyCard";

/** A link or button on the web page around the game: a press there belongs to the page. */
export function isPageControl(el: unknown): boolean {
  return typeof Element !== "undefined" && el instanceof Element && !!el.closest("a,button,input,textarea,select,label");
}

/** The room card beside the game, which may lap over its edge: a tap there reads it again and walks nowhere. */
export function isSideCard(el: unknown): boolean {
  return typeof Element !== "undefined" && el instanceof Element && !!el.closest(`.${SIDE_CARD_CLASS}`);
}

/** Is this game-pixel point beside the game rather than on it? */
export function isOffCanvas(x: number, y: number, width: number, height: number): boolean {
  return x < 0 || y < 0 || x >= width || y >= height;
}

type Followed = Phaser.Input.Pointer & { identifier: number; touchmove(touch: Touch, event: TouchEvent): void };

export function followFingersOffCanvas(game: Phaser.Game): () => void {
  const move = (e: TouchEvent): void => {
    for (const t of Array.from(e.changedTouches)) {
      // Phaser handles a finger that started on the canvas and is still over it.
      if (t.target === game.canvas && document.elementFromPoint(t.clientX, t.clientY) === game.canvas) continue;
      const p = (game.input.pointers as Followed[]).find((x) => x.active && x.identifier === t.identifier);
      p?.touchmove(t, e);
    }
  };
  document.addEventListener("touchmove", move, { passive: true, capture: true });
  return () => document.removeEventListener("touchmove", move, { capture: true });
}
