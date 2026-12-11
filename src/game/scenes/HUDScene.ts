import * as Phaser from "phaser";
import { applyZoom } from "../view/zoomView";
import { ZOOM_STEP } from "../view/zoom";
import { SPELLS } from "../constants";
import type { SpellKey, StatusEffect } from "../constants";
import type { Quest, InventoryItem } from "../systems/QuestSystem";
import type { Player } from "../entities/Player";
import type { GameContext } from "../GameContext";
import type { GameEventBus } from "../GameEvents";
import { registerRetroFont } from "../gfx/font";
import { EffectIcons, FloorPanel, HpOrb, IdentityPanel, MessageLogView, TargetBar, TorchGold } from "./ui/HudWidgets";
import { HotbarView } from "./ui/HotbarView";
import { InventoryPanel } from "./ui/InventoryPanel";
import { SpellbookPanel } from "./ui/SpellbookPanel";
import { QuestPanel } from "./ui/QuestPanel";
import { ShopPanel } from "./ui/ShopPanel";
import { InnkeeperPanel } from "./ui/InnkeeperPanel";
import type { TavernHost } from "./ui/tavernHost";
import { Minimap } from "./ui/Minimap";
import { MenuPanel } from "./ui/MenuPanel";
import { HelpPanel } from "./ui/HelpPanel";
import { TouchPad, type PadState } from "./ui/TouchPad";
import { StickView } from "./ui/StickView";
import { SideAttack } from "./ui/SideAttack";
import { dungeonActVerb } from "./ui/touchPadLayout";
import { panelHold, type Panel } from "./ui/worldHold";
import { isTouchDevice } from "../touch";
import { buildHotbar, isCasterClass, legacySpellSlots, type SpellSlotInfo } from "./ui/hotbar";
import { hudLog } from "./ui/messageLog";
import { buildSheet, heldLightSeconds } from "./ui/charSheet";
import { activateBeltSlot, type PanelHost } from "./ui/panelHost";
import { UI, drawBox, label, setLabel } from "./ui/theme";
import { uiState } from "./ui/uiState";
import { Sfx } from "../audio/Sfx";
import { narrator } from "../audio/Narrator";
import { notifySoundChanged, onSoundChanged, toggleAllSound } from "../audio/soundSettings";

export interface HUDData {
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  level: number;
  xp: number;
  xpToNext: number;
  floor: number;
  kills: number;
  /** Mana is gone from the game; old payloads still carry it and the HUD ignores it. */
  mana?: number;
  maxMana?: number;
  classKey: string;
  name?: string;
  effects: StatusEffect[];
  spellKeys?: SpellKey[];
  spellCooldowns?: number[];
  spellManaCosts?: number[];
  potions?: number;
  manaPotions?: number;
  gold?: number;
  activeQuests?: Quest[];
  completedQuests?: Quest[];
  inventory?: InventoryItem[];
  equippedWeaponLabel?: string;
  equippedArmorLabel?: string;
  floorObjective?: {
    title: string;
    detail: string;
    progress: number;
    target: number;
    complete: boolean;
  };
  /** Memorized spells in hotbar order (keys 1 to 4). */
  spellSlots?: { key: string; name: string; level: number; remaining: number; max: number }[];
  /** First-edition numbers: THAC0, and AC where lower is better. */
  thac0?: number;
  ac?: number;
  saves?: Record<'death' | 'petrify' | 'wands' | 'breath' | 'spells', number>;
  /** Seconds of light left in the held torch. */
  torchSeconds?: number;
  /** Level title, for example "Veteran". */
  title?: string;
}

/** The two scenes that feed the HUD, read through the members we need and nothing else. */
interface GameSceneLike extends Phaser.Scene { gameContext?: GameContext; gameEvents?: GameEventBus }
interface TavernSceneLike extends Phaser.Scene { player?: Player; actVerb?: () => string | null }

const PANELS: Panel[] = ["inventory", "spellbook", "quest", "shop", "inn", "menu", "help"];

