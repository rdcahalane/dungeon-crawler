/**
 * The narrator's room card in the black bar to the left of the game, where a phone has room to spare and the text can
 * be a readable size. A page element: a tap hides it and stops the voice.
 */
import { storyFits } from "./sideBars";

export const SIDE_CARD_CLASS = "dc-side-card";
/** A press that moves less than this, and lifts this soon, is a tap. */
const TAP_SLOP = 12;
const TAP_MS = 600;
/** The longest lines are shrunk to fit a short screen, but never below this many pixels. */
const MIN_FONT = 8;

export interface StoryCardText {
  heading?: string;
  headingColor?: string;
  title?: string;
  text: string;
  /** Floors, places of note, the tomb and the King get a gold edge. */
  special: boolean;
}

export interface SideCard {
  setAlpha(a: number): void;
  destroy(): void;
}

/** Put the card beside the game, or return null when the bar is too narrow (the card is then drawn on the game). */
export function sideStoryCard(canvas: HTMLCanvasElement, t: StoryCardText, onTap: () => void): SideCard | null {
  if (!storyFits(canvas.getBoundingClientRect().left)) return null;
  const el = document.createElement("div");
  el.className = SIDE_CARD_CLASS + (t.special ? " special" : "");
  el.style.opacity = "0";
  const add = (cls: string, text: string): HTMLElement => {
    const row = document.createElement("p");
    row.className = cls;
    row.textContent = text;
    el.append(row);
    return row;
  };
  // The dashes round a heading are for the wide card on the game; here they only push it onto a second line.
  if (t.heading) add("heading", t.heading.replace(/^-+\s*|\s*-+$/g, "")).style.color = t.headingColor ?? "";
  if (t.title) add("title", t.title);
  add("body", t.text);
  add("foot", "tap to hide");

  const place = (): void => {
    el.style.setProperty("--bar", `${canvas.getBoundingClientRect().left}px`);
    el.style.fontSize = "";
    let size = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollHeight > el.clientHeight && size > MIN_FONT) el.style.fontSize = `${(size -= 0.5)}px`;
  };

  let from: { id: number; x: number; y: number; at: number } | null = null;
  el.addEventListener("pointerdown", (e) => { from = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp }; });
  el.addEventListener("pointerup", (e) => {
    const f = from;
    from = null;
    if (!f || f.id !== e.pointerId || e.timeStamp - f.at > TAP_MS) return;
    if (Math.hypot(e.clientX - f.x, e.clientY - f.y) <= TAP_SLOP) onTap();
  });
  document.body.append(el);
  place(); // after it is on the page, so the text can be measured
  window.addEventListener("resize", place);
  return {
    setAlpha: (a) => { el.style.opacity = String(a); },
    // A finger may still be on the card (the tap that hides it): a touch that began on an element is told of its end
    // through that element, so taking it off the page now would leave the game never hearing the finger lift and the
    // thumb stick stuck on. Hide it first and let it go a moment later.
    destroy: () => {
      window.removeEventListener("resize", place);
      el.style.pointerEvents = "none";
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 600);
    },
  };
}
