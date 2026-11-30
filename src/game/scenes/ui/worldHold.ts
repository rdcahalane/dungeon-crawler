/**
 * When the dungeon holds still. Nothing may hurt a hero whose view is covered, so every panel and every dialog
 * freezes play until it is closed. Phaser-free, so it is tested.
 */

export type Panel = "inventory" | "spellbook" | "quest" | "shop" | "inn" | "menu" | "help";

/** The HUD panels: any one of them stops the dungeon. The menu and its help page are the pause, so they hush it too. */
export function panelHold(open: readonly Panel[]): { world: boolean; sound: boolean } {
  return { world: open.length > 0, sound: open.includes("menu") || open.includes("help") };
}

/** A dialog drawn inside the dungeon itself: a clue, riddle or offering, the rest choice, a boon or a shrine. */
export function dialogOpen(ctx: {
  modalOpen?: boolean; rooms?: { isModalOpen?: boolean }; floor?: { restDialogOpen?: boolean };
}): boolean {
  return ctx.modalOpen === true || ctx.rooms?.isModalOpen === true || ctx.floor?.restDialogOpen === true;
}