export class HUDScene extends Phaser.Scene {
  /** True while a HUD panel is open (or just closed): the game ignores clicks then. */
  static get uiBlocking(): boolean { return uiState.isBlocking(); }

  private orb!: HpOrb;
  private identity!: IdentityPanel;
  private floorPanel!: FloorPanel;
  private torch!: TorchGold;
  private target!: TargetBar;
  private effects!: EffectIcons;
  private logView!: MessageLogView;
  private hotbar!: HotbarView;
  private minimap!: Minimap;
  private zoomLabel!: Phaser.GameObjects.BitmapText;
  private inv?: InventoryPanel;
  private book?: SpellbookPanel;
  private quest?: QuestPanel;
  private shop?: ShopPanel;
  private innkeeper?: InnkeeperPanel;
  private menu?: MenuPanel;
  private help?: HelpPanel;
  /** True while an open panel holds the dungeon still. */
  private pausedGame = false;
  /** True while the menu or its help page also holds every sound. */
  private hushed = false;
  private pad?: TouchPad;
  private stickView?: StickView;
  /** ATTACK beside the game, on screens with room for it. */
  private sideAttack?: SideAttack;
  private sideFits = false;
  private touch = false;
  private last?: HUDData;
  private cleanups: Array<() => void> = [];

  constructor() {
    super({ key: "HUDScene" });
  }

  create() {
    uiState.reset();
    registerRetroFont(this);
    this.last = undefined;
    this.inv = this.book = this.quest = this.shop = this.innkeeper = this.menu = this.help = undefined;
    this.pausedGame = this.hushed = false;
    this.pad = undefined;
    this.sideAttack = undefined;
    this.sideFits = false;
    this.touch = isTouchDevice();
    // Mouse plus one pointer is all Phaser tracks by default. A held ATTACK finger and a walking finger need three.
    if (this.touch) this.input.addPointer(2);

    this.orb = new HpOrb(this);
    this.identity = new IdentityPanel(this);
    this.floorPanel = new FloorPanel(this);
    this.torch = new TorchGold(this);
    this.target = new TargetBar(this);
    this.effects = new EffectIcons(this, 12, 430);
    this.logView = new MessageLogView(this, 8, 478);
    this.hotbar = new HotbarView(this, (i) => this.useBelt(i), (i) => this.useSpell(i));
    this.minimap = new Minimap(this);
    this.buildButtons();
    if (this.touch) {
      this.pad = new TouchPad(this, () => this.padState(), () => this.toggle("menu"));
      const icon = this.textures.exists("item_sword") ? this.textures.getBase64("item_sword") : undefined;
      this.sideAttack = new SideAttack(this.game.canvas, icon);
      this.cleanups.push(() => globalThis.document?.body.classList.remove("dc-covered"));
    }
    this.stickView = new StickView(this);

    // I, B, M, Q and Esc ride a raw window listener, not the Phaser key plugin: that is how the mechanism lane reads keys,
    // it needs no focus on the canvas and it cannot be switched off by another scene's dialog.
    window.addEventListener("keydown", this.onKeyDown);
    this.cleanups.push(() => window.removeEventListener("keydown", this.onKeyDown));

    this.attachToGameScene();
    // The web page moves its account button out from under the left thumb while a game is on (globals.css).
    globalThis.document?.body.classList.add("dc-playing");
    this.cleanups.push(() => globalThis.document?.body.classList.remove("dc-playing"));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
  }

  // ── Wiring ─────────────────────────────────────────────────────────────────

  private gameScene(): GameSceneLike | undefined {
    return this.scene.get("GameScene") as GameSceneLike | undefined;
  }

  /** The world the player is looking at: the tavern or the dungeon, running or paused behind a panel. */
  private worldScene(): Phaser.Scene | undefined {
    return ["TavernScene", "GameScene"]
      .map((key) => this.scene.get(key))
      .find((s) => !!s && (s.sys.isActive() || s.sys.isPaused()));
  }

