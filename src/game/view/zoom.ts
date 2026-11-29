/**
 * How close the world camera sits. Phaser-free, so it is tested. The HUD is a separate scene and never zooms.
 *
 * The 960x640 game is scaled to about 0.6 on a phone held sideways, which leaves the hero under 20 CSS pixels. Small
 * touch screens therefore start closer in, two fingers pinch to change it, and the choice is remembered.
 */
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2.5;
export const ZOOM_STEP = 0.25;
export const PHONE_ZOOM = 1.5;
export const ZOOM_STORAGE_KEY = "dc-zoom";
/** Below this ratio of CSS pixels to game pixels the screen counts as small. Phones are near 0.6, tablets above 1. */
const SMALL_SCREEN_SCALE = 0.8;

export function clampZoom(z: number): number {
  if (!Number.isFinite(z)) return 1;
  return Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;
}

export function defaultZoom(touch: boolean, displayScale: number): number {
  return touch && displayScale < SMALL_SCREEN_SCALE ? PHONE_ZOOM : 1;
}

/** The saved choice, or null when the player has never zoomed or storage is blocked. */
export function readZoom(): number | null {
  try {
    const raw = globalThis.localStorage?.getItem(ZOOM_STORAGE_KEY);
    const z = raw ? Number(raw) : NaN;
    return Number.isFinite(z) ? clampZoom(z) : null;
  } catch {
    return null;
  }
}

export function writeZoom(z: number): void {
  try {
    globalThis.localStorage?.setItem(ZOOM_STORAGE_KEY, String(clampZoom(z)));
  } catch {
    /* storage unavailable; the choice just will not persist */
  }
}

export interface Finger { id: number; x: number; y: number }

/**
 * Two-finger pinch. Feed it the fingers resting on the world each frame. It returns the zoom to apply, or null when
 * there is nothing to change. `active` stays true until every finger lifts, so the last one up does not walk the hero.
 */
export class PinchTracker {
  active = false;
  private base: { ids: string; dist: number; zoom: number } | null = null;

  update(fingers: readonly Finger[], zoom: number): number | null {
    if (fingers.length === 0) {
      this.active = false;
      this.base = null;
      return null;
    }
    if (fingers.length < 2) {
      this.base = null;
      return null;
    }
    const [a, b] = fingers;
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const ids = `${a.id},${b.id}`;
    this.active = true;
    if (!this.base || this.base.ids !== ids) {
      this.base = { ids, dist: Math.max(dist, 1), zoom };
      return null;
    }
    const next = clampZoom(this.base.zoom * (dist / this.base.dist));
    return next === zoom ? null : next;
  }
}
