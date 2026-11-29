/**
 * Which finger (or mouse button) is steering the hero. Only a press the world itself received counts. The HUD scene
 * sits on top and keeps a press that lands on one of its buttons, so the world never hears it; polling the active
 * pointer instead walked the hero toward every button held down (and off the stairs under a tap on DOWN).
 */
export interface Press { isDown: boolean; downTime: number }

export class WorldPress<P extends Press> {
  private taken: { pointer: P; at: number } | null = null;

  /** The world's `pointerdown` accepted this press. */
  take(pointer: P): void { this.taken = { pointer, at: pointer.downTime }; }

  drop(): void { this.taken = null; }

  /** The pointer of the last accepted press, still down or not: where a quick tap was aimed. */
  get pointer(): P | null { return this.taken?.pointer ?? null; }

  /** True while that same press is still down. A later press elsewhere with the same pointer does not count. */
  get held(): boolean {
    const t = this.taken;
    return !!t && t.pointer.isDown && t.pointer.downTime === t.at;
  }
}
