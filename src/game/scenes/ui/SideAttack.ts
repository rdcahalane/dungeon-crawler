/**
 * ATTACK as a second stick, in the black bar to the right of the game. The whole bar takes the thumb: the circle
 * jumps under it, and holding keeps swinging. It is a page element, not part of the canvas, so it can sit off the
 * game; being a button, the joystick and the pinch zoom leave its finger alone (`offCanvas.ts`).
 */
import { holdSwings } from "../../touch";
import { attackSize, clampCentre } from "./sideBars";

export class SideAttack {
  private el?: HTMLButtonElement;
  private stick?: HTMLSpanElement;
  private finger: number | null = null;
  private release?: () => void;
  private placed = "";
  private size = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly icon?: string) {}

  /**
   * Call every frame. Returns true while there is room for it beside the game, shown or not, so the pad knows to
   * leave its own ATTACK button off.
   */
  update(inDungeon: boolean, visible: boolean): boolean {
    const box = this.canvas.getBoundingClientRect();
    const bar = window.innerWidth - box.right;
    const size = inDungeon ? attackSize(bar, window.innerHeight) : null;
    if (size === null || !visible) {
      this.letGo();
      if (this.el) this.el.hidden = true;
      return size !== null;
    }
    const el = this.el ?? this.build();
    el.hidden = false;
    const placed = `${Math.round(box.right)}|${Math.round(bar)}|${size}`;
    if (placed !== this.placed) {
      this.placed = placed;
      this.size = size;
      el.style.left = `${box.right}px`;
      el.style.width = `${bar}px`;
      el.style.setProperty("--stick", `${size}px`);
    }
    return true;
  }

  destroy(): void {
    this.letGo();
    window.removeEventListener("blur", this.letGo);
    document.removeEventListener("visibilitychange", this.letGo);
    this.el?.remove();
    this.el = this.stick = undefined;
    this.placed = "";
  }

  private build(): HTMLButtonElement {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "dc-side-attack";
    el.setAttribute("aria-label", "Attack");
    const stick = document.createElement("span");
    stick.className = "dc-side-stick";
    if (this.icon) {
      const img = document.createElement("img");
      img.src = this.icon;
      img.alt = "";
      img.draggable = false;
      stick.append(img);
    }
    stick.append("ATTACK");
    el.append(stick);
    el.addEventListener("pointerdown", this.onDown);
    el.addEventListener("pointermove", this.onMove);
    el.addEventListener("pointerup", this.onUp);
    el.addEventListener("pointercancel", this.onUp);
    el.addEventListener("lostpointercapture", this.onUp);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    // A finger whose lift the page never hears (an app switch) must not swing for ever.
    window.addEventListener("blur", this.letGo);
    document.addEventListener("visibilitychange", this.letGo);
    document.body.append(el);
    this.el = el;
    this.stick = stick;
    return el;
  }

  private onDown = (e: PointerEvent): void => {
    e.preventDefault(); // no focus, no text selection, no copy of the touch as a mouse click
    if (this.finger !== null) return;
    this.finger = e.pointerId;
    try { this.el?.setPointerCapture(e.pointerId); } catch { /* the finger already lifted */ }
    this.follow(e);
    this.el?.classList.add("down");
    this.release = holdSwings("attack");
  };

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId === this.finger) this.follow(e);
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId === this.finger) this.letGo();
  };

  private follow(e: PointerEvent): void {
    if (!this.el || !this.stick) return;
    const r = this.el.getBoundingClientRect();
    this.stick.style.left = `${clampCentre(e.clientX - r.left, this.size, r.width)}px`;
    this.stick.style.top = `${clampCentre(e.clientY - r.top, this.size, r.height)}px`;
  }

  private letGo = (): void => {
    this.finger = null;
    this.release?.();
    this.release = undefined;
    this.el?.classList.remove("down");
    // Back to its resting place (the style sheet's).
    this.stick?.style.removeProperty("left");
    this.stick?.style.removeProperty("top");
  };
}
