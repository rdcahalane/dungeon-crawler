import * as Phaser from "phaser";
import { isTouchDevice } from "../touch";
import type { PlayerStats, CharCreationData, Player } from "../entities/Player";
import {
  TILE, MAP_WIDTH, MAP_HEIGHT, TILE_SIZE, SPELLS, getFloorThemeIdx,
} from "../constants";
import { generateDungeon, DungeonData } from "../systems/DungeonGenerator";
import { buildTombFloor } from "../world/stamp";
import { TOMB_FLOOR } from "../constants";
import type { Enemy } from "../entities/Enemy";
import { GameEventBus } from "../GameEvents";
import type { GameContext, RelicKey } from "../GameContext";
import { MapController } from "./game/MapController";
import { CombatController } from "./game/CombatController";
import { TrapController } from "./game/TrapController";
import { LootController } from "./game/LootController";
import { RoomEventController } from "./game/RoomEventController";
import { FloorController } from "./game/FloorController";
import { onPageHide } from "../systems/pageHide";
import { resume } from "../systems/resume";
import { SpellInputController } from "./game/SpellInputController";
import { FloatingTextController } from "./game/FloatingText";
import { MechanismController } from "./game/MechanismController";
import { InputController } from "./game/InputController";
import { WanderController } from "./game/WanderController";
import { WaterController } from "./game/WaterController";
import { PartyController } from "./game/PartyController";
import { NarratorController } from "./game/NarratorController";
import { buildHudExtras } from "./game/AdndHud";
import { dialogOpen } from "./ui/worldHold";
import { hudLog } from "./ui/messageLog";

interface GameSceneInit {
  floor?: number;
  charData?: CharCreationData;
  persistedStats?: PlayerStats;
  saveSlot?: number;
  specialRoomTags?: string[];
  /** After a page refresh: the tile the player was standing on. */
  resumeAt?: { tx: number; ty: number };
}

interface Disposable { destroy(): void }

/**
 * Thin orchestrator. The behavior lives in controllers under `./game/`; this class builds the
 * `GameContext`, constructs the controllers in `create()`, and calls them from `update()` in the
 * same order the old monolith ran things. See `src/game/GameContext.ts` and `src/game/GameEvents.ts`.
 */
export class GameScene extends Phaser.Scene {
  private ctx!: GameContext;
  private controllers: Disposable[] = [];
  private currentFloor = 1;
  private saveSlot = 1;
  private persist: GameContext["persist"] = GameScene.emptyPersist();
  private initData: GameSceneInit = {};
  private readonly bus = new GameEventBus();
  /** True while a dialog drawn in this scene holds the world still. */
  private held = false;

  constructor() {
    super({ key: "GameScene" });
  }

  /**
   * The typed gameplay event bus (`player_hit`, `gold`, `floor_enter`, ...). One bus for the life of
   * this scene object; it is NOT cleared when a floor change restarts the scene, so unsubscribe (or use
   * `bus.scope()` and `dispose()` it in a controller's `destroy()`). See `GameEvents.ts` for the events.
   */
  get gameEvents(): GameEventBus {
    return this.bus;
  }

  /** Alias of `gameEvents` for code that already has `scene.events` (Phaser's own emitter) in mind. */
  get events2(): GameEventBus {
    return this.bus;
  }

  /** The current floor's context (undefined before the first `create()`). */
  get gameContext(): GameContext | undefined {
    return this.ctx;
  }

  private static emptyPersist(): GameContext["persist"] {
    return {
      deadEnemyIndices: new Set<number>(),
      triggeredTrapKeys: new Set<string>(),
      openedChestKeys: new Set<string>(),
      pickedItemKeys: new Set<string>(),
      revealedDoorKeys: new Set<string>(),
    };
  }

  init(data: GameSceneInit) {
    // The scene object is reused across floors: drop the previous floor's dialogs and transient state.
    this.disposeControllers();
    this.currentFloor = data?.floor ?? 1;
    this.saveSlot = data?.saveSlot ?? data?.persistedStats?.saveSlot ?? 1;
    this.initData = data ?? {};

    // Load per-floor persistent state if available
    const sf = data?.persistedStats?.savedDungeons?.[this.currentFloor];
    if (sf) {
      this.persist = {
        deadEnemyIndices: new Set(sf.deadEnemyIndices),
        triggeredTrapKeys: new Set(sf.triggeredTrapKeys),
        openedChestKeys: new Set(sf.openedChestKeys),
        pickedItemKeys: new Set(sf.pickedItemKeys),
        revealedDoorKeys: new Set(sf.revealedDoorKeys),
        mechStateJson: sf.mechStateJson,
        foundTrapKeys: sf.foundTrapKeys,
        sights: sf.sights,
        groundItems: sf.groundItems,
      };
    } else {
      this.persist = GameScene.emptyPersist();
    }
  }

