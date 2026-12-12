import * as Phaser from "phaser";
import { attachZoomView } from "../view/zoomView";
import { TILE_SIZE, TILE, TAVERN_W, TAVERN_H } from "../constants";
import { Player, CharCreationData, PlayerStats } from "../entities/Player";
import { saveGame, saveOnExit } from "../systems/SaveStore";
import { hudLog } from "./ui/messageLog";
import { onPageHide } from "../systems/pageHide";
import { resume } from "../systems/resume";
import {
  Quest, generateQuestBoard, applyQuestReward, getActiveSpecialRoomTags,
  RARITY_COLORS, RARITY_LABELS,
} from "../systems/QuestSystem";
import { Sfx } from "../audio/Sfx";
import { shopStock, type ShopEntry } from "../items";
import { mathRng } from "../rules";
import { uiState } from "./ui/uiState";
import { TapWalker } from "./ui/TapWalker";
import { ThumbStick } from "./ui/thumbStick";
import { isOffCanvas, isPageControl } from "../offCanvas";
import { isTouchDevice } from "../touch";
import { patronLine } from "../world/patrons";
import type { TavernHost } from "./ui/tavernHost";
import { COL, asciiOnly, flatPanel, pinChildrenToScreen, retroButton, tagText, uiText } from "../gfx/retroUi";

// -- Tavern tilemap ------------------------------------------------------------
// W=wall  F=floor  S=stairs-down (dungeon portal)
const W = TILE.WALL;
const F = TILE.FLOOR;
const S = TILE.STAIRS;

const BAR_X0 = 10;
const BAR_X1 = 16;
const TABLE_COLS = [2, 6, 10, 18, 22];

function buildTavernTiles(): number[][] {
  const tiles: number[][] = Array.from({ length: TAVERN_H }, () => Array(TAVERN_W).fill(F));

  // Border walls
  for (let x = 0; x < TAVERN_W; x++) {
    tiles[0][x] = W;
    tiles[TAVERN_H - 1][x] = W;
  }
  for (let y = 0; y < TAVERN_H; y++) {
    tiles[y][0] = W;
    tiles[y][TAVERN_W - 1] = W;
  }

  // Bar counter (rows 2-3, cols 10-16) - impassable. Top middle, clear of the HUD panels in both top corners.
  for (let x = BAR_X0; x <= BAR_X1; x++) for (let y = 2; y <= 3; y++) tiles[y][x] = W;

  // Notice board area (rows 2-3, cols 20-26) - impassable
  for (let x = 20; x <= 26; x++) for (let y = 2; y <= 3; y++) tiles[y][x] = W;

  // Tables (rows 6-7). The lane in cols 12-17 stays open so the way from the portal to the bar is clear.
  for (const cx of TABLE_COLS) {
    tiles[6][cx] = W; tiles[6][cx + 1] = W;
    tiles[7][cx] = W; tiles[7][cx + 1] = W;
  }

  // Dungeon entrance - center bottom (rows 12-13, cols 12-15)
  for (let x = 12; x <= 15; x++) {
    tiles[12][x] = S;
    tiles[13][x] = S;
  }

  return tiles;
}

const TAVERN_TILES = buildTavernTiles();

// Track special wall tiles for distinct rendering
const BAR_TILES = new Set<string>();
for (let x = BAR_X0; x <= BAR_X1; x++) for (let y = 2; y <= 3; y++) BAR_TILES.add(`${x},${y}`);

const TABLE_TILES = new Set<string>();
for (const cx of TABLE_COLS) {
  TABLE_TILES.add(`${cx},6`); TABLE_TILES.add(`${cx + 1},6`);
  TABLE_TILES.add(`${cx},7`); TABLE_TILES.add(`${cx + 1},7`);
}

// NPC positions
const INNKEEPER_POS = { tx: 13, ty: 1 };    // behind the bar counter, top middle
const NOTICE_BOARD_POS = { tx: 23, ty: 5 };  // in front of notice board
// Quest board state (rendered dynamically from QuestSystem)
let _boardQuests: Quest[] = [];

export class TavernScene extends Phaser.Scene {
  private player!: Player;
  private wallGroup!: Phaser.Physics.Arcade.StaticGroup;
  private playerStats!: PlayerStats;
  private charData?: CharCreationData;
  private saveSlot = 1;
  private _enteringDungeon = false;
  private _dungeonChoiceOpen = false;
  private _dungeonChoiceDialog?: Phaser.GameObjects.Container;

  // UI elements
  private questPanel?: Phaser.GameObjects.Container;
  private questBackdrop?: Phaser.GameObjects.Rectangle;
  private questPage = 0;
  private interactPrompt!: Phaser.GameObjects.BitmapText;
  private promptBg!: Phaser.GameObjects.Rectangle;
  /** Tonight's shelf, built on the first visit to the counter so buying runs it down. */
  private stockCache?: ShopEntry[];

  // NPC sprites
  private innkeeperSprite!: Phaser.GameObjects.Sprite;
  private boardSprite!: Phaser.GameObjects.Sprite;

  // Input
  private _eKey?: Phaser.Input.Keyboard.Key;
  private _esc?: Phaser.Input.Keyboard.Key;

  // Tap to walk, and tap an NPC to walk up and talk.
  private walker?: TapWalker;
  private stick = new ThumbStick();
  private pendingTalk: "inn" | "board" | null = null;
  private onTap?: (p: Phaser.Input.Pointer) => void;
  private onOutside?: (p: Phaser.Input.Pointer) => void;

  private nearInnkeeper = false;
  private nearBoard = false;
  /** The patrons at the tables: tap one (or TALK beside one) and they say something in a speech bubble. */
  private patrons: { name: string; x: number; y: number; said: number; bubble?: Phaser.GameObjects.Container; timer?: Phaser.Time.TimerEvent }[] = [];
  private nearEntrance = false;

  constructor() {
    super({ key: "TavernScene" });
  }

