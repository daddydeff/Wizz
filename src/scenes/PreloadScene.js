import Phaser from "phaser";

const MUTE_KEY = "wizz-muted";
const VOLUME_KEY = "wizz-volume";
const DEFAULT_VOLUME = 0.8;

class PreloadScene extends Phaser.Scene {
  constructor() {
    super("PreloadScene");
  }

  preload() {
    this.load.image("bg", "assets/bg.png");
    // Made from TitleScreen.png by tools/title_background.py; the menu
    // draws the logo (tools/logo.py) on top so it can shine
    this.load.image("titleBackground", "assets/TitleBackground.png");
    this.load.image("logo", "assets/Logo.png");
    this.load.image("back", "assets/back.png");
    // Magic crystals placed by attacks
    this.load.image("p1-crystal", "assets/crystal_purple.png");
    this.load.image("p2-crystal", "assets/crystal_green.png");
    //Music
    this.load.audio("menuMusic", "assets/music/menu.mp3");
    this.load.audio("playMusic", "assets/music/play.mp3");
    // Sound Effects
    this.load.audio("birdFlap", "assets/soundEffects/birdFlap.mp3");
    this.load.audio("blockHit", "assets/soundEffects/blockHit.mp3");
    this.load.audio("blockPlaced", "assets/soundEffects/blockPlaced.mp3");
    this.load.audio("wallHit", "assets/soundEffects/wallHit.mp3");
    this.load.audio("click", "assets/soundEffects/click.mp3");

    // Wizards: player 2's green sheets are made by tools/recolor.py
    const frame = { frameWidth: 32, frameHeight: 32 };
    this.load.spritesheet("p1-idle", "assets/idle.png", frame);
    this.load.spritesheet("p1-attack", "assets/attack.png", frame);
    this.load.spritesheet("p2-idle", "assets/idle_green.png", frame);
    this.load.spritesheet("p2-attack", "assets/attack_green.png", frame);
  }

  create() {
    this.createAnimations();
    this.createSparkTexture();
    this.createMistTexture();
    this.game.muted = localStorage.getItem(MUTE_KEY) === "1";
    this.sound.mute = this.game.muted;
    const saved = parseFloat(localStorage.getItem(VOLUME_KEY));
    this.game.volume = Number.isFinite(saved) ? Phaser.Math.Clamp(saved, 0, 1) : DEFAULT_VOLUME;
    this.sound.volume = this.game.volume;

    // Text drawn before the font loads would use a fallback font
    document.fonts
      .load('64px "Jacquard 12"')
      .catch(() => {})
      .then(() => this.scene.start("MenuScene"));
  }

  // Animations are global, so every scene can use these
  createAnimations() {
    ["p1", "p2"].forEach((id) => {
      this.anims.create({
        key: `${id}-idle`,
        frames: this.anims.generateFrameNumbers(`${id}-idle`, {
          start: 0,
          end: 3,
        }),
        frameRate: 8,
        repeat: -1,
      });
      this.anims.create({
        key: `${id}-attack`,
        frames: this.anims.generateFrameNumbers(`${id}-attack`, {
          start: 0,
          end: 6,
        }),
        frameRate: 16,
        repeat: 0,
      });
    });
  }

  // A 2x2 white square for sparkles and bursts, tinted when used
  createSparkTexture() {
    this.make
      .graphics({ add: false })
      .fillStyle(0xffffff)
      .fillRect(0, 0, 2, 2)
      .generateTexture("spark", 2, 2);
  }

  // A soft white puff for the mist around crystals, tinted when used.
  // Stacked see-through circles make it thickest in the middle.
  createMistTexture() {
    const graphics = this.make.graphics({ add: false });
    [8, 6, 4, 2].forEach((radius) =>
      graphics.fillStyle(0xffffff, 0.25).fillCircle(8, 8, radius)
    );
    graphics.generateTexture("mist", 16, 16);
  }
}

export { MUTE_KEY, VOLUME_KEY };
export default PreloadScene;
