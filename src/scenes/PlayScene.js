import Phaser from "phaser";
import BaseScene from "./BaseScene";
import { textStyle, PLAYER_COLORS } from "./textStyles";
import CpuController, { CPU_PROFILES } from "./CpuController";

// Best of 5: the first player to win 3 rounds wins the match
const ROUNDS_TO_WIN = 3;
const COUNTDOWN = ["3", "2", "1", "Start!"];
const BG_SCROLL_SPEED = 25; // pixels per second

const FLAP_VELOCITY = { x: 150, y: -400 };
const ATTACK_COOLDOWN = 600; // ms between attacks
const CRYSTAL_LIFETIME = 3000; // ms before a crystal fades away
const CRYSTAL_DISTANCE = 80; // from the wizard to the crystal's centre
// Cooldown bar above each wizard, in pixels
const COOLDOWN_BAR = { width: 48, height: 8, gap: 14 };
// A player is out once the centre of their body is this far past an edge.
// Raise it to make the arena more forgiving, lower it to make it harsher.
const EDGE_GRACE = 0;
// Online: how often the host sends where both wizards are, in ms
const STATE_INTERVAL = 40;
// Online: a guest further than this from the host's position jumps
// straight there; closer, it slides part of the way each update
const SNAP_DISTANCE = 80;
const CORRECTION = 0.5;

// Both players work the same way; only these settings differ.
// crystalSide: -1 places crystals to the left, 1 to the right.
// detune: shifts the pitch of their sounds so the players sound different.
const PLAYERS = [
  {
    id: "p1",
    keys: { left: "A", right: "D", attack: "S" },
    spawnX: 0.1,
    facing: "right",
    crystalSide: -1,
    detune: 0,
  },
  {
    id: "p2",
    keys: { left: "J", right: "L", attack: "K" },
    spawnX: 0.9,
    facing: "left",
    crystalSide: 1,
    detune: 300,
  },
];

class PlayScene extends BaseScene {
  constructor(config) {
    super("PlayScene", {
      ...config,
      canGoBack: true,
      pausable: true,
      scrollingBackground: true,
    });

    // Kept outside init() so the background doesn't jump between rounds
    this.bgScrollX = 0;
  }

  // data comes from scene.restart() between rounds; starting the scene
  // from the menu passes only the mode, which begins a new match.
  // mode: "pvp" for two players, "cpu" for player 1 against the computer,
  // "online" for two computers. Online, the host plays player 1 and runs
  // the game; the guest plays player 2, sends its key presses to the host
  // and shows what the host tells it.
  init(data) {
    this.mode = data.mode || "pvp";
    this.difficulty = data.difficulty || "medium";
    this.role = data.role || null; // "host" or "guest" online
    this.session = data.session || null;
    this.score = data.score || { p1: 0, p2: 0 };
    this.round = data.round || 1;
    this.roundActive = false; // players can move
    this.roundOver = false; // the round has been decided
    this.matchOver = false;
    this.nextStateAt = 0;
  }

  get isHost() {
    return this.role === "host";
  }

  get isGuest() {
    return this.role === "guest";
  }

  create() {
    super.create();
    // Music keeps playing between rounds instead of restarting
    this.playMusicTrack("playMusic");

    this.players = PLAYERS.map((def) => this.createPlayer(def));
    this.players.forEach((player) => {
      // Touching the other player's crystal loses the round;
      // you can pass through your own. Online, only the host decides.
      if (!this.isGuest) {
        this.physics.add.overlap(player.crystal, this.opponentOf(player).sprite, () =>
          this.endRound(player, "crystal")
        );
      }
      // In VS CPU mode the computer plays player 2, so J/L/K do nothing
      if (this.isLocal(player)) this.handleInputs(player);
    });
    this.cpu =
      this.mode === "cpu"
        ? new CpuController(this, this.players[1], {
            profile: CPU_PROFILES[this.difficulty],
            flapVelocity: FLAP_VELOCITY,
            crystalDistance: CRYSTAL_DISTANCE,
          })
        : null;

    this.burst = this.add.particles("spark").createEmitter({
      speed: { min: 120, max: 380 },
      angle: { min: 0, max: 360 },
      scale: { start: 3, end: 0 },
      lifespan: 700,
      on: false,
    });

    this.createScoreText();
    if (this.session) {
      // Online the game can't pause for one player: Esc leaves instead
      this.input.keyboard.on("keydown-ESC", () => this.goBack());
      this.listenToSession();
    } else {
      ["ESC", "P"].forEach((key) =>
        this.input.keyboard.on(`keydown-${key}`, () => this.pauseGame())
      );
    }

    if (!this.roundOver) this.startCountdown();
  }

