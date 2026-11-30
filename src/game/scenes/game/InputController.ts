import * as Phaser from "phaser";
import { MAP_WIDTH, TILE_SIZE } from "../../constants";
import type { GameContext } from "../../GameContext";
import type { Enemy } from "../../entities/Enemy";
import { findPath, lineClear, nearestWalkable, type Pt } from "../ui/pathfind";
import { isTouchDevice } from "../../touch";
import { activateBeltSlot } from "../ui/panelHost";
import { uiState } from "../ui/uiState";
import { WorldPress } from "./worldPress";
import { ThumbStick } from "../ui/thumbStick";
import { isOffCanvas, isPageControl, isSideCard } from "../../offCanvas";

/** Distance from the destination at which click-to-move stops. */
const ARRIVE_PX = 6;
/** Half the player's body, used to keep straight lines off wall corners. */
const BODY_RADIUS = 9;
const WAYPOINT_PX = 5;
const REPATH_MS = 400;
/** A click this close to a monster's sprite targets it. */
const ENEMY_PICK_PX = 20;
/** Frames of not moving, while steering, before we give up on the click. */
const STUCK_FRAMES = 20;

/** Present once the spell lane adds a by-index cast; until then right click does nothing. */
interface CastableSpells {
  castSlot?(index: number, worldX: number, worldY: number): void;
}

/**
 * Mouse and belt-key input. GameScene calls `create()` once per floor after the camera is set up and
 * `update(delta)` every frame BEFORE `player.update`, so the movement intent set here is read the same frame.
 *
 *  - Left click or hold on the ground: walk to the pointer (hold to keep following it).
 *  - Left click or hold on a monster: walk into melee range, face it, swing (hold to keep swinging).
 *  - Touch: a tap walks or attacks as a click does, but dragging or holding a thumb on the floor brings up a joystick
 *    (`thumbStick.ts`). While it walks, a second finger on a monster in reach swings at it.
 *  - Right click: cast spell slot 1 at the pointer, if the spell controller offers `castSlot`.
 *  - Keys 5 to 8: use the belt slot.
 * Click-to-move goes round a found trap; clicking the trap's own tile is how to step on it.
 * A movement key cancels click-to-move. Clicks on the HUD, or while a panel or puzzle dialog is open, are ignored.
 */
export class InputController {
  private dest: { x: number; y: number } | null = null;
  private target: Enemy | null = null;
  private holding = false;
  private pressed = false;
  private press = new WorldPress<Phaser.Input.Pointer>();
  private stick = new ThumbStick();
  /** A second finger on a monster while the stick walks. */
  private strike = new WorldPress<Phaser.Input.Pointer>();
  private struck: Enemy | null = null;
  private suppressHold = false;
  /** The ground tile of the latest press: the one found trap a walk may step onto. */
  private clicked = "";
  private warnedTrapBlock = false;
  private path: Pt[] = [];
  private pathGoal = "";
  private pathAt = -1e9;
  private stuck = 0;
  private lastX = 0;
  private lastY = 0;
  private steering = false;
  private moveKeys: Phaser.Input.Keyboard.Key[] = [];
  private lockKeys: Phaser.Input.Keyboard.Key[] = [];
  private beltKeys: Phaser.Input.Keyboard.Key[] = [];
  private keysLocked = false;
  private world = new Phaser.Math.Vector2();

  private onPointerDown = (p: Phaser.Input.Pointer): void => {
    const blocked = this.isBlocked() || uiState.isOverUi(p.x, p.y);
    if (p.rightButtonDown()) {
      if (!blocked) this.castAt(p);
      return;
    }
    if (p.wasTouch) { this.onTouchDown(p); return; }
    if (blocked || !p.leftButtonDown()) return;
    this.press.take(p);
    this.pressed = true;
  };

  /** A finger on a monster acts at once. A finger on the floor waits to be a tap or the joystick. */
  private onTouchDown(p: Phaser.Input.Pointer): void {
    if (this.isBlocked() || uiState.isOverControl(p.x, p.y)) return;
    const { width, height } = this.ctx.scene.scale;
    const onPanel = uiState.isOverUi(p.x, p.y) || isOffCanvas(p.x, p.y, width, height) || isSideCard(p.downElement);
    this.ctx.scene.cameras.main.getWorldPoint(p.x, p.y, this.world);
    const foe = onPanel ? null : this.enemyAt(this.world.x, this.world.y);
    const role = this.stick.press(p, performance.now(), { acts: !!foe, tappable: !onPanel, aim: this.world });
    if (role === "extra") {
      if (foe) { this.strike.take(p); this.struck = foe; }
    } else if (role === "tracked" && foe) {
      this.press.take(p);
      this.pressed = true;
    }
  }

