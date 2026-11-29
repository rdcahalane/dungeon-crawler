/**
 * What the tavern's patrons say when you talk to them. Small talk and the odd pointer; the real gossip
 * (rumours about the next floor) still costs a drink at the bar.
 */

export const PATRON_LINES: Record<string, readonly string[]> = {
  "Grizzled Knight": [
    "Keep your shield up\nand your torch lit.",
    "Fight in doorways.\nOne at a time is fair.",
    "Rest before the stairs.\nThe deep floors bite.",
  ],
  "Shadowy Rogue": [
    "Chests bite, friend.\nSome have teeth.",
    "Search the walls.\nNot every door shows.",
    "Gold is heavy.\nSo is a coffin.",
  ],
  "Old Sage": [
    "Strength for fighters,\nwits for wizards.",
    "Read every inscription.\nSome are instructions.",
    "The innkeeper hears\neverything. For a drink.",
  ],
  "Wandering Priest": [
    "Drink a potion before\nyou need two.",
    "The dead walk below.\nA cleric can turn them.",
    "Bless you. That is free.\nHealing is not.",
  ],
  "Weary Traveler": [
    "Check the notice board.\nQuests pay well.",
    "I went down once.\nOnce was enough.",
    "Buy the innkeeper a drink\nfor the real gossip.",
  ],
};

/** The `n`th thing a patron says (it cycles), or a shrug for anyone without lines. */
export function patronLine(name: string, n: number): string {
  const lines = PATRON_LINES[name];
  if (!lines || lines.length === 0) return "...";
  return lines[((n % lines.length) + lines.length) % lines.length];
}