  // Online

  listenToSession() {
    const { session } = this;
    // It may have dropped while the scene was restarting
    if (session.closed) {
      this.connectionLost();
      return;
    }
    session.onMessage = (msg) =>
      this.isHost ? this.handleGuestMessage(msg) : this.handleHostMessage(msg);
    session.onClose = () => this.connectionLost();
    this.events.once("shutdown", () => {
      session.onMessage = null;
      session.onClose = null;
    });
  }

  // Only the host sends: what happened in its game, for the guest to show
  broadcast(msg) {
    if (this.isHost) this.session.send(msg);
  }

  // The guest's key presses, played as player 2
  handleGuestMessage(msg) {
    if (msg.t !== "input") return;
    const guest = this.players[1];
    if (msg.action === "flap") this.flap(guest, msg.dir);
    else if (msg.action === "attack") this.attack(guest);
    else if (msg.action === "rematch" && this.matchOver) this.restartWith(this.modeData);
  }

  handleHostMessage(msg) {
    const player = this.players.find((p) => p.id === msg.id);
    switch (msg.t) {
      case "state":
        this.applyState(msg.p);
        break;
      case "flap":
        this.showFlap(player, msg.dir);
        break;
      case "attack":
        this.showAttack(player, msg.x, msg.y);
        break;
      case "endRound":
        this.endRound(player || null, msg.cause);
        break;
      case "restart":
        this.scene.restart({ ...this.modeData, score: msg.score, round: msg.round });
        break;
      default:
    }
  }

  sendState() {
    this.broadcast({
      t: "state",
      p: this.players.map(({ sprite }) => [
        Math.round(sprite.x),
        Math.round(sprite.y),
        Math.round(sprite.body.velocity.x),
        Math.round(sprite.body.velocity.y),
      ]),
    });
  }

  // Move both wizards toward where the host has them. Physics keeps
  // running on the guest, so they move smoothly between updates.
  applyState(positions) {
    positions.forEach(([x, y, vx, vy], i) => {
      const { sprite } = this.players[i];
      const far = Phaser.Math.Distance.Between(sprite.x, sprite.y, x, y) > SNAP_DISTANCE;
      const t = far ? 1 : CORRECTION;
      sprite.body.reset(
        Phaser.Math.Linear(sprite.x, x, t),
        Phaser.Math.Linear(sprite.y, y, t)
      );
      sprite.body.setVelocity(vx, vy);
    });
  }

  connectionLost() {
    this.roundActive = false;
    this.roundOver = true;
    this.physics.pause();
    this.time.removeAllEvents();
    this.showBanner("Connection\nlost");
    this.time.delayedCall(2000, () => this.scene.start("MenuScene"));
  }

  goBack() {
    if (this.session) this.session.close();
    super.goBack();
  }

  // The host starts the next round or match, for both players
  restartWith(data) {
    if (this.isGuest) return;
    this.broadcast({ t: "restart", score: data.score, round: data.round });
    this.scene.restart(data);
  }

  update(time, delta) {
    this.bgScrollX += (BG_SCROLL_SPEED * delta) / 1000;
    this.background.tilePositionX = this.bgScrollX;

    if (this.isHost && time >= this.nextStateAt) {
      this.nextStateAt = time + STATE_INTERVAL;
      this.sendState();
    }

    if (!this.roundActive) return;
    this.players.forEach((player) => this.updateCooldownBar(player));
    // Online, only the host decides who is out
    if (this.isGuest) return;
    const out = this.players.filter((player) => this.isOutOfBounds(player));
    if (out.length === 2) this.endRound(null, "edge");
    else if (out.length === 1) this.endRound(this.opponentOf(out[0]), "edge");

    if (this.cpu && this.roundActive) this.cpu.update(time);
  }

  // Players

  createPlayer(def) {
    const sprite = this.physics.add
      .sprite(def.spawnX * this.config.width, this.config.height / 2, `${def.id}-idle`)
      .setScale(4);
    sprite.setBodySize(14, 22).setOffset(9, 4);
    sprite.play(`${def.id}-idle`);

    const player = {
      id: def.id,
      def,
      sprite,
      crystal: this.createCrystal(def),
      nextAttackAt: 0,
      cooldownBar: this.add.graphics().setDepth(5),
      coolingDown: false,
    };
    this.setFacing(player, def.facing);
    return player;
  }

  isCpu(player) {
    return this.mode === "cpu" && player.id === "p2";
  }