  /** A thumb in the black bar beside the game can still work the joystick. */
  private onPointerOutside = (p: Phaser.Input.Pointer): void => {
    if (p.wasTouch && !isPageControl(p.downElement)) this.onTouchDown(p);
  };

  constructor(protected ctx: GameContext) {}

  create(): void {
    const scene = this.ctx.scene;
    this.ctx.player.legacyMouseAttack = false;
    scene.input.mouse?.disableContextMenu();
    const kb = scene.input.keyboard;
    if (kb) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      // addKey returns the Key the player already made for the same code, so locking it locks theirs.
      this.moveKeys = [K.W, K.A, K.S, K.D, K.UP, K.DOWN, K.LEFT, K.RIGHT].map((c) => kb.addKey(c, true));
      this.lockKeys = [...this.moveKeys, kb.addKey(K.SPACE, true)];
      this.beltKeys = [K.FIVE, K.SIX, K.SEVEN, K.EIGHT].map((c) => kb.addKey(c, true));
    }
    scene.input.on("pointerdown", this.onPointerDown);
    scene.input.on("pointerdownoutside", this.onPointerOutside);
    scene.events.on(Phaser.Scenes.Events.PAUSE, this.dropStick);
    scene.events.on(Phaser.Scenes.Events.RESUME, this.releaseKeys);
  }

  /** A dialog has frozen the world: let go of the stick, the walk to a click and any swing still asked for. */
  halt(): void {
    this.dropStick();
    this.press.drop();
    this.pressed = false;
    this.stop();
    if (this.ctx.player) this.ctx.player.attackRequested = false;
  }

  /** A key let go while the scene was paused was never heard: start again with every key up. */
  private releaseKeys = (): void => {
    this.ctx.scene.input.keyboard?.resetKeys();
  };

  update(delta: number): void {
    void delta;
    const ctx = this.ctx;
    const player = ctx.player;
    const scene = ctx.scene;
    if (!player) return;
    this.setKeyLock(uiState.captureKeys && ctx.modalOpen !== true);

    const ptr = scene.input.activePointer;
    const blocked = this.isBlocked();
    this.updateHover(ptr, blocked || ptr.id === uiState.stickPointerId);
    if (blocked || player.stats.hp <= 0) {
      this.dropStick();
      this.pressed = false;
      this.press.drop(); // a finger still down when a dialog or a pinch ends does not start walking
      this.stop();
      return;
    }

    this.beltKeys.forEach((k, i) => {
      if (Phaser.Input.Keyboard.JustDown(k)) {
        activateBeltSlot({ player, ctx, hud: () => undefined, say: (m) => ctx.status(m) }, i);
      }
    });

    if (this.moveKeys.some((k) => k.isDown)) {
      this.dropStick();
      this.suppressHold = this.press.held;
      this.pressed = false;
      this.stop();
      return;
    }
    if (!this.press.held) this.suppressHold = false;

    const stick = this.stick.update(performance.now());
    uiState.stick = this.stick.view();
    uiState.stickPointerId = this.stick.pointerId;
    if (stick.started) { this.press.drop(); this.pressed = false; this.stop(); }
    if (stick.engaged) {
      player.moveIntent = stick.dir;
      this.swingAtStruck();
      return;
    }
    if (stick.ended) player.moveIntent = null;
    this.struck = null;
    for (const tap of stick.taps) this.walkToTap(tap.x, tap.y);

    // Not the active pointer: that is whatever was touched last, the pad included.
    const aim = this.press.pointer;
    const held = this.press.held && !!aim?.leftButtonDown() && !this.suppressHold;
    const fresh = this.pressed;
    this.pressed = false;
    this.holding = held;
    if (aim && (fresh || held)) {
      scene.cameras.main.getWorldPoint(aim.x, aim.y, this.world);
      const foe = this.enemyAt(this.world.x, this.world.y);
      if (foe) { this.target = foe; this.dest = null; }
      else { this.target = null; this.dest = { x: this.world.x, y: this.world.y }; }
      if (fresh) {
        this.clicked = foe ? "" : `${Math.floor(this.world.x / TILE_SIZE)},${Math.floor(this.world.y / TILE_SIZE)}`;
        this.warnedTrapBlock = false;
      }
    }

    if (this.target) {
      const t = this.target;
      if (!t.active || t.hp <= 0) { this.stop(); return; }
      if (this.inMelee(t)) {
        player.moveIntent = null;
        this.steering = false;
        player.attackRequested = true;
        if (!this.holding) this.target = null; // a single click swings once on arrival
        return;
      }
      this.walkTo(t.x, t.y);
    } else if (this.dest) {
      if (Math.hypot(this.dest.x - player.x, this.dest.y - player.y) <= ARRIVE_PX) { this.stop(); return; }
      this.walkTo(this.dest.x, this.dest.y);
    } else {
      this.steering = false;
    }
    this.checkStuck();
  }

  destroy(): void {
    this.ctx.scene.input.off("pointerdown", this.onPointerDown);
    this.ctx.scene.input.off("pointerdownoutside", this.onPointerOutside);
    this.ctx.scene.events.off(Phaser.Scenes.Events.PAUSE, this.dropStick);
    this.ctx.scene.events.off(Phaser.Scenes.Events.RESUME, this.releaseKeys);
    this.dropStick();
    this.press.drop();
    this.setKeyLock(false);
    uiState.hover = null;
    if (this.ctx.player) this.ctx.player.moveIntent = null;
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  private isBlocked(): boolean {
    return uiState.isBlocking() || uiState.pinching || this.ctx.modalOpen === true;
  }

  private dropStick = (): void => {
    this.stick.reset();
    this.strike.drop();
    this.struck = null;
    uiState.stick = null;
    uiState.stickPointerId = null;
    if (this.ctx.player) this.ctx.player.moveIntent = null;
  };

  /** A finished tap on the floor: walk there, the same as a click. */
  private walkToTap(x: number, y: number): void {
    this.target = null;
    this.dest = { x, y };
    this.clicked = `${Math.floor(x / TILE_SIZE)},${Math.floor(y / TILE_SIZE)}`;
    this.warnedTrapBlock = false;
  }

  /** Swing at the monster under the second finger when it is in reach; holding keeps swinging. */
  private swingAtStruck(): void {
    const foe = this.struck;
    if (!foe) return;
    if (!foe.active || foe.hp <= 0) { this.struck = null; return; }
    if (this.inMelee(foe)) this.ctx.player.attackRequested = true;
    if (!this.strike.held) this.struck = null;
  }

  /** Cancel any click-to-move or chase and stop walking. */
  private stop(): void {
    this.dest = null;
    this.target = null;
    this.holding = false;
    this.path = [];
    this.pathGoal = "";
    this.steering = false;
    this.stuck = 0;
    if (this.ctx.player) this.ctx.player.moveIntent = null;
  }

  /** Movement keys and Space are disabled while the inventory or spellbook has the keyboard. */
  private setKeyLock(lock: boolean): void {
    if (lock === this.keysLocked) return;
    this.keysLocked = lock;
    for (const k of this.lockKeys) {
      k.enabled = !lock;
      if (lock) k.reset();
    }
  }

  private enemyAt(wx: number, wy: number): Enemy | null {
    const fog = this.ctx.map?.fogSeen;
    let best: Enemy | null = null;
    let bestD = Infinity;
    for (const e of this.ctx.enemies) {
      if (!e.active || !e.visible || e.hp <= 0) continue;
      if (fog && fog.length > 0) {
        const tx = Math.floor(e.x / TILE_SIZE);
        const ty = Math.floor(e.y / TILE_SIZE);
        if (!fog[ty * MAP_WIDTH + tx]) continue;
      }
      const d = Math.hypot(e.x - wx, e.y - wy);
      // A large body is picked anywhere on its square, not just inside a circle around its centre.
      const onBody = e.displayWidth >= 48
        ? Math.abs(e.x - wx) <= e.displayWidth / 2 && Math.abs(e.y - wy) <= e.displayHeight / 2
        : d <= Math.max(ENEMY_PICK_PX, e.displayWidth / 2);
      if (onBody && d < bestD) { best = e; bestD = d; }
    }
    return best;
  }

  private updateHover(ptr: Phaser.Input.Pointer, blocked: boolean): void {
    if (blocked || uiState.isOverUi(ptr.x, ptr.y)) { uiState.hover = null; return; }
    this.ctx.scene.cameras.main.getWorldPoint(ptr.x, ptr.y, this.world);
    const e = this.enemyAt(this.world.x, this.world.y);
    if (!e) { uiState.hover = null; return; }
    const name = e.typeKey.split("_").map((w) => w[0] + w.slice(1).toLowerCase()).join(" ");
    uiState.hover = { name: e.isElite ? `Elite ${name}` : name, hp: e.hp, maxHp: e.maxHp };
  }

  /** Face the monster the way the swing box will be aimed, and test whether that box reaches it. */
  private inMelee(t: Enemy): boolean {
    const p = this.ctx.player;
    const step = Math.PI / 4;
    const oct = Math.round(Math.atan2(t.y - p.y, t.x - p.x) / step);
    const prev = p.stats.facing;
    p.stats.facing = { x: Math.round(Math.cos(oct * step)), y: Math.round(Math.sin(oct * step)) };
    const hit = Phaser.Geom.Intersects.RectangleToRectangle(p.getAttackBox(), t.getBounds());
    if (!hit) p.stats.facing = prev;
    return hit;
  }

  private steer(x: number, y: number): void {
    const p = this.ctx.player;
    const dx = x - p.x;
    const dy = y - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) { p.moveIntent = null; this.steering = false; return; }
    p.moveIntent = { x: dx / len, y: dy / len };
    this.steering = true;
  }

  /** Walk toward a world point: straight when clear, otherwise along a tile path. */
  private walkTo(px: number, py: number): void {
    const ctx = this.ctx;
    const p = ctx.player;
    const floor = (tx: number, ty: number): boolean => ctx.isWalkable(tx, ty);
    const walk = (tx: number, ty: number): boolean => {
      const k = `${tx},${ty}`;
      return floor(tx, ty) && (k === this.clicked || !ctx.traps.detectedTraps.has(k));
    };
    if (lineClear(p.x, p.y, px, py, TILE_SIZE, walk, BODY_RADIUS)) {
      this.path = [];
      this.pathGoal = "";
      this.steer(px, py);
      return;
    }
    const goal = nearestWalkable({ tx: Math.floor(px / TILE_SIZE), ty: Math.floor(py / TILE_SIZE) }, walk, 3);
    if (!goal) { this.stop(); return; }
    const key = `${goal.tx},${goal.ty}`;
    const now = ctx.scene.time.now;
    const stale = this.path.some((w) => !walk(w.tx, w.ty)); // a trap found since the path was laid
    if (key !== this.pathGoal || stale || (this.target && now - this.pathAt > REPATH_MS)) {
      const start = { tx: Math.floor(p.x / TILE_SIZE), ty: Math.floor(p.y / TILE_SIZE) };
      const found = findPath(start, goal, walk);
      if (!found) {
        if (!this.warnedTrapBlock && findPath(start, goal, floor)) {
          this.warnedTrapBlock = true;
          ctx.status(`A trap is in the way. ${isTouchDevice() ? "Tap" : "Click"} the red mark to step on it.`);
        }
        this.stop();
        return;
      }
      this.path = found;
      this.pathGoal = key;
      this.pathAt = now;
    }
    while (this.path.length > 0) {
      const wp = this.path[0];
      if (Math.hypot(wp.tx * TILE_SIZE + TILE_SIZE / 2 - p.x, wp.ty * TILE_SIZE + TILE_SIZE / 2 - p.y) > WAYPOINT_PX) break;
      this.path.shift();
    }
    const next = this.path[0];
    if (next) this.steer(next.tx * TILE_SIZE + TILE_SIZE / 2, next.ty * TILE_SIZE + TILE_SIZE / 2);
    else this.steer(px, py);
  }

  /** Give up when we are steering but the body is not going anywhere (a wall, a crowd). */
  private checkStuck(): void {
    const p = this.ctx.player;
    if (!this.steering) { this.stuck = 0; }
    else if (Math.hypot(p.x - this.lastX, p.y - this.lastY) < 0.15) {
      if (++this.stuck > STUCK_FRAMES) this.stop();
    } else this.stuck = 0;
    this.lastX = p.x;
    this.lastY = p.y;
  }

  private castAt(p: Phaser.Input.Pointer): void {
    const spells = this.ctx.spells as unknown as CastableSpells;
    if (!spells.castSlot) return;
    this.ctx.scene.cameras.main.getWorldPoint(p.x, p.y, this.world);
    spells.castSlot(0, this.world.x, this.world.y);
  }
}
