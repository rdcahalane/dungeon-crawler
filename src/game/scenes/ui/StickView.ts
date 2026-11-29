/** Draws the floating thumb stick (see `thumbStick.ts`) over the world. The HUD scene owns it, so zoom never moves it. */
import * as Phaser from "phaser";
import { SCREEN_H, SCREEN_W, UI } from "./theme";
import { STICK, type StickView as Spot } from "./thumbStick";

const KNOB = 28;

export class StickView {
  private g: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(60);
  }

  update(at: Spot | null): void {
    this.g.clear();
    if (!at) return;
    // A thumb beside the game is drawn at the nearest edge, where it can be seen.
    const dx = Phaser.Math.Clamp(at.x, STICK.radius, SCREEN_W - STICK.radius) - at.x;
    const dy = Phaser.Math.Clamp(at.y, STICK.radius, SCREEN_H - STICK.radius) - at.y;
    const x = at.x + dx, y = at.y + dy, kx = at.kx + dx, ky = at.ky + dy;
    this.g.fillStyle(UI.black, 0.3).fillCircle(x, y, STICK.radius);
    this.g.lineStyle(3, UI.silver, 0.6).strokeCircle(x, y, STICK.radius);
    this.g.fillStyle(UI.silver, 0.55).fillCircle(kx, ky, KNOB);
    this.g.lineStyle(3, UI.white, 0.8).strokeCircle(kx, ky, KNOB);
  }

  destroy(): void {
    this.g.destroy();
  }
}
