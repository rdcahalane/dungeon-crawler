/**
 * The floating thumb joystick for touch screens. Phaser-free, so it is tested.
 *
 * Put a thumb down on the floor and drag, or hold it still for a moment: a stick appears under it and the hero walks
 * the way the thumb leans, for either hand, anywhere that is not a button. A quick tap is still a tap (walk there).
 * The base trails a thumb that strays past the rim, so turning back never means crossing the whole circle.
 *
 * A scene hands every touch press the world received to `press`, then calls `update` once a frame. Two fingers put
 * down together are a pinch, not a stick. Once the stick thumb has moved, a second finger is an `extra` press (a swing
 * at a monster) and the pinch zoom leaves the stick finger alone.
 */

/** Sizes in game pixels (960x640, drawn at about 0.6 on a phone) and times in milliseconds. */
export const STICK = {
  /** How far the knob travels from the base. */
  radius: 64,
  /** A thumb that has travelled this far is dragging, not tapping. */
  slop: 20,
  /** Lean less than this from the base and the hero stands. */
  dead: 14,
  /** A still thumb brings up the stick after this long. */
  holdMs: 200,
  /** Two fingers landing this close together are a pinch even if the first already moved. */
  joinMs: 220,
  /** A press let go this soon, without dragging, is a tap. Generous: slow taps are still taps. */
  tapMaxMs: 600,
  /** Within this many degrees of straight up, down, left or right, walk straight (corridors are one tile wide). */
  snapDeg: 12,
} as const;

export interface StickPointer { id: number; x: number; y: number; isDown: boolean; downTime: number }

export interface PressOptions {
  /** The press already did something (a swing, a conversation): only a drag makes it a stick, and it is never a tap. */
  acts?: boolean;
  /** False for a press on a see-through HUD panel: it can become a stick but never walks anywhere on a tap. */
  tappable?: boolean;
  /** What a tap should report, taken now: the spot in the world under the finger, before the view moves on. */
  aim?: { x: number; y: number };
}

/** `tracked`: this press may become the stick. `extra`: the stick is busy with another finger. `gesture`: a pinch. */
export type PressRole = "tracked" | "extra" | "gesture";

export interface StickFrame {
  /** The stick is up and steering. */
  engaged: boolean;
  /** True on the first frame it is up, and on the first frame after it goes. */
  started: boolean;
  ended: boolean;
  /** Unit direction to walk, or null while the thumb rests near the base. */
  dir: { x: number; y: number } | null;
  /** Presses that turned out to be taps: each one's `aim`, or its screen point when it gave none. */
  taps: Array<{ x: number; y: number }>;
}

/** Where to draw it, in screen pixels: base centre and knob centre. */
export interface StickView { x: number; y: number; kx: number; ky: number }

interface Track {
  p: StickPointer;
  downTime: number;
  at: number;
  /** Where the thumb landed. */
  ox: number; oy: number;
  /** The base centre, which follows a thumb beyond the rim. */
  bx: number; by: number;
  moved: boolean;
  active: boolean;
  acts: boolean;
  tappable: boolean;
  aim: { x: number; y: number };
}

/** Straighten a nearly straight lean, and return it as a unit vector. */
export function stickDirection(dx: number, dy: number): { x: number; y: number } | null {
  if (Math.hypot(dx, dy) < STICK.dead) return null;
  let angle = Math.atan2(dy, dx);
  const quarter = Math.PI / 2;
  const straight = Math.round(angle / quarter) * quarter;
  if (Math.abs(angle - straight) <= (STICK.snapDeg * Math.PI) / 180) angle = straight;
  const clean = (v: number): number => (Math.abs(v) < 1e-9 ? 0 : v);
  return { x: clean(Math.cos(angle)), y: clean(Math.sin(angle)) };
}

export class ThumbStick {
  private track: Track | null = null;
  private taps: Array<{ x: number; y: number }> = [];
  private wasEngaged = false;
  private owned: number | null = null;

  /** The pointer the pinch zoom must ignore: a stick thumb that has moved and is clearly walking. */
  get pointerId(): number | null { return this.owned; }

  press(p: StickPointer, now: number, opts: PressOptions = {}): PressRole {
    const t = this.track;
    if (t && this.stillDown(t)) {
      this.follow(t);
      if (!t.moved || now - t.at < STICK.joinMs) {
        this.track = null;
        this.owned = null;
        return "gesture";
      }
      return "extra";
    }
    if (t) this.release(t, now);
    this.track = {
      p, downTime: p.downTime, at: now, ox: p.x, oy: p.y, bx: p.x, by: p.y,
      moved: false, active: false, acts: !!opts.acts, tappable: opts.tappable !== false,
      aim: opts.aim ? { x: opts.aim.x, y: opts.aim.y } : { x: p.x, y: p.y },
    };
    return "tracked";
  }

  update(now: number): StickFrame {
    let dir: { x: number; y: number } | null = null;
    const t = this.track;
    if (t && !this.stillDown(t)) {
      this.release(t, now);
    } else if (t) {
      this.follow(t);
      if (!t.active && (t.moved || (!t.acts && now - t.at >= STICK.holdMs))) t.active = true;
      if (t.active) {
        const dx = t.p.x - t.bx;
        const dy = t.p.y - t.by;
        const len = Math.hypot(dx, dy);
        if (len > STICK.radius) {
          t.bx = t.p.x - (dx / len) * STICK.radius;
          t.by = t.p.y - (dy / len) * STICK.radius;
        }
        dir = stickDirection(t.p.x - t.bx, t.p.y - t.by);
      }
      this.owned = t.moved && now - t.at >= STICK.joinMs ? t.p.id : null;
    }
    const engaged = !!this.track?.active;
    const frame: StickFrame = {
      engaged, dir,
      started: engaged && !this.wasEngaged,
      ended: !engaged && this.wasEngaged,
      taps: this.taps,
    };
    this.taps = [];
    this.wasEngaged = engaged;
    return frame;
  }

  view(): StickView | null {
    const t = this.track;
    if (!t || !t.active || !this.stillDown(t)) return null;
    const dx = t.p.x - t.bx;
    const dy = t.p.y - t.by;
    const k = Math.min(1, STICK.radius / (Math.hypot(dx, dy) || 1));
    return { x: t.bx, y: t.by, kx: t.bx + dx * k, ky: t.by + dy * k };
  }

  /** Forget everything: a dialog, a pinch or a pause. A finger still down afterwards does nothing. */
  reset(): void {
    this.track = null;
    this.taps = [];
    this.wasEngaged = false;
    this.owned = null;
  }

  private stillDown(t: Track): boolean {
    return t.p.isDown && t.p.downTime === t.downTime;
  }

  private follow(t: Track): void {
    if (!t.moved && Math.hypot(t.p.x - t.ox, t.p.y - t.oy) > STICK.slop) t.moved = true;
  }

  private release(t: Track, now: number): void {
    // The pointer still holds this press's last position unless a new press has already reused it.
    if (t.p.downTime === t.downTime) this.follow(t);
    if (!t.moved && !t.acts && t.tappable && now - t.at <= STICK.tapMaxMs) this.taps.push(t.aim);
    this.track = null;
    this.owned = null;
  }
}
