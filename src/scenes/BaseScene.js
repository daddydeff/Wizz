import Phaser from "phaser";
import { MUTE_KEY } from "./PreloadScene";
import { TEXT_STYLE, HOVER_STYLE, textStyle } from "./textStyles";

// Options a scene can pass in its config:
//   canGoBack: show a back button (Esc too, unless pausable)
//   pausable: Esc is handled by the scene itself (to pause)
//   scrollingBackground: background that scrolls sideways
//   overlay: draw nothing underneath (for scenes shown on top of another)
class BaseScene extends Phaser.Scene {
  constructor(key, config) {
    super(key, config);
    this.config = config;
    this.screenCenter = [config.width / 2, config.height / 2];
  }

  create() {
    if (this.config.scrollingBackground) {
      // bg.png is mirror-symmetric, so its left and right edges line up
      // and it can repeat sideways without a visible seam
      this.background = this.add
        .tileSprite(0, 0, this.config.width, this.config.height, "bg")
        .setOrigin(0);
    } else if (!this.config.overlay) {
      this.add.image(0, 0, "bg").setOrigin(0);
    }

    if (this.config.canGoBack) {
      this.add
        .image(30, 30, "back")
        .setOrigin()
        .setScale(2)
        .setInteractive({ useHandCursor: true })
        .on("pointerup", () => this.goBack());

      if (!this.config.pausable) {
        this.input.keyboard.on("keydown-ESC", () => this.goBack());
      }
    }

    this.input.keyboard.on("keydown-M", () => this.toggleMute());
  }

  goBack() {
    this.sound.play("click");
    // MenuScene switches the music back to the menu track
    this.scene.start("MenuScene");
  }

  // Only one music track plays at a time, shared by all scenes.
  // Asking for the track that is already playing leaves it alone.
  playMusicTrack(key) {
    const current = this.game.music;
    if (current && current.key === key && current.isPlaying) return;

    if (current) current.destroy();
    this.game.music = this.sound.add(key, { loop: true });
    this.game.music.play();
  }

  // The game keeps its own copy of the mute setting: reading
  // this.sound.mute right after setting it can return the old value,
  // because Web Audio applies the change asynchronously
  toggleMute() {
    const muted = !this.game.muted;
    this.game.muted = muted;
    this.sound.mute = muted;
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    this.showToast(muted ? "Sound off" : "Sound on");
  }

  // A short message at the bottom of the screen that fades away
  showToast(message) {
    if (this.toast) this.toast.destroy();
    this.toast = this.add
      .text(
        this.screenCenter[0],
        this.config.height - 40,
        message,
        textStyle({ fontSize: "36px" })
      )
      .setOrigin(0.5)
      .setDepth(100);
    this.tweens.add({
      targets: this.toast,
      alpha: 0,
      delay: 900,
      duration: 400,
    });
  }

  // A vertical list of choices, usable with the mouse or the keyboard
  // (Up/Down or W/S to move, Enter or Space to choose).
  // onSelect is called with the chosen menu item.
  createMenu(menu, onSelect, layout = {}) {
    const {
      x = this.screenCenter[0],
      y = this.screenCenter[1],
      spacing = 100,
      style = TEXT_STYLE,
    } = layout;

    this.menuItems = menu.map((menuItem, i) => {
      const textGO = this.add
        .text(x, y + i * spacing, menuItem.text, style)
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });

      // A mouse resting over an item shouldn't steal the keyboard's
      // selection, so hover only counts once the mouse has moved
      textGO.on("pointerover", () => {
        if (this.usingMouse) this.highlightMenuItem(i);
      });
      textGO.on("pointerup", () => {
        this.highlightMenuItem(i);
        this.chooseMenuItem();
      });
      return { ...menuItem, textGO, style };
    });
    this.menuIndex = -1;
    this.menuChosen = false;
    this.usingMouse = false;
    this.onMenuSelect = onSelect;
    this.input.on("pointermove", () => {
      this.usingMouse = true;
    });

    const move = (step) => {
      this.usingMouse = false;
      const count = this.menuItems.length;
      const from = this.menuIndex < 0 ? (step > 0 ? -1 : count) : this.menuIndex;
      this.highlightMenuItem((from + step + count) % count);
    };
    const keyboard = this.input.keyboard;
    ["UP", "W"].forEach((key) => keyboard.on(`keydown-${key}`, () => move(-1)));
    ["DOWN", "S"].forEach((key) =>
      keyboard.on(`keydown-${key}`, () => move(1))
    );
    ["ENTER", "SPACE"].forEach((key) =>
      keyboard.on(`keydown-${key}`, () => this.chooseMenuItem())
    );
  }

  highlightMenuItem(index) {
    this.menuIndex = index;
    this.menuItems.forEach((item, i) => {
      const selected = i === index;
      item.textGO
        .setStyle(selected ? HOVER_STYLE : item.style)
        .setScale(selected ? 1.08 : 1);
    });
  }

  chooseMenuItem() {
    // Keys pressed in the same frame can arrive after the scene has
    // already started switching, so only the first choice counts
    if (this.menuIndex < 0 || this.menuChosen) return;
    this.menuChosen = true;
    this.sound.play("click");
    this.onMenuSelect(this.menuItems[this.menuIndex]);
  }
}

export default BaseScene;