  create() {
    this.holdWorld(false); // the scene object is reused: never start a floor held
    const sf = this.initData.persistedStats?.savedDungeons?.[this.currentFloor];
    if (this.initData.persistedStats) {
      this.initData.persistedStats.runDeepestFloor = Math.max(this.initData.persistedStats.runDeepestFloor ?? 0, this.currentFloor);
    }

    let dungeon: DungeonData;
    let baseDungeon: DungeonData;
    if (sf) {
      // Restore saved dungeon layout
      baseDungeon = sf.dungeonData;
      // Deep copy the base dungeon as our working copy, then apply saved changes
      dungeon = JSON.parse(JSON.stringify(sf.dungeonData)) as DungeonData;
      // Apply triggered traps → they become passable floor
      for (const key of this.persist.triggeredTrapKeys) {
        const [tx, ty] = key.split(',').map(Number);
        if (dungeon.tiles[ty]?.[tx] !== undefined) {
          (dungeon.tiles[ty] as number[])[tx] = TILE.FLOOR;
        }
      }
      // Apply revealed secret doors → become passable floor
      for (const key of this.persist.revealedDoorKeys) {
        const [tx, ty] = key.split(',').map(Number);
        if (dungeon.tiles[ty]?.[tx] !== undefined) {
          (dungeon.tiles[ty] as number[])[tx] = TILE.FLOOR;
        }
      }
    } else {
      // Generate a fresh dungeon for this floor
      dungeon = this.currentFloor >= TOMB_FLOOR ? buildTombFloor() : generateDungeon(this.currentFloor, this.initData.specialRoomTags, this.initData.persistedStats?.level ?? 1);
      // Store the original as base BEFORE any runtime modifications
      baseDungeon = JSON.parse(JSON.stringify(dungeon)) as DungeonData;
    }

    this.physics.world.setBounds(0, 0, MAP_WIDTH * TILE_SIZE, MAP_HEIGHT * TILE_SIZE);

    const ctx = this.buildContext(dungeon, baseDungeon);
    this.ctx = ctx;
    const offPageHide = onPageHide(() => this.ctx?.floor?.saveOnPageHide());
    const onSaveNow = () => { void this.ctx?.floor?.saveNow().then((ok) => hudLog.push(ok ? "Game saved." : "Could not save.")); };
    window.addEventListener("dc:save-now", onSaveNow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { offPageHide(); window.removeEventListener("dc:save-now", onSaveNow); resume.clear(); this.disposeControllers(); });

    ctx.map.buildTilemap();
    ctx.mech.create();
    ctx.combat.spawnPlayer(this.initData.charData, this.initData.persistedStats);
    const back = this.initData.resumeAt;
    if (back && ctx.isWalkable(back.tx, back.ty)) {
      ctx.player.setPosition(back.tx * TILE_SIZE + TILE_SIZE / 2, back.ty * TILE_SIZE + TILE_SIZE / 2);
    }
    ctx.map.spawnTorchGlow();
    ctx.combat.spawnEnemies();
    ctx.party.create(); // hirelings come down the stairs with the player
    ctx.loot.spawnItems();
    ctx.loot.spawnChests();
    ctx.map.initFog();
    ctx.map.setupCamera();
    ctx.input.create();
    ctx.spells.create();
    ctx.narrator.create();

    if (!this.scene.isActive("HUDScene")) {
      this.scene.launch("HUDScene");
    }
    // Back from a refresh: the HUD opens the pause menu, so nothing moves until the player is ready.
    if (this.initData.resumeAt) this.registry.set("pauseOnArrival", true);
    this.emitHUD();
    this.bus.emit('floor_enter', { floor: this.currentFloor, theme: getFloorThemeIdx(this.currentFloor) });
    this.showFirstFloorHint(ctx);
    const layoutLine = dungeon.layout === 'caverns'
      ? 'Natural caverns: no hand cut these passages.'
      : dungeon.layout === 'ruins'
        ? 'Fallen ruins: the old walls have given way in places.'
        : dungeon.layout === 'mine'
          ? 'Old mine workings: timber props, and shafts that go nowhere.'
          : dungeon.layout === 'crypt'
            ? 'A flooded crypt: the dead lie in their niches, and the water has come in.'
            : dungeon.layout === 'temple'
              ? 'A sunken temple: wide halls, and the lower ones half drowned.'
              : null;
    if (layoutLine) this.time.delayedCall(600, () => ctx.status(layoutLine));
  }

