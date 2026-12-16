import BaseScene from "./BaseScene";
import { textStyle, PLAYER_COLORS } from "./textStyles";
import NetSession, { CODE_LENGTH } from "../net/NetSession";

// Sets up an online match. Each step is the same scene restarted with a
// different stage, so the menu's W/S/Enter keys don't clash with typing:
//   "choose": Host or Join
//   "host":   shows a room code and waits for the other player
//   "join":   type the host's code
class OnlineScene extends BaseScene {
  constructor(config) {
    super("OnlineScene", { ...config, canGoBack: true });
  }

  init(data) {
    this.stage = data.stage || "choose";
    this.session = null;
    this.started = false;
  }

  create() {
    super.create();
    const [cx] = this.screenCenter;
    this.add.text(cx, 110, "Online", textStyle({ fontSize: "110px" })).setOrigin(0.5);

    this.status = this.add
      .text(cx, this.config.height - 110, "", textStyle({ fontSize: "40px", align: "center" }))
      .setOrigin(0.5);

    // Leaving before the match starts closes the room
    this.events.once("shutdown", () => {
      if (this.session && !this.started) this.session.close();
    });

    if (this.stage === "host") this.createHost();
    else if (this.stage === "join") this.createJoin();
    else this.createChoice();
  }

  goBack() {
    // From hosting or joining, Back returns to the Host/Join choice
    if (this.stage === "choose") super.goBack();
    else {
      this.sound.play("click");
      this.scene.restart({ stage: "choose" });
    }
  }

  createChoice() {
    const menu = [
      { stage: "host", text: "Host game" },
      { stage: "join", text: "Join game" },
    ];
    this.createMenu(menu, (item) => this.scene.restart({ stage: item.stage }), {
      y: this.screenCenter[1] - 20,
    });
    this.status.setText("Play against a friend on another computer");
  }

  createHost() {
    const [cx, cy] = this.screenCenter;
    this.add
      .text(cx, cy - 110, "Your room code", textStyle({ fontSize: "48px" }))
      .setOrigin(0.5);
    const codeText = this.add
      .text(cx, cy, "…", textStyle({ fontSize: "130px" }))
      .setOrigin(0.5);
    this.status.setText("Connecting to the online server…");

    this.session = new NetSession();
    this.session
      .host(() => this.startMatch("host"))
      .then((code) => {
        if (!this.scene.isActive()) return;
        codeText.setText(code);
        // Click the code to copy it
        codeText.setInteractive({ useHandCursor: true }).on("pointerup", () => {
          if (navigator.clipboard) {
            navigator.clipboard.writeText(code).then(() => this.showToast("Code copied"));
          }
        });
        this.status.setText(
          `Send this code to your friend\nWaiting for them to join… You play ${PLAYER_COLORS.p1.name}`
        );
      })
      .catch((err) => {
        if (!this.scene.isActive()) return;
        codeText.setText("—");
        this.status.setText(err.message);
      });
  }

  createJoin() {
    const [cx, cy] = this.screenCenter;
    this.add
      .text(cx, cy - 110, "Type the host's room code", textStyle({ fontSize: "48px" }))
      .setOrigin(0.5);
    const codeText = this.add.text(cx, cy, "", textStyle({ fontSize: "130px" })).setOrigin(0.5);
    let code = "";
    let connecting = false;

    const render = () => codeText.setText(code.padEnd(CODE_LENGTH, "_").split("").join(" "));
    render();
    this.status.setText("Then press Enter");

    this.input.keyboard.on("keydown", (event) => {
      if (connecting) return;
      if (/^[0-9]$/.test(event.key) && code.length < CODE_LENGTH) {
        code += event.key;
      } else if (event.key === "Backspace") {
        code = code.slice(0, -1);
      } else if (event.key === "Enter" && code.length === CODE_LENGTH) {
        connecting = true;
        this.sound.play("click");
        this.status.setText("Connecting…");
        this.session = new NetSession();
        this.session
          .join(code)
          .then(() => this.waitForStart())
          .catch((err) => {
            if (!this.scene.isActive()) return;
            connecting = false;
            this.session = null;
            this.status.setText(`${err.message}\nCheck the code and press Enter to try again`);
          });
      }
      render();
    });
  }

  // The host starts the match for both players
  waitForStart() {
    if (!this.scene.isActive()) return;
    this.status.setText("Connected! Starting…");
    this.session.onMessage = (msg) => {
      if (msg.t === "start") this.startMatch("guest");
    };
    this.session.onClose = () => {
      if (this.scene.isActive()) this.status.setText("The host left");
    };
  }

  startMatch(role) {
    if (this.started || !this.scene.isActive()) return;
    this.started = true;
    const { session } = this;
    session.onMessage = null;
    session.onClose = null;
    if (role === "host") session.send({ t: "start" });
    this.scene.start("PlayScene", { mode: "online", role, session });
  }
}

export default OnlineScene;
