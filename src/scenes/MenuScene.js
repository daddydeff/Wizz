import BaseScene from "./BaseScene";
import { textStyle } from "./textStyles";

class MenuScene extends BaseScene {
  constructor(config) {
    super("MenuScene", config);

    this.menu = [
      { scene: "PlayScene", text: "Play", data: { mode: "pvp" } },
      { scene: "PlayScene", text: "VS CPU", data: { mode: "cpu" } },
      { scene: "TutorialScene", text: "Tutorial" },
      { scene: "CreditsScene", text: "Credits" },
    ];
  }

  create() {
    super.create();
    this.createTitleScreen();

    this.playMusicTrack("menuMusic");

    // Under the logo, in the open sky left of the castle
    const x = 345;
    this.createMenu(this.menu, (item) => this.scene.start(item.scene, item.data), {
      x,
      y: 320,
      spacing: 88,
      style: textStyle({ fontSize: "80px" }),
    });

    this.add
      .text(
        x,
        this.config.height - 40,
        "Arrows or W/S to choose · Enter to select · M to mute",
        textStyle({ fontSize: "26px", strokeThickness: 6 })
      )
      .setOrigin(0.5);
  }

  createTitleScreen() {
    const title = this.add.image(...this.screenCenter, "titleScreen");
    // Cover the whole screen, cropping the sides evenly
    title.setScale(
      Math.max(
        this.config.width / title.width,
        this.config.height / title.height
      )
    );
  }
}

export default MenuScene;
