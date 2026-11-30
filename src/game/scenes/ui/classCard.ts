/** Layout of the text on a class card (character creation, step 2). Offsets are from the card's top edge. */
export const CLASS_CARD = {
  cols: 16,
  gearY: 226,
  gearLines: 4,
  /** The ability text starts here and must hold the longest ability whole, ending above the fit line. */
  abilityY: 300,
  abilityLines: 5,
  fitY: 396,
} as const;