  /** Floor 1, once per character: say how the careful verbs work. Delayed so the HUD has attached to the log. */
  private showFirstFloorHint(ctx: GameContext) {
    if (this.currentFloor !== 1) return;
    const stats = ctx.player.stats;
    if (stats.seenHints?.includes('verbs')) return;
    stats.seenHints = [...(stats.seenHints ?? []), 'verbs'];
    this.time.delayedCall(900, () => ctx.status(isTouchDevice() ? 'POLE probes ahead. SEARCH finds hidden things. LISTEN at doors.' : 'P: probe ahead with your pole. G: search. L: listen.'));
  }

  /** Builds this floor's context and all controllers. Fields not known yet (player, groups) are filled by the controllers. */
  private buildContext(dungeon: DungeonData, baseDungeon: DungeonData): GameContext {
    const ctx = {
      scene: this,
      bus: this.bus,
      dungeon,
      baseDungeon,
      enemies: [] as Enemy[],
      currentFloor: this.currentFloor,
      saveSlot: this.saveSlot,
      persist: this.persist,
      run: {
        kills: 0,
        killStreak: 0,
        killStreakTimer: 0,
        floorObjectiveProgress: 0,
        floorObjectiveComplete: false,
      },
      floatText: (x: number, y: number, text: string, color: number, size?: number) =>
        ctx.text.spawn(x, y, text, color, size),
      status: (msg: string) => {
        this.events.emit("hud:status", msg);
        this.bus.emit('status', { text: msg });
      },
      emitHUD: () => this.emitHUD(),
      isWalkable: (tx: number, ty: number) => {
        if (tx < 0 || ty < 0 || tx >= MAP_WIDTH || ty >= MAP_HEIGHT) return false;
        const t = ctx.dungeon.tiles[ty]?.[tx];
        if (t === undefined || t === TILE.WALL || t === TILE.SECRET_DOOR) return false;
        return !ctx.mech.isBlocked(tx, ty);
      },
      addGold: (amount: number) => {
        if (amount <= 0) return;
        // A living man-at-arms keeps a third of what is found.
        const kept = ctx.party?.takeShare(amount) ?? 0;
        const yours = amount - kept;
        ctx.player.stats.gold += yours;
        ctx.player.stats.runGoldEarned = (ctx.player.stats.runGoldEarned ?? 0) + yours;
        this.bus.emit('gold', { amount: yours });
      },
      hasRelic: (key: RelicKey) => ctx.player.stats.relics?.includes(key) ?? false,
    } as unknown as GameContext;

    ctx.text = new FloatingTextController(ctx);
    ctx.map = new MapController(ctx);
    ctx.mech = new MechanismController(ctx);
    ctx.traps = new TrapController(ctx);
    ctx.combat = new CombatController(ctx);
    ctx.loot = new LootController(ctx);
    ctx.rooms = new RoomEventController(ctx);
    ctx.floor = new FloorController(ctx);
    ctx.spells = new SpellInputController(ctx);
    ctx.input = new InputController(ctx);
    ctx.wander = new WanderController(ctx);
    ctx.water = new WaterController(ctx);
    ctx.party = new PartyController(ctx);
    ctx.narrator = new NarratorController(ctx);
    this.controllers = [
      ctx.text, ctx.map, ctx.mech, ctx.traps, ctx.combat, ctx.loot, ctx.rooms, ctx.floor, ctx.spells, ctx.input,
      ctx.wander, ctx.water, ctx.party, ctx.narrator,
    ];
    return ctx;
  }

  private disposeControllers() {
    for (const c of this.controllers) c.destroy();
    this.controllers = [];
  }

  // ── HUD ───────────────────────────────────────────────────────────────────