  /** The dungeon's context, running or paused: a pause menu row resumes it and opens a panel before the resume lands. */
  private ctx(): GameContext | undefined {
    const up = this.scene.isActive("GameScene") || this.scene.isPaused("GameScene");
    return up ? this.gameScene()?.gameContext : undefined;
  }

  private player(): Player | undefined {
    const ctx = this.ctx();
    if (ctx?.player) return ctx.player;
    if (this.scene.isActive("TavernScene")) return (this.scene.get("TavernScene") as TavernSceneLike).player;
    return undefined;
  }

  private attachToGameScene() {
    const onUpdate = (d: HUDData) => this.onUpdate(d);
    const onStatus = (m: string) => hudLog.push(m);
    const onZoom = (z: number) => setLabel(this.zoomLabel, `${Math.round(z * 100)}%`);
    for (const key of ["GameScene", "TavernScene"]) {
      const scene = this.scene.get(key);
      if (!scene) continue;
      const restart = () => this.scene.restart();
      scene.events.on("hud:update", onUpdate);
      scene.events.on("hud:status", onStatus);
      scene.events.on("hud:zoom", onZoom);
      scene.events.once("shutdown", restart);
      this.cleanups.push(() => {
        scene.events.off("hud:update", onUpdate);
        scene.events.off("hud:status", onStatus);
        scene.events.off("hud:zoom", onZoom);
        scene.events.off("shutdown", restart);
      });
    }
    const bus = this.gameScene()?.gameEvents;
    if (bus) this.cleanups.push(bus.on("status", ({ text }) => hudLog.push(text)));
  }

  private teardown() {
    this.closeAll();
    for (const c of this.cleanups) c();
    this.cleanups = [];
    this.inv?.destroy();
    this.book?.destroy();
    this.shop?.destroy();
    this.innkeeper?.destroy();
    this.minimap.destroy();
    this.hotbar.destroy();
    this.pad?.destroy();
    this.stickView?.destroy();
    this.sideAttack?.destroy();
    this.menu?.destroy();
    uiState.reset();
  }

  // ── Buttons (zoom, panels) ─────────────────────────────────────────────────

  private button(x: number, y: number, w: number, h: number, text: string, onClick: () => void, rectId: string) {
    const g = this.add.graphics().setDepth(5);
    drawBox(g, x, y, w, h, UI.dusk, UI.slate, UI.slate);
    const txt = label(this, x + w / 2, y + h / 2, text, { color: UI.white, ox: 0.5, oy: 0.5, depth: 8 });
    const hit = this.add.rectangle(x, y, w, h, 0x000000, 0).setOrigin(0, 0).setDepth(9).setInteractive();
    hit.on("pointerover", () => { g.clear(); drawBox(g, x, y, w, h, UI.slate, UI.silver, UI.grey); });
    hit.on("pointerout", () => { g.clear(); drawBox(g, x, y, w, h, UI.dusk, UI.slate, UI.slate); });
    hit.on("pointerdown", () => { if (!uiState.panelOpen) onClick(); });
    uiState.setRect(rectId, { x, y, w, h });
    return txt;
  }

  private buildButtons() {
    const zoom = (delta: number) => {
      const world = this.worldScene();
      if (world) applyZoom(world, world.cameras.main.zoom + delta);
    };
    // Bottom-right cluster, 16px text: zoom row at y 530, panel buttons at y 560, gold and torch below at 584.
    // On a touch screen the same buttons are a little taller (the touch pad ends at y 520 just above them).
    const t = this.touch;
    const zy = t ? 524 : 530;
    const zh = t ? 30 : 26;
    const py = t ? 556 : 560;
    const ph = t ? 30 : 24;
    // Wider under a finger: 32 game pixels is under 20 on a phone.
    const zw = t ? 56 : 32;
    this.button(776, zy, zw, zh, "-", () => zoom(-ZOOM_STEP), "zoom-");
    this.button(952 - zw, zy, zw, zh, "+", () => zoom(ZOOM_STEP), "zoom+");
    this.zoomLabel = label(this, 864, zy + zh / 2, "100%", { color: UI.grey, ox: 0.5, oy: 0.5, depth: 8 });
    this.button(776, py, 56, ph, "INV", () => this.toggle("inventory"), "btn-inv");
    this.button(836, py, 56, ph, "BOOK", () => this.toggle("spellbook"), "btn-book");
    this.button(896, py, 56, ph, "MAP", () => this.toggleMap(), "btn-map");
    // One tap turns every sound off or back on, and the button says which it is. Music, effects and the voice each
    // have their own switch in the menu (Esc, or MENU on a touch screen).
    const soundText = () => (Sfx.isMuted() ? "SOUND OFF" : "SOUND ON");
    const sound = this.button(670, py, 102, ph, soundText(), () => {
      toggleAllSound();
      notifySoundChanged();
    }, "btn-sound");
    const offSound = onSoundChanged(() => setLabel(sound, soundText()));
    this.cleanups.push(offSound);
  }

