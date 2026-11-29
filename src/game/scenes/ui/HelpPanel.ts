/** The title screen's HOW TO PLAY list, readable mid-game from the pause menu. */
import * as Phaser from "phaser";
import { HOW_TO_PLAY, HOW_TO_PLAY_TOUCH } from "../MainMenuScene";
import { isTouchDevice } from "../../touch";
import { PanelBase } from "./PanelBase";
import { UI, label } from "./theme";

export class HelpPanel extends PanelBase {
  constructor(scene: Phaser.Scene, close: () => void) {
    super(scene, 40, 50, 880, 540, "HOW TO PLAY", UI.silver, close);
  }

  protected build(): void {
    const touch = isTouchDevice();
    (touch ? HOW_TO_PLAY_TOUCH : HOW_TO_PLAY).forEach(([keys, what], i) => {
      const y = this.y + 44 + i * 30;
      this.dyn.add(label(this.scene, this.x + 20, y, keys, { color: UI.gold }));
      this.dyn.add(label(this.scene, this.x + 250, y, what, { color: UI.silver }));
    });
    this.dyn.add(label(this.scene, this.x + 20, this.y + this.h - 24, touch ? "CLOSE GOES BACK TO THE GAME." : "ESC OR X GOES BACK TO THE GAME.", { color: UI.grey }));
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.code === "Escape") this.onClose();
  }
}
