import Peer from "peerjs";

// A peer-to-peer connection between two browsers, made with PeerJS.
// PeerJS's free public server only introduces the two players; after
// that, game messages go directly between the browsers over WebRTC.
//
// The host picks a short numeric room code and waits; the guest types
// that code in to connect. Codes are digits only so typing one never
// triggers a game key (M mutes, W/S move through menus).

// Peer ids on the public server are shared by every PeerJS app, so the
// room code gets a prefix that no other app is likely to use
const ID_PREFIX = "wizz-duel-room-";
export const CODE_LENGTH = 5;

const PING_INTERVAL = 1000; // ms between heartbeats
// No message for this long means the other player is gone. The
// connection's own close event doesn't fire in every browser.
const TIMEOUT = 6000;
const CONNECT_TIMEOUT = 10000;

const randomCode = () =>
  String(Math.floor(Math.random() * 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");

class NetSession {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.closed = false;
    // Set by whoever is using the session (a scene). Messages that arrive
    // while onMessage is null are dropped.
    this.onMessage = null;
    this.onClose = null;
  }

  // Registers a room code with the public server. Resolves with the code;
  // onConnected is called once a guest has joined.
  host(onConnected) {
    return new Promise((resolve, reject) => {
      const tryCode = (attemptsLeft) => {
        const code = randomCode();
        const peer = new Peer(ID_PREFIX + code);
        peer.on("open", () => {
          this.peer = peer;
          resolve(code);
        });
        peer.on("connection", (conn) => {
          // Only one guest per room
          if (this.conn) {
            conn.on("open", () => conn.close());
            return;
          }
          this.useConnection(conn, () => onConnected());
        });
        peer.on("error", (err) => {
          if (err.type === "unavailable-id" && attemptsLeft > 0) {
            peer.destroy();
            tryCode(attemptsLeft - 1);
          } else if (!this.peer) {
            peer.destroy();
            reject(new Error(describeError(err)));
          }
          // Later errors (like losing the public server) don't break a
          // connection that is already open: the heartbeat watches that
        });
      };
      tryCode(5);
    });
  }

  // Connects to the room a host opened. Resolves once connected.
  join(code) {
    return new Promise((resolve, reject) => {
      const peer = new Peer();
      this.peer = peer;
      let settled = false;
      const fail = (message) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.close();
        reject(new Error(message));
      };
      const timer = setTimeout(() => fail("Could not connect"), CONNECT_TIMEOUT);

      peer.on("open", () => {
        const conn = peer.connect(ID_PREFIX + code, { reliable: true });
        this.useConnection(conn, () => {
          settled = true;
          clearTimeout(timer);
          resolve();
        });
      });
      peer.on("error", (err) => fail(describeError(err)));
    });
  }

  useConnection(conn, onOpen) {
    conn.on("open", () => {
      this.conn = conn;
      this.lastHeard = Date.now();
      this.heartbeat = setInterval(() => {
        if (Date.now() - this.lastHeard > TIMEOUT) this.handleClose();
        else this.send({ t: "ping" });
      }, PING_INTERVAL);
      onOpen();
    });
    conn.on("data", (msg) => {
      this.lastHeard = Date.now();
      if (msg.t !== "ping" && this.onMessage) this.onMessage(msg);
    });
    conn.on("close", () => this.handleClose());
    conn.on("error", () => this.handleClose());
  }

  send(msg) {
    if (this.conn && this.conn.open && !this.closed) this.conn.send(msg);
  }

  // The other player left or the connection broke
  handleClose() {
    if (this.closed) return;
    const { onClose } = this;
    this.close();
    if (onClose) onClose();
  }

  // Leave on purpose: the other player will see the connection drop
  close() {
    if (this.closed) return;
    this.closed = true;
    this.onMessage = null;
    this.onClose = null;
    clearInterval(this.heartbeat);
    if (this.conn) this.conn.close();
    if (this.peer) this.peer.destroy();
  }
}

function describeError(err) {
  switch (err.type) {
    case "peer-unavailable":
      return "No game with that code";
    case "browser-incompatible":
      return "This browser can't play online";
    case "network":
    case "server-error":
    case "socket-error":
    case "socket-closed":
      return "Can't reach the online server";
    default:
      return "Could not connect";
  }
}

export default NetSession;