  // ── Panels ─────────────────────────────────────────────────────────────────

  private host(): PanelHost | undefined {
    const player = this.player();
    if (!player) return undefined;
    return { player, ctx: this.ctx(), hud: () => this.last, say: (m) => hudLog.push(m) };
  }

  private toggle(panel: Panel) {
    if (this.ctx()?.modalOpen) return;
    if (this.isOpen(panel)) { this.close(panel); return; }
    this.closeAll();
    const host = this.host();
    if (!host && panel !== "quest") { hudLog.push("Nothing to open here."); return; }
    if (panel === "menu") {
      this.menu?.destroy();
      this.menu = new MenuPanel(this, {
        inDungeon: !!this.ctx(),
        hasSpellbook: !!host?.player.spellbook,
        openInventory: () => this.toggle("inventory"),
        openSpellbook: () => this.toggle("spellbook"),
        openMap: () => this.toggleMap(),
        openHelp: () => this.toggle("help"),
        close: () => this.close("menu"),
      });
      this.menu.open();
    } else if (panel === "help") {
      this.help?.destroy();
      this.help = new HelpPanel(this, () => this.close("help"));
      this.help.open();
    } else if (panel === "quest") {
      this.quest = new QuestPanel(this, this.last?.activeQuests ?? [], this.last?.completedQuests ?? [], () => this.close("quest"));
      this.quest.open();
    } else if (!host) {
      return;
    } else if (panel === "inventory") {
      this.inv?.destroy();
      this.inv = new InventoryPanel(this, host, () => this.close("inventory"));
      this.inv.open();
    } else if (panel === "spellbook") {
      if (!host.player.spellbook) { hudLog.push("Only casters keep a spellbook."); return; }
      this.book?.destroy();
      this.book = new SpellbookPanel(this, host, () => this.close("spellbook"));
      this.book.open();
    }
    uiState.setPanel(true, panel !== "quest");
    this.gameScene()?.gameEvents?.emit("ui_open", { panel });
    this.holdForPanels();
  }

  private isOpen(panel: Panel): boolean {
    switch (panel) {
      case "inventory": return !!this.inv?.opened;
      case "spellbook": return !!this.book?.opened;
      case "shop": return !!this.shop?.opened;
      case "inn": return !!this.innkeeper?.opened;
      case "menu": return !!this.menu?.opened;
      case "help": return !!this.help?.opened;
      default: return !!this.quest;
    }
  }

  private close(panel: Panel) {
    if (!this.isOpen(panel)) return;
    if (panel === "inventory") this.inv?.close();
    else if (panel === "spellbook") this.book?.close();
    else if (panel === "shop") this.shop?.close();
    else if (panel === "inn") this.innkeeper?.close();
    else if (panel === "menu") this.menu?.close();
    else if (panel === "help") this.help?.close();
    else { this.quest?.destroy(); this.quest = undefined; }
    uiState.setPanel(false);
    this.gameScene()?.gameEvents?.emit("ui_close", { panel });
    this.holdForPanels();
  }

