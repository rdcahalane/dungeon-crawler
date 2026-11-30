/**
 * Zoom for a world scene (the dungeon and the tavern). The main camera zooms the world. Everything pinned to the
 * screen (`scrollFactor` 0: dialogs, cards, banners) is drawn by a second camera that never zooms, so a popup keeps
 * its size and place whatever the zoom.
 */
import * as Phaser from "phaser";
import { isTouchDevice } from "../touch";
import { uiState } from "../scenes/ui/uiState";
import { isPageControl } from "../offCanvas";
import { PinchTracker, clampZoom, defaultZoom, readZoom, writeZoom, type Finger } from "./zoom";

/** Set the world zoom, remember it, and tell the HUD. */
export function applyZoom(scene: Phaser.Scene, zoom: number): void {
  const z = clampZoom(zoom);
  scene.cameras.main.setZoom(z);
  writeZoom(z);
  scene.events.emit("hud:zoom", z);
}

export function attachZoomView(scene: Phaser.Scene, opts: { isBlocked: () => boolean; onPinch?: () => void }): void {
  const main = scene.cameras.main;
  main.setZoom(readZoom() ?? defaultZoom(isTouchDevice(), scene.scale.displaySize.width / scene.scale.width));
  const ui = scene.cameras.add(0, 0, scene.scale.width, scene.scale.height, false, "ui");

  // Each object is drawn by exactly one camera. Sorted just before drawing, so a new popup is right from its first frame.
  const sort = (): void => {
    for (const child of scene.children.list) {
      const o = child as Phaser.GameObjects.GameObject & { scrollFactorX?: number };
      const pinned = o.scrollFactorX === 0;
      const skip = pinned ? main.id : ui.id;
      const draw = pinned ? ui.id : main.id;
      o.cameraFilter = (o.cameraFilter | skip) & ~draw;
    }
  };

  const pinch = new PinchTracker();
  const watch = (): void => {
    const fingers: Finger[] = [];
    if (!opts.isBlocked()) {
      for (const p of scene.input.manager.pointers) {
        // A thumb on the pad or the hotbar is playing, not pinching.
        // Nor is the thumb that is walking with the stick.
        // Nor one on a button beside the game (the attack stick).
        if (p.isDown && p.wasTouch && p.id !== uiState.stickPointerId && !uiState.isOverUi(p.downX, p.downY)
          && !isPageControl(p.downElement)) {
          fingers.push({ id: p.id, x: p.x, y: p.y });
        }
      }
    }
    const was = pinch.active;
    const next = pinch.update(fingers, main.zoom);
    uiState.pinching = pinch.active;
    if (pinch.active && !was) opts.onPinch?.();
    if (next !== null) applyZoom(scene, next);
  };

  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, sort);
  scene.events.on(Phaser.Scenes.Events.PRE_UPDATE, watch);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.PRE_RENDER, sort);
    scene.events.off(Phaser.Scenes.Events.PRE_UPDATE, watch);
    uiState.pinching = false;
  });
}
