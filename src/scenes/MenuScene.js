import Phaser from "phaser";
import BaseScene from "./BaseScene";
import { textStyle } from "./textStyles";

// Logo.png is drawn small (tools/logo.py) and shown at this scale
const LOGO_SCALE = 8;
// Where the old logo was painted on the title screen
const LOGO_POSITION = { x: 340, y: 162 };
const SHINE_EVERY = 3200; // ms from one sweep of light to the next
const TWINKLE_EVERY = 420; // ms between twinkles

class MenuScene extends BaseScene {
  constructor(config) {
    super("MenuScene", config);

    this.menu = [
      { scene: "PlayScene", text: "Play", data: { mode: "pvp" } },
      { scene: "PlayScene", text: "VS CPU", data: { mode: "cpu" } },
      { scene: "OnlineScene", text: "Online" },
      { scene: "TutorialScene", text: "Tutorial" },
      { scene: "CreditsScene", text: "Credits" },
    ];
  }

  create() {
    super.create();
    this.createTitleScreen();
    this.createLogo();

    this.playMusicTrack("menuMusic");

    // Under the logo, in the open sky left of the castle
    const x = 345;
    this.createMenu(this.menu, (item) => this.scene.start(item.scene, item.data), {
      x,
      y: 300,
      spacing: 76,
      style: textStyle({ fontSize: "72px" }),
    });

    this.add
      .text(
        x,
        this.config.height - 40,
        "Up/Down or W/S to choose · Enter to select · M to mute",
        textStyle({ fontSize: "26px", strokeThickness: 6 })
      )
      .setOrigin(0.5);

    // Bottom right, on the dark hillside under the castle
    this.createVolumeSlider(this.config.width - 330, this.config.height - 42);
  }

  createTitleScreen() {
    const title = this.add.image(...this.screenCenter, "titleBackground");
    // Cover the whole screen, cropping the sides evenly
    title.setScale(
      Math.max(
        this.config.width / title.width,
        this.config.height / title.height
      )
    );
  }

  // The logo drops in, floats gently and shines: a band of light sweeps
  // across it every few seconds, and little stars twinkle on its rim
  createLogo() {
    const { x, y } = LOGO_POSITION;
    const logo = this.add.image(x, y, "logo").setScale(LOGO_SCALE);
    const floating = [logo];

    // The band of light is cut to the logo's shape with a mask, which
    // needs WebGL. Without it, the logo only twinkles.
    if (this.game.renderer.type === Phaser.WEBGL) {
      const shine = this.createShine(logo);
      floating.push(shine);
    }

    this.tweens.add({
      targets: floating,
      y: { from: y - 40, to: y },
      alpha: { from: 0, to: 1 },
      duration: 700,
      ease: "Back.easeOut",
      onComplete: () =>
        this.tweens.add({
          targets: floating,
          y: y + 6,
          duration: 1800,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        }),
    });

    this.createTwinkles(logo);
  }

  createShine(logo) {
    if (!this.textures.exists("logoShine")) this.createShineTexture(logo.height);
    const shine = this.add
      .image(0, logo.y, "logoShine")
      .setScale(LOGO_SCALE)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.7);
    shine.setMask(logo.createBitmapMask());

    const half = (logo.displayWidth + shine.displayWidth) / 2;
    this.tweens.add({
      targets: shine,
      x: { from: logo.x - half, to: logo.x + half },
      duration: 900,
      ease: "Sine.easeInOut",
      delay: 500,
      repeat: -1,
      repeatDelay: SHINE_EVERY - 900,
    });
    return shine;
  }

  // A slanted stripe of light with a thinner one trailing it, in the
  // logo's own big pixels
  createShineTexture(height) {
    const stripes = [
      [0, 0.5],
      [1, 1],
      [2, 1],
      [3, 0.5],
      [6, 0.6],
    ];
    const slant = Math.ceil(height / 2);
    const width = 7 + slant;
    const graphics = this.make.graphics({ add: false });
    for (let row = 0; row < height; row += 1) {
      const offset = Math.floor((height - 1 - row) / 2);
      stripes.forEach(([column, alpha]) =>
        graphics.fillStyle(0xffffff, alpha).fillRect(offset + column, row, 1, 1)
      );
    }
    graphics.generateTexture("logoShine", width, height);
  }

  createTwinkles(logo) {
    if (!this.textures.exists("twinkle")) {
      // A small four-pointed star
      this.make
        .graphics({ add: false })
        .fillStyle(0xffffff)
        .fillRect(2, 0, 1, 5)
        .fillRect(0, 2, 5, 1)
        .generateTexture("twinkle", 5, 5);
    }

    // The bright pixels on the logo's rim, where twinkles may appear
    const spots = [];
    for (let py = 0; py < logo.height; py += 1) {
      for (let px = 0; px < logo.width; px += 1) {
        const { r, g, b, a } = this.textures.getPixel(px, py, "logo");
        if (a > 200 && r + g + b > 600) spots.push([px, py]);
      }
    }
    if (!spots.length) return;

    const twinkle = () => {
      const [px, py] = Phaser.Utils.Array.GetRandom(spots);
      const star = this.add
        .image(
          logo.x + (px + 0.5 - logo.width / 2) * LOGO_SCALE,
          logo.y + (py + 0.5 - logo.height / 2) * LOGO_SCALE,
          "twinkle"
        )
        .setScale(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(Phaser.Utils.Array.GetRandom([0xffffff, 0xf1e2ff, 0xc79bff]));
      this.tweens.add({
        targets: star,
        scale: Phaser.Math.Between(3, 5),
        angle: 90,
        duration: 350,
        yoyo: true,
        ease: "Sine.easeOut",
        onComplete: () => star.destroy(),
      });
    };
    this.time.addEvent({ delay: TWINKLE_EVERY, loop: true, callback: twinkle });
  }
}

export default MenuScene;
