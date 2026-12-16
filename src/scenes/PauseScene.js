import BaseScene from "./BaseScene";
import { textStyle } from "./textStyles";

// Shown on top of the paused PlayScene
class PauseScene extends BaseScene {
  constructor(config) {
    super("PauseScene", { ...config, overlay: true });

    this.menu = [
      { action: "continue", text: "Continue" },
      { action: "quit", text: "Quit to menu" },
    ];
  }

  create() {
    super.create();

    this.add
      .rectangle(0, 0, this.config.width, this.config.height, 0x000000, 0.6)
      .setOrigin(0);
    this.add
      .text(
        this.screenCenter[0],
        this.screenCenter[1] - 140,
        "Paused",
        textStyle({ fontSize: "120px" })
      )
      .setOrigin(0.5);

    this.createMenu(this.menu, (item) => this.handleChoice(item), {
      y: this.screenCenter[1] + 10,
    });
    this.highlightMenuItem(0);
    this.createVolumeSlider(this.screenCenter[0] - 90, this.screenCenter[1] + 230);

    ["ESC", "P"].forEach((key) =>
      this.input.keyboard.on(`keydown-${key}`, () => this.resumeGame())
    );

    // Quieter music while paused
    if (this.game.music) this.game.music.setVolume(0.4);
  }

  handleChoice(item) {
    if (item.action === "continue") {
      this.resumeGame();
    } else {
      if (this.game.music) this.game.music.setVolume(1);
      this.scene.stop("PlayScene");
      this.scene.start("MenuScene");
    }
  }

  resumeGame() {
    if (this.game.music) this.game.music.setVolume(1);
    this.scene.stop();
    this.scene.resume("PlayScene");
  }
}

export default PauseScene;