  // Played with this computer's keyboard
  isLocal(player) {
    if (this.mode === "online") return player.id === (this.isHost ? "p1" : "p2");
    return !this.isCpu(player);
  }

  // The name shown in banners: the computer is called "CPU"
  nameOf(player) {
    return this.isCpu(player) ? "CPU" : PLAYER_COLORS[player.id].name;
  }

  // Passed to scene.restart() so the next round or match keeps the mode
  get modeData() {
    return {
      mode: this.mode,
      difficulty: this.difficulty,
      role: this.role,
      session: this.session,
    };
  }

  opponentOf(player) {
    return this.players.find((other) => other !== player);
  }

  // idle.png is drawn facing left, so facing right means flipping it
  setFacing(player, facing) {
    player.facing = facing;
    player.sprite.setFlipX(facing === "right");
  }

  isOutOfBounds(player) {
    const { x, y } = player.sprite.body.center;
    const { width, height } = this.config;
    return (
      x < -EDGE_GRACE ||
      y < -EDGE_GRACE ||
      x > width + EDGE_GRACE ||
      y > height + EDGE_GRACE
    );
  }

  handleInputs(player) {
    // Online each computer has one wizard, so both key sets work for it
    const keySets = this.session ? PLAYERS.map((def) => def.keys) : [player.def.keys];
    // The guest's presses go to the host, which plays them
    const flap = (dir) =>
      this.isGuest
        ? this.session.send({ t: "input", action: "flap", dir })
        : this.flap(player, dir);
    const attack = () =>
      this.isGuest
        ? this.session.send({ t: "input", action: "attack" })
        : this.attack(player);

    const keyboard = this.input.keyboard;
    keySets.forEach((keys) => {
      keyboard.on(`keydown-${keys.left}`, () => flap(-1));
      keyboard.on(`keydown-${keys.right}`, () => flap(1));
      keyboard.on(`keydown-${keys.attack}`, () => attack());
    });
  }

  // dir: -1 for left, 1 for right
  flap(player, dir) {
    if (!this.roundActive) return;
    player.sprite.body.setVelocity(dir * FLAP_VELOCITY.x, FLAP_VELOCITY.y);
    this.showFlap(player, dir);
    this.broadcast({ t: "flap", id: player.id, dir });
  }

  // What a flap looks and sounds like (the guest only does this part)
  showFlap(player, dir) {
    this.setFacing(player, dir > 0 ? "right" : "left");
    player.sprite.play(`${player.id}-idle`, true);
    this.sound.play("birdFlap", { detune: player.def.detune });
  }

  attack(player) {
    if (!this.roundActive || this.time.now < player.nextAttackAt) return;
    const x = player.sprite.x + player.def.crystalSide * CRYSTAL_DISTANCE;
    const y = player.sprite.y;
    this.showAttack(player, x, y);
    this.broadcast({ t: "attack", id: player.id, x: Math.round(x), y: Math.round(y) });
  }

  // x, y: where the crystal goes
  showAttack(player, x, y) {
    player.nextAttackAt = this.time.now + ATTACK_COOLDOWN;
    this.sound.play("blockPlaced", { detune: player.def.detune });
    // attack.png is drawn facing right: turn toward the crystal
    player.sprite.setFlipX(player.def.crystalSide < 0);
    player.sprite.play(`${player.id}-attack`);
    player.sprite.once(`animationcomplete-${player.id}-attack`, () => {
      player.sprite.play(`${player.id}-idle`);
      this.setFacing(player, player.facing);
    });

    this.placeCrystal(player, x, y);
  }

  // Fills up while the attack recharges, then flashes when it is ready
  updateCooldownBar(player) {
    const { cooldownBar: bar, sprite } = player;
    const { width, height, gap } = COOLDOWN_BAR;
    bar.setPosition(sprite.body.center.x, sprite.body.top - gap);

    const remaining = player.nextAttackAt - this.time.now;
    if (remaining > 0) {
      if (!player.coolingDown) {
        player.coolingDown = true;
        this.tweens.killTweensOf(bar);
        bar.setAlpha(1).setScale(1);
      }
      const filled = Math.round(width * (1 - remaining / ATTACK_COOLDOWN));
      bar
        .clear()
        .fillStyle(0x0b2540) // the dark outline colour of the text
        .fillRect(-width / 2 - 2, -height / 2 - 2, width + 4, height + 4)
        .fillStyle(PLAYER_COLORS[player.id].sparkle)
        .fillRect(-width / 2, -height / 2, filled, height);
    } else if (player.coolingDown) {
      // Ready: a white flash that pops and fades
      player.coolingDown = false;
      bar
        .clear()
        .fillStyle(0xffffff)
        .fillRect(-width / 2 - 2, -height / 2 - 2, width + 4, height + 4);
      this.tweens.add({
        targets: bar,
        alpha: 0,
        scale: 1.3,
        duration: 250,
        ease: "Quad.easeOut",
      });
    }
  }