  emitHUD() {
    const ctx = this.ctx;
    if (!ctx?.player) return;
    const s = ctx.player.stats;
    const spellHotkeyMap = ctx.spells.spellHotkeyMap;
    this.events.emit("hud:update", {
      // B2: first-edition numbers (spellSlots, thac0, ac, saves, torchSeconds, title, gold), see AdndHud.ts.
      ...buildHudExtras(s, ctx.player.inventory, ctx.player.spellbook),
      hp: s.hp, maxHp: s.maxHp,
      attack: s.attack, defense: s.defense,
      level: s.level, xp: s.xp, xpToNext: s.xpToNext,
      floor: ctx.currentFloor, kills: ctx.run.kills,
      mana: s.mana, maxMana: s.maxMana,
      classKey: s.classKey,
      name: s.name,
      effects: s.effects,
      spellKeys: spellHotkeyMap,
      spellCooldowns: spellHotkeyMap.map(k => ctx.spells.spellSystem?.getRemainingCooldown(k) ?? 0),
      spellManaCosts: spellHotkeyMap.map(k => SPELLS[k]?.manaCost ?? 0),
      potions: s.potions,
      manaPotions: s.manaPotions,
      gold: s.gold,
      floorObjective: ctx.dungeon.floorObjective
        ? {
            title: ctx.dungeon.floorObjective.title,
            detail: ctx.dungeon.floorObjective.detail,
            progress: ctx.run.floorObjectiveProgress,
            target: ctx.dungeon.floorObjective.targetCount,
            complete: ctx.run.floorObjectiveComplete,
          }
        : undefined,
      activeQuests: s.activeQuests,
      completedQuests: s.completedQuests,
      inventory: s.inventory,
      equippedWeaponLabel: s.equippedWeaponLabel,
      equippedArmorLabel: s.equippedArmorLabel,
    });
  }

  // ── Update loop ───────────────────────────────────────────────────────────

  /**
   * Freeze or free the world under an in-scene dialog: bodies, timers and tweens. The scene itself keeps running,
   * because the dialog needs its taps and keys (the HUD's own panels pause the whole scene instead).
   */
  private holdWorld(on: boolean) {
    // Asked again every held frame: a hit freeze that ends under the dialog would otherwise start the bodies moving.
    if (on && !this.physics.world.isPaused) this.physics.world.pause();
    if (on === this.held) return;
    this.held = on;
    this.time.paused = on;
    if (on) {
      this.tweens.pauseAll();
      this.ctx.input.halt();
    } else {
      this.physics.world.resume();
      this.tweens.resumeAll();
    }
  }

  update(_time: number, delta: number) {
    const ctx = this.ctx;
    const player: Player | undefined = ctx?.player;
    if (!player) return;
    // A hero who died paying a shrine's price must not leave the death sequence frozen.
    const dead = player.stats.hp <= 0;
    this.holdWorld(!dead && dialogOpen(ctx));
    if (dead || this.held) return;

    ctx.input.update(delta); // placeholder: runs before the player so it can set movement intent
    player.update(delta);
    ctx.combat.tickKillStreak(delta);
    ctx.rooms.updateRoomChallenge(delta);

    const curTx = Math.floor(player.x / TILE_SIZE);
    const curTy = Math.floor(player.y / TILE_SIZE);

    // Torch glow flicker + fog of war
    ctx.map.update(curTx, curTy);

    // Mechanisms (placeholder until the mechanism lane fills it in)
    ctx.mech.update(delta, curTx, curTy);

    // Trap detection (passive + G key), disarm, triggering, secret door hover
    ctx.traps.update(curTx, curTy);

    // Turn undead
    player.tryTurnUndead();

    // Spells
    ctx.spells.update();

    // Attack
    ctx.combat.updatePlayerAttack();

    // Enemy update, enemy bolts
    ctx.combat.updateEnemies(delta);
    ctx.combat.updateEnemyProjectiles(delta);

    // Shallows: who is wading (speed applies next frame), splashes, noise
    ctx.water.update(delta, curTx, curTy);

    // Game-turn clock: wandering monsters
    ctx.wander.update(delta);
    // Hirelings: follow, fight, morale. After the monsters, so a monster that can reach the player strikes him first.
    ctx.party.update(delta);

    // Chests, floor items, potions
    ctx.loot.update();

    // Room events, special rooms, stairs
    ctx.rooms.update(curTx, curTy);
    ctx.floor.update();

    ctx.narrator.update(delta);
    ctx.text.update(delta);
    ctx.spells.tick(delta);

    this.emitHUD();
  }
}
