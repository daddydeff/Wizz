import BaseScene from "./BaseScene";
import { textStyle } from "./textStyles";

const THANKS = [
  "Filip Jerga, for teaching me the basics of Phaser 3",
  "Jacquard 12 font by The Soft Type Project (SIL Open Font License)",
  "Made with Phaser 3",
];

class CreditsScene extends BaseScene {
  constructor(config) {
    super("CreditsScene", { ...config, canGoBack: true });
  }

  create() {
    super.create();
    const { width, height } = this.config;

    this.add
      .text(width / 2, 110, "I would like to thank", textStyle({ fontSize: "84px" }))
      .setOrigin(0.5);

    THANKS.forEach((line, i) => {
      this.add
        .text(width / 2, 260 + i * 66, line, textStyle({ fontSize: "42px" }))
        .setOrigin(0.5);
    });

    this.add
      .text(width / 2, height - 170, "Developed by Deff", textStyle({ fontSize: "84px" }))
      .setOrigin(0.5);
    this.add
      .text(
        width / 2,
        height - 90,
        "Sprites, animations and music by Deff",
        textStyle({ fontSize: "44px" })
      )
      .setOrigin(0.5);

    // The two wizards on either side of the signature
    this.add.sprite(width / 2 - 420, height - 130, "p1-idle").setScale(4).setFlipX(true).play("p1-idle");
    this.add.sprite(width / 2 + 420, height - 130, "p2-idle").setScale(4).play("p2-idle");
  }
}

export default CreditsScene;
