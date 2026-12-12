import BaseScene from "./BaseScene";
import { textStyle, PLAYER_COLORS } from "./textStyles";

const CONTROLS = {
  p1: [
    ["A", "Fly left"],
    ["D", "Fly right"],
    ["S", "Cast crystal"],
  ],
  p2: [
    ["J", "Fly left"],
    ["L", "Fly right"],
    ["K", "Cast crystal"],
  ],
};

const RULES = [
  "Make your rival touch your crystal, or fly off the screen.",
  "You can pass through your own crystal.",
  "Crystals fade after 3 seconds.",
  "First to win 3 rounds wins the match!",
];

class TutorialScene extends BaseScene {
  constructor(config) {
    super("TutorialScene", { ...config, canGoBack: true });
  }

  create() {
    super.create();
    const { width } = this.config;

    this.add
      .text(width / 2, 70, "How to play", textStyle({ fontSize: "96px" }))
      .setOrigin(0.5);

    this.createPlayerColumn("p1", width * 0.27, "Player 1", "right");
    this.createPlayerColumn("p2", width * 0.73, "Player 2", "left");

    // Example crystals between the two columns
    this.add.image(width / 2 - 45, 270, "p1-crystal").setScale(3);
    this.add.image(width / 2 + 45, 270, "p2-crystal").setScale(3);

    RULES.forEach((rule, i) => {
      this.add
        .text(width / 2, 470 + i * 52, rule, textStyle({ fontSize: "40px" }))
        .setOrigin(0.5);
    });

    this.add
      .text(
        width / 2,
        this.config.height - 28,
        "P or Esc pauses a match · M mutes",
        textStyle({ fontSize: "26px", strokeThickness: 6 })
      )
      .setOrigin(0.5);
  }

  createPlayerColumn(id, x, title, facing) {
    const { name, text } = PLAYER_COLORS[id];
    this.add
      .text(x, 160, `${title} (${name})`, textStyle({ fontSize: "52px", fill: text }))
      .setOrigin(0.5);

    // idle.png faces left, so flip to face right
    this.add
      .sprite(x - 150, 290, `${id}-idle`)
      .setScale(4)
      .setFlipX(facing === "right")
      .play(`${id}-idle`);

    CONTROLS[id].forEach(([key, action], i) => {
      const y = 230 + i * 56;
      this.add
        .text(x - 70, y, key, textStyle({ fontSize: "48px", fill: text }))
        .setOrigin(0.5);
      this.add
        .text(x - 30, y, action, textStyle({ fontSize: "44px" }))
        .setOrigin(0, 0.5);
    });
  }
}

export default TutorialScene;