  /**
   * Any open panel stops the dungeon, so nothing can hit a hero whose view is covered. The menu is the pause proper:
   * with it (or its help page) every sound freezes too and the narrator stops reading.
   */
  private holdForPanels() {
    const hold = panelHold(PANELS.filter((p) => this.isOpen(p)));
    if (hold.sound !== this.hushed) {
      this.hushed = hold.sound;
      Sfx.setPaused(hold.sound);
      if (hold.sound) narrator.stop();
    }
    this.setPaused(hold.world);
  }

  private setPaused(on: boolean) {
    if (on === this.pausedGame) return;
    this.pausedGame = on;
    if (on) {
      // Paused counts: the menu row for help resumes and pauses again before either has landed.
      if (this.scene.isActive("GameScene") || this.scene.isPaused("GameScene")) this.scene.pause("GameScene");
    } else if (this.scene.isActive("GameScene") || this.scene.isPaused("GameScene")) {
      // Active counts too: `pause` is queued, so a menu closed on the frame it opened still reads as running.
      this.scene.resume("GameScene");
    }
  }

  private closeAll() {
    for (const p of PANELS) this.close(p);
  }

  /** The tavern asks for its innkeeper dialog or the shop (`TavernScene` calls this). */
  openTavernPanel(kind: "inn" | "shop", host: TavernHost): void {
    this.closeAll();
    if (kind === "shop") {
      this.shop?.destroy();
      this.shop = new ShopPanel(this, host, () => this.close("shop"));
      this.shop.open();
    } else {
      this.innkeeper?.destroy();
      this.innkeeper = new InnkeeperPanel(
        this, host,
        () => this.openTavernPanel("shop", host),
        () => this.toggle("spellbook"),
        () => this.close("inn"),
      );
      this.innkeeper.open();
    }
    uiState.setPanel(true, true);
  }

  private toggleMap() {
    if (!this.ctx()) { hudLog.push("There is no map of the tavern."); return; }
    this.minimap.toggle();
  }

  private useBelt(index: number) {
    const host = this.host();
    if (host) activateBeltSlot(host, index);
  }

  /** A tap on a hotbar spell: cast it the way keys 1 to 4 do (the spell controller aims it, see `SpellInputController`). */
  private useSpell(index: number) {
    const ctx = this.ctx();
    if (!ctx || ctx.modalOpen || uiState.isBlocking()) return;
    ctx.spells?.castSlot(index);
  }

  /** What the touch pad should do this frame: which buttons, and whether anything else has the screen. */
  private padState(): PadState {
    const ctx = this.ctx();
    const mode = ctx ? "dungeon" : "tavern";
    const inGame = !!ctx || this.scene.isActive("TavernScene");
    const busy = uiState.isBlocking() || uiState.externalModal || ctx?.modalOpen === true
      || ctx?.rooms?.isModalOpen === true || ctx?.floor?.restDialogOpen === true;
    let actVerb: string | null = null;
    if (ctx?.loot && ctx.mech && ctx.floor) {
      actVerb = dungeonActVerb({
        chestDist: ctx.loot.nearestChestDistance(), mechDist: ctx.mech.nearestInteractDistance(),
        mechVerb: ctx.mech.verb, pickup: ctx.loot.pickupInReach(), stairsVerb: ctx.floor.stairsVerb,
      });
    } else if (!ctx) {
      actVerb = (this.scene.get("TavernScene") as TavernSceneLike | undefined)?.actVerb?.() ?? null;
    }
    return { visible: inGame && !busy, mode, classKey: this.last?.classKey, actVerb, sideAttack: this.sideFits };
  }

  // ── Data ───────────────────────────────────────────────────────────────────

