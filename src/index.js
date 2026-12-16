import Phaser from "phaser";
import PlayScene from "./scenes/PlayScene";
import MenuScene from "./scenes/MenuScene";
import PreloadScene from "./scenes/PreloadScene";
import TutorialScene from "./scenes/TutorialScene";
import CreditsScene from "./scenes/CreditsScene";
import PauseScene from "./scenes/PauseScene";
import OnlineScene from "./scenes/OnlineScene";

// The size bg.png and TitleScreen.png were drawn at. The canvas is scaled
// to fit the browser window.
const WIDTH = 1280;
const HEIGHT = 720;

const SHARED_CONFIG = {
  width: WIDTH,
  height: HEIGHT,
};

const Scenes = [
  PreloadScene,
  MenuScene,
  PlayScene,
  TutorialScene,
  CreditsScene,
  PauseScene,
  OnlineScene,
];

const createScene = (Scene) => new Scene(SHARED_CONFIG);

const initScenes = () => Scenes.map(createScene);

const config = {
  type: Phaser.AUTO,
  ...SHARED_CONFIG,
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: "arcade",
    arcade: {
      gravity: {
        y: 600,
        x: 0,
      },
      debug: false,
    },
  },
  scene: initScenes(),
};

new Phaser.Game(config);