  init(data: { charData?: CharCreationData; persistedStats?: PlayerStats; saveSlot?: number }) {
    this.charData = data?.charData;
    this.saveSlot = data?.saveSlot ?? data?.persistedStats?.saveSlot ?? 1;
    this._enteringDungeon = false;
    this.stockCache = undefined; // a fresh shelf each visit
    if (data?.persistedStats) {
      this.playerStats = data.persistedStats;
    } else {
      this.playerStats = null!; // will be built in create() from charData
    }
  }

  create() {
    const totalW = TAVERN_W * TILE_SIZE;
    const totalH = TAVERN_H * TILE_SIZE;

    this.physics.world.setBounds(0, 0, totalW, totalH);

    this.buildTavern();
    this.spawnPlayer();
    this.spawnNPCs();
    this.spawnPatrons();
    this.spawnDecor();
    this.spawnEntranceLabel();
    this.spawnTorches();
    this.setupCamera(totalW, totalH);
    this.buildPromptText();
    this.setupTapToWalk();

    this._eKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this._esc = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

    // Launch HUD if not active (it draws the character panel, gold and the key hints: the tavern has none of its own)
    if (!this.scene.isActive("HUDScene")) {
      this.scene.launch("HUDScene");
    }
    this.emitHUD();
    // Closing Safari or switching apps in the tavern must not lose the character (a new one was never saved before the portal).
    const offPageHide = onPageHide(() => {
      if (!this.playerStats || this._enteringDungeon) return;
      resume.write(this.saveSlot, this.playerStats);
      saveOnExit(this.saveSlot, this.playerStats);
    });
    const onSaveNow = () => {
      if (!this.playerStats || this._enteringDungeon) return;
      const ps = this.playerStats;
      resume.write(this.saveSlot, ps);
      void saveGame(this.saveSlot, ps).then((r) => hudLog.push(r.ok ? "Game saved." : "Could not save."), () => hudLog.push("Could not save."));
    };
    window.addEventListener("dc:save-now", onSaveNow);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      offPageHide();
      window.removeEventListener("dc:save-now", onSaveNow);
      resume.clear();
      uiState.externalModal = false;
      if (this.onTap) this.input.off("pointerdown", this.onTap);
      if (this.onOutside) this.input.off("pointerdownoutside", this.onOutside);
      this.onTap = this.onOutside = undefined;
      this.dropStick();
      this.walker?.stop();
    });

	    // Claim rewards for completed quests
	    this.claimCompletedQuests();
    this.showRunSummary();
    // Save on arrival: a brand-new character exists from here, not only once it steps through the portal.
    this.autoSave(this.playerStats).catch(() => {});
	  }

	  private claimCompletedQuests() {
    const s = this.playerStats;
    if (!s.activeQuests) return;
    const completed = s.activeQuests.filter(q => q.status === 'completed');
    if (completed.length === 0) return;

    if (!s.completedQuests) s.completedQuests = [];

    for (const q of completed) {
      applyQuestReward(q, s, (xp) => this.player.gainXP(xp));
      s.completedQuests.push(q);
	  }

	    // Cap completed quests at 50
    if (s.completedQuests.length > 50) {
      s.completedQuests = s.completedQuests.slice(-50);
    }

    // Remove completed from active
    s.activeQuests = s.activeQuests.filter(q => q.status !== 'completed');

    // Show reward popup
    const W = this.scale.width;
    const H = this.scale.height;
    const popup = this.add.container(W / 2, H / 2 - 80).setDepth(300).setScrollFactor(0);
    const totalGold = completed.reduce((sum, q) => sum + q.rewardGold, 0);
    const totalXP = completed.reduce((sum, q) => sum + q.rewardXP, 0);

    popup.add(flatPanel(this, 0, 0, 360, 80, { fill: COL.pine, border: COL.lime }));
    popup.add(uiText(this, 0, -16, `${completed.length} QUEST${completed.length > 1 ? 'S' : ''} COMPLETE!`, {
      size: 16, color: COL.lime, originX: 0.5, originY: 0.5,
    }));
    popup.add(uiText(this, 0, 14, `+${totalGold} GOLD  +${totalXP} XP`, {
      size: 16, color: COL.gold, originX: 0.5, originY: 0.5,
    }));
    Sfx.play('level_up');

    this.tweens.add({
      targets: popup,
      alpha: 0,
      y: H / 2 - 140,
      delay: 2500,
      duration: 800,
      onComplete: () => popup.destroy(),
    });

	    this.emitHUD();
	  }

  private showRunSummary() {
    const s = this.playerStats;
    const gold = s.runGoldEarned ?? 0;
    const floor = s.runDeepestFloor ?? 0;
    if (gold <= 0 && floor <= 0) return;

    const W = this.scale.width;
    const H = this.scale.height;
    const popup = this.add.container(W / 2, H / 2 + 24).setDepth(290).setScrollFactor(0);
    popup.add(flatPanel(this, 0, 0, 440, 110, { fill: COL.ink, border: COL.gold, alpha: 0.96 }));
    popup.add(uiText(this, 0, -36, 'DELVE SUMMARY', { size: 16, color: COL.gold, originX: 0.5, originY: 0.5 }));
    popup.add(uiText(this, 0, -14, [
      `DEEPEST FLOOR ${floor}   GOLD ${gold}G`,
      `RELICS ${s.relics?.length ?? 0}`,
    ].join('\n'), { size: 16, color: COL.silver, originX: 0.5, originY: 0, center: true }));

    s.runGoldEarned = 0;
    s.runBestStreak = 0; // still tracked by combat; no longer shown
    s.runDeepestFloor = 0;

    this.tweens.add({
      targets: popup,
      alpha: 0,
      y: H / 2 - 50,
      delay: 3600,
      duration: 900,
      onComplete: () => popup.destroy(),
    });
  }

	  // -- Build Tavern ----------------------------------------------------------

  private buildTavern() {
    this.wallGroup = this.physics.add.staticGroup();

    for (let ty = 0; ty < TAVERN_H; ty++) {
      for (let tx = 0; tx < TAVERN_W; tx++) {
        const t = TAVERN_TILES[ty][tx];
        const wx = tx * TILE_SIZE + TILE_SIZE / 2;
        const wy = ty * TILE_SIZE + TILE_SIZE / 2;

        if (t === TILE.WALL) {
          const tileKey = `${tx},${ty}`;
          const texture = BAR_TILES.has(tileKey) ? "tavern_bar"
            : TABLE_TILES.has(tileKey) ? "tavern_table"
            : "tavern_wall";
          // Bar south row (ty=3) renders above innkeeper for "behind counter" effect
          const tileDepth = BAR_TILES.has(tileKey) ? 6 : 1;
          this.add.image(wx, wy, texture).setDepth(tileDepth);
          const rect = this.add.rectangle(wx, wy, TILE_SIZE, TILE_SIZE);
          this.physics.add.existing(rect, true);
          this.wallGroup.add(rect);
        } else if (t === TILE.STAIRS) {
          this.add.image(wx, wy, "tavern_floor").setDepth(1);
          this.add.image(wx, wy, "dungeon_portal").setDepth(2);
        } else {
          this.add.image(wx, wy, "tavern_floor").setDepth(1);
        }
      }
    }

    // Atmospheric: add a few candle glow sprites
    const candlePositions = [
      { tx: 3, ty: 1 }, { tx: 8, ty: 1 }, { tx: 18, ty: 1 }, { tx: 24, ty: 1 },
    ];
    for (const pos of candlePositions) {
      const cx = pos.tx * TILE_SIZE + TILE_SIZE / 2;
      const cy = pos.ty * TILE_SIZE + TILE_SIZE / 2;
      this.add.image(cx, cy, "torch_glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(0.8).setAlpha(0.4).setDepth(49);
    }
  }

  // -- Spawn Player ----------------------------------------------------------

  private spawnPlayer() {
    // Spawn near the dungeon entrance (row 9, center)
    const spawnTx = 13;
    const spawnTy = 9;
    const px = spawnTx * TILE_SIZE + TILE_SIZE / 2;
    const py = spawnTy * TILE_SIZE + TILE_SIZE / 2;

    this.player = new Player(this, px, py, this.charData, this.playerStats ?? undefined);

    // Store playerStats reference
    this.playerStats = this.player.stats;

    this.player.setCallbacks({
      onHeal: () => this.emitHUD(),
      onDamage: () => this.emitHUD(),
      onXP: () => this.emitHUD(),
      onLevelUp: () => this.emitHUD(),
    });

    this.physics.add.collider(this.player, this.wallGroup);
  }

  // -- NPCs ------------------------------------------------------------------

  private spawnNPCs() {
    // Innkeeper - stands behind the bar counter
    const ix = INNKEEPER_POS.tx * TILE_SIZE + TILE_SIZE / 2;
    const iy = INNKEEPER_POS.ty * TILE_SIZE + TILE_SIZE / 2;
    this.innkeeperSprite = this.add.sprite(ix, iy, "npc").setDepth(5).setScale(1.3);
    this.innkeeperSprite.setTint(0xffcc88);

    tagText(this, ix, iy - TILE_SIZE * 1.2, "INNKEEPER", { size: 16, color: COL.tan, depth: 7 });

    // Notice board sprite
    const bx = NOTICE_BOARD_POS.tx * TILE_SIZE + TILE_SIZE / 2;
    const by = NOTICE_BOARD_POS.ty * TILE_SIZE + TILE_SIZE / 2;
    this.boardSprite = this.add.sprite(bx, by, "notice_board").setDepth(5).setScale(1.4);

    tagText(this, bx, by - TILE_SIZE * 1.2, "NOTICE BOARD", { size: 16, color: COL.cream, depth: 6 });

    // Quest board glow - draws attention
    const boardGlow = this.add.image(bx, by, "torch_glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(1.5).setAlpha(0.25).setDepth(4).setTint(0xffcc00);
    this.tweens.add({
      targets: boardGlow,
      alpha: 0.45, scaleX: 1.8, scaleY: 1.8,
      duration: 1200, yoyo: true, repeat: -1,
      ease: "Sine.easeInOut",
    });

    // "[E] Quests" label below board
    const questHint = tagText(this, bx, by + TILE_SIZE * 0.8, isTouchDevice() ? "TALK: QUESTS" : "[E] QUESTS", { size: 16, color: COL.cream, depth: 6, padX: 4, padY: 3 });
    this.tweens.add({
      targets: questHint, alpha: 0.4,
      duration: 1000, yoyo: true, repeat: -1,
    });

    // Innkeeper idle - gentle lateral sway behind bar
    this.tweens.add({
      targets: this.innkeeperSprite,
      x: ix + 3,
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  private spawnPatrons() {
    const patrons: { tx: number; ty: number; texture: string; name: string; tint?: number }[] = [
      { tx: 3, ty: 5, texture: "player_fighter", name: "Grizzled Knight" },
      { tx: 7, ty: 8, texture: "player_thief", name: "Shadowy Rogue" },
      { tx: 13, ty: 8, texture: "player_wizard", name: "Old Sage" },
      { tx: 17, ty: 5, texture: "player_cleric", name: "Wandering Priest" },
      { tx: 23, ty: 8, texture: "npc", name: "Weary Traveler", tint: 0xaa88bb },
    ];

    for (const p of patrons) {
      const px = p.tx * TILE_SIZE + TILE_SIZE / 2;
      const py = p.ty * TILE_SIZE + TILE_SIZE / 2;
      const sprite = this.add.sprite(px, py, p.texture).setDepth(5);
      if (p.tint) sprite.setTint(p.tint);

      tagText(this, px, py - TILE_SIZE, p.name.toUpperCase(), { size: 16, color: COL.grey, depth: 6 });
      this.patrons.push({ name: p.name, x: px, y: py, said: 0 });

      // Subtle idle breathing
      this.tweens.add({
        targets: sprite,
        y: py - 2,
        duration: 2000 + Math.random() * 1000,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }
  }

  /** What the touch pad's action button says here: who you would talk to. Across the room it walks you over, so it stays TALK. */
  actVerb(): string | null {
    if (this.questPanel || this._dungeonChoiceOpen) return null;
    if (this.nearBoard && !this.nearInnkeeper) return "READ";
    return "TALK";
  }

  /** The patron within `reach` of a point, nearest first. */
  private patronAt(x: number, y: number, reach: number) {
    let best: (typeof this.patrons)[number] | undefined;
    let bestD = reach;
    for (const p of this.patrons) {
      const d = Phaser.Math.Distance.Between(x, y, p.x, p.y);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  }

  /** A patron says their next line in a bubble over their head for a few seconds. */
  private patronSpeak(p: (typeof this.patrons)[number]) {
    p.timer?.remove(false);
    p.bubble?.destroy();
    const text = patronLine(p.name, p.said++).toUpperCase();
    // Under their feet (the top of the room sits under the HUD's corner boxes), kept inside the room's edges.
    p.bubble = tagText(this, p.x, p.y + TILE_SIZE * 0.6, text, {
      size: 16, color: COL.ink, fill: COL.cream, depth: 60, padX: 6, padY: 4, originY: 0,
    });
    const roomW = TAVERN_W * TILE_SIZE;
    p.bubble.x = Phaser.Math.Clamp(p.bubble.x, 4, roomW - p.bubble.width - 4);
    Sfx.play("ui_select");
    p.timer = this.time.delayedCall(4500, () => { p.bubble?.destroy(); p.bubble = undefined; });
  }

  private spawnDecor() {
    // Barrels behind bar (row 1, flanking the innkeeper)
    for (const btx of [10, 11, 15, 16]) {
      const bx = btx * TILE_SIZE + TILE_SIZE / 2;
      const by = 1 * TILE_SIZE + TILE_SIZE / 2;
      this.add.image(bx, by, "tavern_barrel").setDepth(3);
    }

    // Warm glow behind the bar area
    const barGlowX = INNKEEPER_POS.tx * TILE_SIZE + TILE_SIZE / 2;
    const barGlowY = 1 * TILE_SIZE + TILE_SIZE / 2;
    const barGlow = this.add.image(barGlowX, barGlowY, "torch_glow")
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(1.8).setAlpha(0.25).setDepth(47).setTint(0xff8844);
    this.tweens.add({
      targets: barGlow,
      alpha: 0.35,
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    // Fireplace glow on east wall
    const fpX = (TAVERN_W - 2) * TILE_SIZE + TILE_SIZE / 2;
    const fpY = 9 * TILE_SIZE + TILE_SIZE / 2;
    for (let i = 0; i < 2; i++) {
      const glow = this.add.image(fpX, fpY, "torch_glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(2 + i).setAlpha(0.2).setDepth(47).setTint(0xff6622);
      this.tweens.add({
        targets: glow,
        alpha: 0.32,
        scaleX: glow.scaleX + 0.3,
        scaleY: glow.scaleY + 0.3,
        duration: 900 + i * 400,
        yoyo: true,
        repeat: -1,
      });
    }
  }

  private spawnEntranceLabel() {
    // Portal centre (rows 12-13, cols 12-15 -> centre ~ col 13.5, row 12.5)
    const portalCx = 13.5 * TILE_SIZE;
    const portalCy = 12.5 * TILE_SIZE;

    // Large pulsing glow under portal
    for (let i = 0; i < 3; i++) {
      const glow = this.add.image(portalCx, portalCy, "torch_glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(1.8 + i * 0.5).setAlpha(0.18).setDepth(47).setTint(0x9900cc);
      this.tweens.add({
        targets: glow,
        alpha: 0.32, scaleX: glow.scaleX + 0.4, scaleY: glow.scaleY + 0.4,
        duration: 1200 + i * 300, yoyo: true, repeat: -1,
      });
    }

    // Big visible label above the portal
    const label = tagText(this, portalCx, portalCy - TILE_SIZE * 2.2, "ENTER DUNGEON", {
      size: 16, color: COL.orchid, fill: COL.plum, padX: 8, padY: 4, depth: 10,
    });

    this.tweens.add({
      targets: label,
      alpha: 0.5,
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    // Walk-on hint
    uiText(this, portalCx, portalCy - TILE_SIZE * 1.2, "WALK ONTO PORTAL", {
      size: 16, color: COL.violet, originX: 0.5, originY: 0.5, depth: 10,
    });
  }

  private spawnTorches() {
    const torchPositions = [
      { tx: 14, ty: 8 },
    ];
    for (const pos of torchPositions) {
      const cx = pos.tx * TILE_SIZE + TILE_SIZE / 2;
      const cy = pos.ty * TILE_SIZE + TILE_SIZE / 2;
      const outer = this.add.image(cx, cy, "torch_glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(3).setAlpha(0.3).setDepth(47);
      const inner = this.add.image(cx, cy, "torch_glow")
        .setBlendMode(Phaser.BlendModes.ADD)
        .setScale(1.5).setAlpha(0.5).setDepth(48);
      this.tweens.add({
        targets: [outer, inner],
        alpha: { from: 0.28, to: 0.4 },
        scaleX: { from: 2.8, to: 3.2 },
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }
  }

  // -- Camera ----------------------------------------------------------------

  private setupCamera(totalW: number, totalH: number) {
    // Room to scroll past the walls, so whatever the player walks up to (the bar is in the top-left corner)
    // comes out from under the HUD panels.
    this.cameras.main.setBounds(0, -120, totalW, totalH + 240);
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
    attachZoomView(this, {
      isBlocked: () => uiState.panelOpen || uiState.externalModal || !!this.questPanel || this._dungeonChoiceOpen,
      onPinch: () => { this.pendingTalk = null; this.walker?.stop(); },
    });
    // No fog - tavern is fully lit
  }

  // -- Interact Prompt -------------------------------------------------------

  private buildPromptText() {
    const x = this.scale.width / 2;
    const y = this.scale.height - 136; // above the hotbar
    this.promptBg = flatPanel(this, x, y, 120, 40, { fill: COL.black, border: COL.slate, alpha: 0.9 })
      .setDepth(99).setScrollFactor(0).setVisible(false);
    this.interactPrompt = uiText(this, x, y, "", { size: 16, color: COL.white, originX: 0.5, originY: 0.5, depth: 100 })
      .setScrollFactor(0).setVisible(false);
  }

  private showPrompt(text: string) {
    const clean = asciiOnly(text);
    if (this.interactPrompt.text !== clean) {
      this.interactPrompt.setText(clean);
      this.promptBg.setSize(this.interactPrompt.width + 32, 40);
    }
    this.interactPrompt.setVisible(true);
    this.promptBg.setVisible(true);
  }

  private hidePrompt() {
    this.interactPrompt.setVisible(false);
    this.promptBg.setVisible(false);
  }

  // -- Update ----------------------------------------------------------------

  update(_time: number, delta: number) {
    if (!this.player || this.playerStats.hp <= 0) return;

    // A HUD panel (shop, inn, pack, spellbook) or a tavern dialog has the keyboard: the character stands still.
    const hudBusy = uiState.isBlocking();
    uiState.externalModal = !!this.questPanel || this._dungeonChoiceOpen;
    if (hudBusy || uiState.externalModal) {
      this.dropStick();
      this.walker?.stop();
      this.pendingTalk = null;
      (this.player.body as Phaser.Physics.Arcade.Body | null)?.setVelocity(0, 0);
    } else {
      if (uiState.pinching) this.dropStick();
      this.updateWalking();
      this.player.update(delta);
    }

    // Check proximity to interactables
    const px = this.player.x;
    const py = this.player.y;
    const range = TILE_SIZE * 2.5;

    const innkeeperDist = Phaser.Math.Distance.Between(px, py, this.innkeeperSprite.x, this.innkeeperSprite.y);
    const boardDist = Phaser.Math.Distance.Between(px, py, this.boardSprite.x, this.boardSprite.y);

    // Dungeon entrance proximity
    const entranceCx = 13.5 * TILE_SIZE;
    const entranceCy = 12.5 * TILE_SIZE;
    const entranceDist = Phaser.Math.Distance.Between(px, py, entranceCx, entranceCy);

    this.nearInnkeeper = innkeeperDist < TILE_SIZE * 4; // reach across bar counter
    this.nearBoard = boardDist < range;
    this.nearEntrance = entranceDist < TILE_SIZE * 3;

    // A tapped NPC: talk as soon as the walk gets close enough.
    if (this.pendingTalk && !hudBusy && !uiState.externalModal) {
      if (this.pendingTalk === "inn" && this.nearInnkeeper) this.talkTo("inn");
      else if (this.pendingTalk === "board" && this.nearBoard) this.talkTo("board");
      else if (!this.walker?.active) this.pendingTalk = null;
    }

    // ESC closes dungeon choice dialog
    // Check _dungeonChoiceOpen BEFORE JustDown - JustDown consumes the keypress
    if (this._esc && this._dungeonChoiceOpen && Phaser.Input.Keyboard.JustDown(this._esc)) {
      this.closeDungeonChoice();
      return;
    }

    // Walk-on portal trigger (primary entry method)
    if (!this._enteringDungeon && !hudBusy && !this.questPanel && !this._dungeonChoiceOpen) {
      const playerTx = Math.floor(px / TILE_SIZE);
      const playerTy = Math.floor(py / TILE_SIZE);
      if (playerTy >= 0 && playerTy < TAVERN_H && playerTx >= 0 && playerTx < TAVERN_W) {
        if (TAVERN_TILES[playerTy][playerTx] === TILE.STAIRS) {
          this.onPortalStep();
        }
      }
    }

    // Prompt
    if (hudBusy) {
      this.hidePrompt();
    } else if (this.questPanel) {
      this.showPrompt(isTouchDevice() ? "TAP CLOSE" : "ESC - CLOSE");
    } else if (this.nearInnkeeper) {
      this.showPrompt(isTouchDevice() ? "TAP THE INNKEEPER TO TALK" : "E - TALK TO THE INNKEEPER");
    } else if (this.nearBoard) {
      this.showPrompt(isTouchDevice() ? "TAP THE BOARD TO READ IT" : "E - READ THE NOTICE BOARD");
    } else if (this.nearEntrance) {
      this.showPrompt(isTouchDevice() ? "WALK ONTO THE GLOWING PORTAL" : "WALK ONTO THE GLOWING PORTAL TO ENTER THE DUNGEON");
    } else {
      this.hidePrompt();
    }

    // Interactions
    if (this._esc && Phaser.Input.Keyboard.JustDown(this._esc)) {
      this.closeAllPanels();
    }

    if (this._eKey && Phaser.Input.Keyboard.JustDown(this._eKey) && !hudBusy) {
      if (this.questPanel) {
        this.closeAllPanels();
      } else if (this.nearInnkeeper) {
        this.openInnkeeper();
      } else if (this.nearBoard) {
        this.openQuestBoard();
      } else if (this.patronAt(this.player.x, this.player.y, TILE_SIZE * 2.5)) {
        this.patronSpeak(this.patronAt(this.player.x, this.player.y, TILE_SIZE * 2.5)!);
      } else if (isTouchDevice()) {
        // TALK from across the room: walk up to whoever is nearer, then talk (a tap on the pad used to do nothing here).
        const px = this.player.x, py = this.player.y;
        const dInn = Phaser.Math.Distance.Between(px, py, this.innkeeperSprite.x, this.innkeeperSprite.y);
        const dBoard = Phaser.Math.Distance.Between(px, py, this.boardSprite.x, this.boardSprite.y);
        this.talkTo(dInn <= dBoard ? "inn" : "board");
      }
      // Portal entry is walk-on only (no E key needed)
    }

    this.emitHUD();
  }

  // -- Tap to walk and tap to talk ----------------------------------------------

  private setupTapToWalk() {
    const walkable = (tx: number, ty: number): boolean =>
      tx >= 0 && ty >= 0 && tx < TAVERN_W && ty < TAVERN_H && TAVERN_TILES[ty][tx] !== W;
    this.walker = new TapWalker(this.player, walkable, TILE_SIZE);
    this.stick.reset();
    this.onTap = (p: Phaser.Input.Pointer) => {
      if (p.rightButtonDown()) return;
      if (this._enteringDungeon || this._dungeonChoiceOpen || this.questPanel) return;
      if (uiState.isBlocking() || uiState.externalModal || uiState.pinching) return;
      // A thumb may start the joystick on a see-through panel; nothing else happens there.
      const onPanel = uiState.isOverUi(p.x, p.y) || isOffCanvas(p.x, p.y, this.scale.width, this.scale.height);
      if (p.wasTouch ? uiState.isOverControl(p.x, p.y) : onPanel) return;
      const w = this.cameras.main.getWorldPoint(p.x, p.y);
      const reach = TILE_SIZE * 1.25;
      const near = (s: { x: number; y: number }) => Phaser.Math.Distance.Between(w.x, w.y, s.x, s.y) < reach;
      const who = onPanel ? null : near(this.innkeeperSprite) ? "inn" : near(this.boardSprite) ? "board" : null;
      const patron = onPanel || who ? null : this.patronAt(w.x, w.y, reach);
      // A finger on the floor waits to be a tap or the joystick (`update`); one on somebody talks at once.
      const role = p.wasTouch
        ? this.stick.press(p, performance.now(), { acts: !!(who || patron), tappable: !onPanel, aim: w })
        : null;
      if (role === "gesture") return;
      if (who) { this.talkTo(who); return; }
      if (patron) { this.pendingTalk = null; this.patronSpeak(patron); return; }
      if (role) return;
      this.walkToPoint(w.x, w.y);
    };
    this.input.on("pointerdown", this.onTap);
    // A thumb in the black bar beside the game can still work the joystick.
    this.onOutside = (p: Phaser.Input.Pointer) => {
      if (p.wasTouch && !isPageControl(p.downElement)) this.onTap?.(p);
    };
    this.input.on("pointerdownoutside", this.onOutside);
  }

  private walkToPoint(wx: number, wy: number) {
    this.pendingTalk = null;
    this.walker?.goTo(wx, wy);
  }

  /** The thumb joystick and finished taps, ahead of tap-to-walk. */
  private updateWalking() {
    const stick = this.stick.update(performance.now());
    uiState.stick = this.stick.view();
    uiState.stickPointerId = this.stick.pointerId;
    if (stick.started) { this.walker?.stop(); this.pendingTalk = null; }
    if (stick.engaged) { this.player.moveIntent = stick.dir; return; }
    if (stick.ended) this.player.moveIntent = null;
    for (const tap of stick.taps) this.walkToPoint(tap.x, tap.y);
    this.walker?.update();
  }

  private dropStick() {
    this.stick.reset();
    uiState.stick = null;
    uiState.stickPointerId = null;
  }

  /** Talk now when in reach, otherwise walk up first (the innkeeper is behind the bar: walk to the front of it). */
  private talkTo(who: "inn" | "board") {
    const px = this.player.x;
    const py = this.player.y;
    const near = who === "inn"
      ? Phaser.Math.Distance.Between(px, py, this.innkeeperSprite.x, this.innkeeperSprite.y) < TILE_SIZE * 4
      : Phaser.Math.Distance.Between(px, py, this.boardSprite.x, this.boardSprite.y) < TILE_SIZE * 2.5;
    if (near) {
      this.pendingTalk = null;
      this.walker?.stop();
      if (who === "inn") this.openInnkeeper(); else this.openQuestBoard();
      return;
    }
    this.pendingTalk = who;
    if (who === "inn") this.walker?.goTo(this.innkeeperSprite.x, (INNKEEPER_POS.ty + 3) * TILE_SIZE + TILE_SIZE / 2);
    else this.walker?.goTo(this.boardSprite.x, this.boardSprite.y);
  }

  // -- Innkeeper, shop and inn ------------------------------------------------

  /** What the HUD's shop and inn panels use from this scene. */
  private tavernHost(): TavernHost {
    return {
      player: this.player,
      stock: () => {
        // Level in, mathRng out: the shelf is rolled once per visit.
        if (!this.stockCache) this.stockCache = shopStock(this.playerStats.level, mathRng, this.playerStats.classKey);
        return this.stockCache;
      },
      refresh: () => this.emitHUD(),
      say: (m) => this.events.emit("hud:status", m),
    };
  }

  /** E at the bar: the innkeeper's dialog (shop, room for the night, common room). The HUD scene draws it. */
  private openInnkeeper() {
    this.closeAllPanels();
    const hud = this.scene.get("HUDScene") as unknown as { openTavernPanel?: (kind: "inn" | "shop", host: TavernHost) => void };
    if (!hud?.openTavernPanel) return;
    Sfx.play("ui_select");
    hud.openTavernPanel("inn", this.tavernHost());
  }

  // -- Quest Board ------------------------------------------------------------

  private openQuestBoard(startPage = 0) {
    this.closeAllPanels();
    const W = this.scale.width;
    const H = this.scale.height;
    const s = this.playerStats;

    // Initialize quest arrays if needed
    if (!s.activeQuests) s.activeQuests = [];
    if (!s.completedQuests) s.completedQuests = [];

    // Generate board quests
    const board = generateQuestBoard(
      s.level, s.floor,
      s.activeQuests,
      s.questBoardSeed,
      s.questBoardGeneratedAt,
    );
    s.questBoardSeed = board.seed;
    s.questBoardGeneratedAt = board.generatedAt;
    _boardQuests = board.quests;

    // The HUD scene draws over this one: its character and tavern panels cover the top ~105px, the belt and
    // the pack/book/map buttons the bottom ~65px. So the board lives in the band between them and pages
    // through the quests three at a time, instead of growing past the screen (which hid CLOSE under the
    // tavern panel and pushed the last quests off a phone screen).
    const perPage = 3;
    const pages = Math.max(1, Math.ceil(_boardQuests.length / perPage));
    const page = Math.min(Math.max(0, startPage), pages - 1);
    this.questPage = page;
    const shown = _boardQuests.slice(page * perPage, page * perPage + perPage);
    const panelW = 560;
    const cardH = 108;
    const gap = 6;
    const headH = 48;
    const footH = 44;
    const panelH = headH + perPage * (cardH + gap) + footH;
    const topY = 108;

    // Tapping anywhere off the board closes it.
    const backdrop = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.35)
      .setScrollFactor(0).setDepth(199).setInteractive();
    backdrop.on("pointerdown", () => this.closeAllPanels());
    this.questBackdrop = backdrop;

    this.questPanel = this.add.container(W / 2, topY + panelH / 2).setDepth(200).setScrollFactor(0);
    const panel = this.questPanel;

    const bg = flatPanel(this, 0, 0, panelW, panelH, { fill: COL.ink, border: COL.brown, alpha: 0.97 }).setInteractive();
    panel.add(bg); // swallows taps so they do not reach the backdrop
    panel.add(uiText(this, -panelW / 2 + 20, -panelH / 2 + 24, "QUEST BOARD", { size: 24, color: COL.cream, originX: 0, originY: 0.5 }));

    const close = retroButton(this, panelW / 2 - 70, -panelH / 2 + 24, 112, 32, isTouchDevice() ? "CLOSE" : "CLOSE (ESC)", () => this.closeAllPanels(), {
      fill: COL.blood, hoverFill: COL.red, border: COL.red, color: COL.rose, hoverColor: COL.white,
    });
    panel.add(close.box);
    panel.add(close.label);

    // Footer: page through the quests, and a second close at thumb height.
    const footY = panelH / 2 - footH / 2;
    if (pages > 1) {
      const prev = retroButton(this, -panelW / 2 + 70, footY, 112, 30, "< PREV", () => { if (page > 0) this.openQuestBoard(page - 1); });
      const next = retroButton(this, -panelW / 2 + 190, footY, 112, 30, "NEXT >", () => { if (page < pages - 1) this.openQuestBoard(page + 1); });
      if (page === 0) { prev.box.setAlpha(0.35); prev.label.setAlpha(0.35); }
      if (page === pages - 1) { next.box.setAlpha(0.35); next.label.setAlpha(0.35); }
      panel.add([prev.box, prev.label, next.box, next.label]);
      panel.add(uiText(this, 0 + 40, footY, `${page + 1} / ${pages}`, { size: 16, color: COL.silver, originX: 0.5, originY: 0.5 }));
    }
    const close2 = retroButton(this, panelW / 2 - 70, footY, 112, 30, "CLOSE", () => this.closeAllPanels(), {
      fill: COL.blood, hoverFill: COL.red, border: COL.red, color: COL.rose, hoverColor: COL.white,
    });
    panel.add([close2.box, close2.label]);

    shown.forEach((q, i) => {
      const qy = -panelH / 2 + headH + cardH / 2 + i * (cardH + gap);
      const rarityColor = RARITY_COLORS[q.rarity];
      const left = -panelW / 2 + 24;

      // Check if already active
      const isActive = s.activeQuests!.some(aq => aq.id === q.id);

      // Card background: full-width interactive for accepting
      const cardFill = isActive ? COL.pine : COL.dusk;
      const cardBg = flatPanel(this, 0, qy, panelW - 24, cardH, {
        fill: cardFill, border: isActive ? COL.lime : rarityColor,
      }).setInteractive();
      panel.add(cardBg);

      if (!isActive) {
        cardBg.on("pointerover", () => cardBg.setFillStyle(COL.slate));
        cardBg.on("pointerout", () => cardBg.setFillStyle(COL.dusk));
        cardBg.on("pointerdown", () => {
          this.acceptQuest(q);
          Sfx.play("ui_select");
          this.openQuestBoard(this.questPage); // refresh panel, same page
        });
      }

      // Rarity badge
      panel.add(uiText(this, left, qy - cardH / 2 + 6, RARITY_LABELS[q.rarity], { size: 16, color: rarityColor }));

      // Title (beside the rarity)
      panel.add(uiText(this, left + 120, qy - cardH / 2 + 6, q.title.toUpperCase().slice(0, 24), {
        size: 16, color: isActive ? COL.lime : rarityColor,
      }));

      // Description: two rows of 16px, longer text is cut
      panel.add(uiText(this, left, qy - cardH / 2 + 28, q.description.slice(0, 66), {
        size: 16, color: COL.silver, maxWidth: panelW - 200,
      }));

      // Rewards
      panel.add(uiText(this, left, qy + cardH / 2 - 24, `${q.rewardGold}G  +${q.rewardXP}XP`, {
        size: 16, color: COL.gold,
      }));

      // Status label on right side
      if (isActive) {
        panel.add(uiText(this, panelW / 2 - 36, qy, "ACCEPTED", {
          size: 16, color: COL.lime, originX: 1, originY: 0.5,
        }));
      } else {
        panel.add(uiText(this, panelW / 2 - 36, qy, isTouchDevice() ? "TAP TO\nACCEPT" : "CLICK TO\nACCEPT", {
          size: 16, color: COL.cream, originX: 1, originY: 0.5, center: true,
        }));
      }
    });

    // Without this every tap target sits off its drawing by however far the tavern camera has scrolled,
    // which on a phone put the bottom row (NEXT, CLOSE) out of reach.
    pinChildrenToScreen(panel);
  }

  private acceptQuest(quest: Quest) {
    const s = this.playerStats;
    if (!s.activeQuests) s.activeQuests = [];
    if (s.activeQuests.some(q => q.id === quest.id)) return;
    quest.status = 'active';
    quest.acceptedAt = Date.now();
    s.activeQuests.push(quest);
    this.autoSave(s).catch(() => {});
  }

  private closeAllPanels() {
    if (this.questPanel) Sfx.play("ui_back");
    if (this.questPanel) { this.questPanel.destroy(); this.questPanel = undefined; }
    if (this.questBackdrop) { this.questBackdrop.destroy(); this.questBackdrop = undefined; }
  }

  // -- Portal Step - Continue or New -----------------------------------------

  private onPortalStep() {
    const hasSavedDungeon = Object.keys(this.playerStats?.savedDungeons ?? {}).length > 0;

    if (hasSavedDungeon) {
      this.showDungeonChoiceDialog();
    } else {
      this.enterDungeon(false);
    }
  }

  private showDungeonChoiceDialog() {
    if (this._dungeonChoiceOpen) return;
    this._dungeonChoiceOpen = true;

    const W = this.scale.width;
    const H = this.scale.height;
    const s = this.playerStats;
    const deepestFloor = Math.max(...Object.keys(s.savedDungeons ?? {}).map(Number));

    const dlg = this.add.container(W / 2, H / 2).setDepth(200).setScrollFactor(0);
    this._dungeonChoiceDialog = dlg;

    dlg.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.55));
    dlg.add(flatPanel(this, 0, 0, 640, 340, { fill: COL.ink, border: COL.violet, alpha: 0.97 }));
    dlg.add(uiText(this, 0, -132, 'DUNGEON ENTRANCE', { size: 24, color: COL.orchid, originX: 0.5, originY: 0.5 }));
    dlg.add(uiText(this, 0, -96, `ACTIVE EXPEDITION - FLOOR ${deepestFloor}`, { size: 16, color: COL.silver, originX: 0.5, originY: 0.5 }));

    // Continue button
    const contBg = flatPanel(this, -160, 20, 280, 150, { fill: COL.navy, border: COL.sky }).setInteractive();
    dlg.add(contBg);
    dlg.add(uiText(this, -160, -30, 'CONTINUE', { size: 24, color: COL.sky, originX: 0.5, originY: 0.5 }));
    dlg.add(uiText(this, -160, 20, [
      `RESUME FLOOR ${deepestFloor}`,
      'STATE KEPT AS',
      'YOU LEFT IT',
    ].join('\n'), { size: 16, color: COL.ice, originX: 0.5, originY: 0, center: true }));
    contBg.on('pointerover', () => contBg.setFillStyle(COL.blue));
    contBg.on('pointerout', () => contBg.setFillStyle(COL.navy));
    contBg.on('pointerdown', () => { this.closeDungeonChoice(); this.enterDungeon(true); });

    // New dungeon button
    const newBg = flatPanel(this, 160, 20, 280, 150, { fill: COL.plum, border: COL.orchid }).setInteractive();
    dlg.add(newBg);
    dlg.add(uiText(this, 160, -30, 'NEW DUNGEON', { size: 24, color: COL.orchid, originX: 0.5, originY: 0.5 }));
    dlg.add(uiText(this, 160, 20, [
      'FRESH FROM FLOOR 1',
      'ALL FLOORS RESET',
      'KEEP GEAR + LEVELS',
    ].join('\n'), { size: 16, color: COL.rose, originX: 0.5, originY: 0, center: true }));
    newBg.on('pointerover', () => newBg.setFillStyle(COL.violet));
    newBg.on('pointerout', () => newBg.setFillStyle(COL.plum));
    newBg.on('pointerdown', () => { this.closeDungeonChoice(); this.enterDungeon(false); });

    // A way out for a touch screen (Esc does the same)
    const closeBtn = retroButton(this, 0, 140, 200, 32, 'CLOSE (ESC)', () => this.closeDungeonChoice());
    dlg.add(closeBtn.box);
    dlg.add(closeBtn.label);
    pinChildrenToScreen(dlg); // tap targets follow the drawing, not the camera (see openQuestBoard)
  }

  private closeDungeonChoice() {
    this._dungeonChoiceDialog?.destroy();
    this._dungeonChoiceDialog = undefined;
    this._dungeonChoiceOpen = false;
  }

  // -- Enter Dungeon ---------------------------------------------------------

  /** @param continueSaved - true = resume saved dungeon, false = fresh generation */
  private enterDungeon(continueSaved: boolean) {
    if (this._enteringDungeon) return;
    this._enteringDungeon = true;

    const persistedStats = this.player.getSerializable();
    persistedStats.saveSlot = this.saveSlot;

    if (!continueSaved) {
      // Clear all saved dungeon floors - fresh generation
      persistedStats.savedDungeons = {};
      persistedStats.floor = 1;
    } else {
      // Resume deepest explored floor
      const floors = Object.keys(persistedStats.savedDungeons ?? {}).map(Number);
      persistedStats.floor = floors.length > 0 ? Math.max(...floors) : 1;
    }

    this.autoSave(persistedStats).catch(() => {});

    // Gather special room tags from active quests
    const specialRoomTags = getActiveSpecialRoomTags(persistedStats.activeQuests ?? []);

    this.cameras.main.fade(400, 0, 0, 0, false, (_cam: Phaser.Cameras.Scene2D.Camera, t: number) => {
      if (t === 1) {
        this.scene.start("GameScene", {
          floor: persistedStats.floor,
          persistedStats,
          saveSlot: this.saveSlot,
          specialRoomTags,
        });
      }
    });
  }

  private async autoSave(stats: PlayerStats) {
    // Server when signed in, this device otherwise (SaveStore decides).
    await saveGame(this.saveSlot, stats);
  }

  // -- HUD Events ------------------------------------------------------------

  private emitHUD() {
    const s = this.playerStats;
    if (!s) return;
    this.events.emit("hud:update", {
      hp: s.hp, maxHp: s.maxHp,
      attack: s.attack, defense: s.defense,
      level: s.level, xp: s.xp, xpToNext: s.xpToNext,
      floor: 0, kills: 0,
      mana: s.mana, maxMana: s.maxMana,
      classKey: s.classKey,
      name: s.name,
      effects: s.effects,
      spellKeys: [],
      spellCooldowns: [],
      spellManaCosts: [],
      potions: s.potions,
      manaPotions: s.manaPotions,
      gold: s.gold,
      activeQuests: s.activeQuests,
      completedQuests: s.completedQuests,
      inventory: s.inventory,
      equippedWeaponLabel: s.equippedWeaponLabel,
      equippedArmorLabel: s.equippedArmorLabel,
    });
  }
}