  private onUpdate(d: HUDData) {
    this.last = d;
    // The world camera opens at the saved zoom, which may not be 100%.
    const zoom = this.worldScene()?.cameras.main.zoom;
    if (zoom) setLabel(this.zoomLabel, `${Math.round(zoom * 100)}%`);
    const now = this.time.now;
    // Until the payload carries THAC0, AC and the torch, work them out from the player.
    const p = this.player();
    const sheet = p?.inventory ? buildSheet(p.stats, p.inventory, d) : undefined;
    this.identity.update({
      name: d.name, classKey: d.classKey, level: d.level, title: d.title ?? sheet?.title,
      xp: d.xp, xpToNext: d.xpToNext, thac0: d.thac0 ?? sheet?.thac0, ac: d.ac ?? sheet?.ac,
    });
    this.floorPanel.update({
      floor: d.floor, objective: d.floorObjective, kills: d.kills, activeQuests: d.activeQuests?.length ?? 0,
    });
    this.torch.update(d.torchSeconds ?? (p?.inventory ? heldLightSeconds(p.inventory) : undefined), d.gold, now);
    this.effects.update(d.effects);
    this.orb.update(d.hp, d.maxHp, now);

    let slots: SpellSlotInfo[] | undefined = d.spellSlots;
    if (!slots && isCasterClass(d.classKey)) {
      slots = legacySpellSlots(d.spellKeys, (k) => SPELLS[k as SpellKey]?.name ?? k, d.spellCooldowns);
    }
    this.hotbar.update(buildHotbar(slots, d.classKey), p?.inventory?.belt);
  }

  update() {
    // A Scroll of Recall read from the pack: the trip to the tavern happens in the dungeon scene, so let it run.
    if (this.pausedGame && this.ctx()?.floor?.recalling) this.closeAll();
    if (this.registry.get("pauseOnArrival") && this.ctx()) {
      this.registry.remove("pauseOnArrival");
      this.toggle("menu");
    }
    const now = this.time.now;
    this.logView.update(Date.now());
    this.target.update(uiState.hover);
    this.minimap.update(this.ctx(), now);
    if (this.sideAttack) {
      const s = this.padState();
      this.sideFits = this.sideAttack.update(s.mode === "dungeon", s.visible);
      // The room card beside the game steps aside while a panel or dialog is up (globals.css).
      globalThis.document?.body.classList.toggle("dc-covered", !s.visible);
    }
    this.pad?.update();
    this.stickView?.update(uiState.isBlocking() ? null : uiState.stick, isTouchDevice() && !uiState.isBlocking());
    if (this.last) this.orb.update(this.last.hp, this.last.maxHp, now);
    // The game's own dialogs (riddles, offerings, boons, shrines, the rest choice) draw in the game scene, under this one:
    // fade the HUD while one is open so its panels and message log do not cover the dialog.
    const c = this.ctx();
    const dialogUp = !!c && (c.modalOpen === true || c.rooms?.isModalOpen === true || c.floor?.restDialogOpen === true);
    const cam = this.cameras.main;
    const want = dialogUp ? 0.12 : 1;
    if (cam.alpha !== want) cam.setAlpha(want);
  }

  /**
   * I inventory, B spellbook, M map, Q quest log (tavern only), Esc closes panels. Stands down while a puzzle dialog or a
   * tavern dialog owns the keyboard, and while a text field has focus.
   */
  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (e.code === "Escape") {
      // Esc closes whatever is open; with nothing open in the dungeon it pauses (the menu, with the sound switches).
      if (uiState.isBlocking()) { this.closeAll(); return; }
      const c = this.ctx();
      const dialogUp = !!c && (c.modalOpen === true || c.rooms?.isModalOpen === true || c.floor?.restDialogOpen === true);
      if (c && !dialogUp && !uiState.externalModal) this.toggle("menu");
      return;
    }
    if (this.ctx()?.modalOpen === true || uiState.externalModal) return;
    switch (e.code) {
      case "KeyI": this.toggle("inventory"); break;
      case "KeyB": if (!this.inv?.opened) this.toggle("spellbook"); break;
      case "KeyM": if (!uiState.panelOpen) this.toggleMap(); break;
      // Q: quest log, tavern only (it is free in the dungeon, but kept as it was)
      case "KeyQ": if (!this.scene.isActive("GameScene")) this.toggle("quest"); break;
      default: break;
    }
  };
}