  // Crystals

  // A crystal that knocks out the other player on touch. It is hidden
  // until its owner attacks, and fades away after CRYSTAL_LIFETIME.
  createCrystal(def) {
    const tint = PLAYER_COLORS[def.id].sparkle;
    // Added before the crystal so the mist is drawn behind it
    const mist = this.add.particles("mist");

    // 28x44 art at 4x: the same pixel size as the wizards
    const crystal = this.physics.add
      .image(0, 0, `${def.id}-crystal`)
      .setScale(4)
      .setVisible(false);
    crystal.body.setAllowGravity(false).setImmovable(true);
    crystal.body.enable = false;

    // Sparkles drifting up from the crystal
    crystal.sparkles = this.add.particles("spark").createEmitter({
      emitZone: {
        type: "random",
        source: new Phaser.Geom.Rectangle(-44, -70, 88, 140),
      },
      speedY: { min: -40, max: -15 },
      speedX: { min: -8, max: 8 },
      scale: { start: 2, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: 800,
      frequency: 90,
      tint: PLAYER_COLORS[def.id].sparkle,
      on: false,
    });
    crystal.sparkles.startFollow(crystal);

    // Mist drifting slowly around the lower part of the crystal
    crystal.mist = mist.createEmitter({
      emitZone: {
        type: "random",
        source: new Phaser.Geom.Rectangle(-64, -10, 128, 100),
      },
      speedX: { min: -25, max: 25 },
      speedY: { min: -18, max: -4 },
      scale: { start: 2.5, end: 5 },
      alpha: { start: 0.55, end: 0 },
      rotate: { min: 0, max: 360 },
      lifespan: 1600,
      frequency: 75,
      tint,
      on: false,
    });
    crystal.mist.startFollow(crystal);

    // A puff of mist when a crystal appears or fades away
    crystal.mistPuff = mist.createEmitter({
      speed: { min: 20, max: 80 },
      angle: { min: 0, max: 360 },
      scale: { start: 2, end: 5 },
      alpha: { start: 0.5, end: 0 },
      rotate: { min: 0, max: 360 },
      lifespan: 900,
      tint,
      on: false,
    });

    return crystal;
  }

  placeCrystal(player, x, y) {
    const { crystal } = player;

    // A crystal still standing vanishes in a puff when it is moved
    if (crystal.body.enable) this.puffMist(crystal, crystal.x, crystal.y);
    this.puffMist(crystal, x, y);

    this.tweens.killTweensOf(crystal);
    if (crystal.expireTimer) crystal.expireTimer.remove();

    crystal.setPosition(x, y).setVisible(true).setAlpha(1).setScale(4.6);
    crystal.body.enable = true;
    crystal.body.reset(x, y);
    crystal.sparkles.on = true;
    crystal.mist.on = true;

    // Pop in, then shimmer
    this.tweens.add({
      targets: crystal,
      scale: 4,
      duration: 150,
      ease: "Back.easeOut",
    });
    this.tweens.add({
      targets: crystal,
      alpha: 0.8,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    crystal.expireTimer = this.time.delayedCall(CRYSTAL_LIFETIME, () =>
      this.expireCrystal(crystal)
    );
  }

  puffMist(crystal, x, y) {
    crystal.mistPuff.explode(12, x, y);
  }

  // Harmless from the moment it starts fading
  expireCrystal(crystal) {
    crystal.body.enable = false;
    crystal.sparkles.on = false;
    crystal.mist.on = false;
    this.puffMist(crystal, crystal.x, crystal.y);
    this.tweens.killTweensOf(crystal);
    this.tweens.add({
      targets: crystal,
      alpha: 0,
      duration: 300,
      onComplete: () => crystal.setVisible(false),
    });
  }

  // Score, countdown and banners

  createScoreText() {
    const style = textStyle({ fontSize: "56px" });
    const y = 44;
    const [cx] = this.screenCenter;

    this.add.text(cx, y, `Round ${this.round}`, style).setOrigin(0.5);
    this.scoreTexts = {};
    [
      ["p1", cx - 160],
      ["p2", cx + 160],
    ].forEach(([id, x]) => {
      this.scoreTexts[id] = this.add
        .text(x, y, String(this.score[id]), {
          ...style,
          fill: PLAYER_COLORS[id].text,
        })
        .setOrigin(0.5);
    });

    const label =
      this.mode === "cpu"
        ? "VS CPU"
        : this.session
        ? `Online · You are ${PLAYER_COLORS[this.isHost ? "p1" : "p2"].name}`
        : null;
    if (label) {
      this.add
        .text(cx, y + 48, label, textStyle({ fontSize: "30px", strokeThickness: 6 }))
        .setOrigin(0.5);
    }
  }

  // Large text in the middle of the screen
  showBanner(text, fill) {
    if (this.banner) this.banner.destroy();
    this.banner = this.add
      .text(
        ...this.screenCenter,
        text,
        textStyle({ fontSize: "130px", align: "center", ...(fill && { fill }) })
      )
      .setOrigin(0.5)
      .setDepth(10);
    return this.banner;
  }

  // Freeze everyone until "Start!" so nobody falls before the round begins
  startCountdown() {
    this.physics.pause();

    COUNTDOWN.forEach((text, i) => {
      this.time.delayedCall(i * 800, () => {
        this.showBanner(text);
        if (i === COUNTDOWN.length - 1) {
          this.physics.resume();
          this.roundActive = true;
          this.time.delayedCall(500, () => this.banner.destroy());
        }
      });
    });
  }

  // Rounds

  // winner: the player who won, or null for a draw (both out together).
  // cause: "crystal" or "edge", which picks the sound.
  endRound(winner, cause) {
    // Can be triggered every frame while a player is out, so only once
    if (this.roundOver) return;
    this.roundOver = true;
    this.roundActive = false;
    this.broadcast({ t: "endRound", id: winner ? winner.id : null, cause });

    this.sound.play(cause === "crystal" ? "blockHit" : "wallHit");
    this.cameras.main.shake(250, 0.012);
    const losers = winner ? [this.opponentOf(winner)] : this.players;
    losers.forEach((player) => this.knockOut(player));
    this.players.forEach((player) => player.cooldownBar.setVisible(false));
    this.time.delayedCall(100, () => this.physics.pause());

    if (!winner) {
      this.showBanner("Draw!");
      this.time.delayedCall(1500, () =>
        this.restartWith({ ...this.modeData, score: this.score, round: this.round })
      );
      return;
    }

    this.score[winner.id] += 1;
    this.scoreTexts[winner.id].setText(String(this.score[winner.id]));

    if (this.score[winner.id] >= ROUNDS_TO_WIN) {
      this.time.delayedCall(1000, () => this.endMatch(winner));
      return;
    }

    const { text } = PLAYER_COLORS[winner.id];
    this.showBanner(`${this.nameOf(winner)} wins\nthe round!`, text);
    this.time.delayedCall(1500, () => {
      this.restartWith({ ...this.modeData, score: this.score, round: this.round + 1 });
    });
  }

  // Flash white, burst into sparks, then go dark
  knockOut(player) {
    const { sprite, crystal } = player;
    sprite.setTintFill(0xffffff);
    this.time.delayedCall(90, () => sprite.clearTint().setTint(0x000000));
    crystal.setTint(0x000000);
    crystal.sparkles.on = false;
    crystal.mist.on = false;

    // Keep the burst on screen even if the player left it
    const x = Phaser.Math.Clamp(sprite.x, 20, this.config.width - 20);
    const y = Phaser.Math.Clamp(sprite.y, 20, this.config.height - 20);
    this.burst.setTint(PLAYER_COLORS[player.id].sparkle);
    this.burst.explode(40, x, y);
  }

  endMatch(winner) {
    this.matchOver = true;
    const { text } = PLAYER_COLORS[winner.id];
    this.showBanner(`${this.nameOf(winner)} wins!\n${this.score.p1} - ${this.score.p2}`, text);
    this.add
      .text(
        this.screenCenter[0],
        this.config.height - 60,
        "Press Enter for a rematch",
        textStyle({ fontSize: "44px" })
      )
      .setOrigin(0.5);

    // No score, so init() starts a fresh match in the same mode.
    // Online either player can ask; the host starts it.
    this.input.keyboard.once("keydown-ENTER", () => {
      if (this.isGuest) this.session.send({ t: "input", action: "rematch" });
      else this.restartWith(this.modeData);
    });
  }

  pauseGame() {
    this.scene.launch("PauseScene");
    this.scene.pause();
  }
}

export default PlayScene;
