import Phaser from "phaser";

// How the computer plays. It only ever calls scene.flap() and
// scene.attack(), the same actions the keyboard triggers, so it follows
// exactly the same rules as a human player.
//   reactionMs:    time between movement decisions
//   jitterMs:      random extra time added to each decision and attack
//   attackDelayMs: how long a chance to hit must be seen before it casts
//   leadMs:        how far ahead it predicts where its rival is going
//   avoidCrystals: steers around the rival's crystal
//   mistakeChance: chance that a movement decision is random instead
export const CPU_PROFILES = {
  medium: {
    reactionMs: 180,
    jitterMs: 60,
    attackDelayMs: 160,
    leadMs: 150,
    avoidCrystals: true,
    mistakeChance: 0.04,
  },
};

const CRYSTAL_SCALE = 4; // crystals are drawn at 4x, like the wizards
const STEP = 0.05; // seconds between the points checked on a predicted path
const FOLLOW_UP = 0.6; // seconds predicted after the next decision
const EDGE_MARGIN = 20; // a predicted path closer than this to an edge is fatal
const EDGE_COMFORT = 130; // it prefers to stay at least this far from the edges
const FLAP_COST = 15; // makes it flap only when flapping is clearly better
const CRYSTAL_MARGIN = 16; // extra room it leaves around the rival's crystal
const AIM_SLACK = 10; // how far into its rival the crystal must reach

class CpuController {
  // options: { profile, flapVelocity, crystalDistance }
  constructor(scene, player, options) {
    this.scene = scene;
    this.player = player;
    this.profile = options.profile;
    this.flapVelocity = options.flapVelocity;
    this.crystalDistance = options.crystalDistance;
    this.gravity = scene.physics.world.gravity.y;
    this.nextDecisionAt = 0;
    this.castAt = null; // when it will cast at the chance it has seen
  }

  // Called every frame while the round is running
  update(time) {
    this.updateAttack(time);

    if (time < this.nextDecisionAt) return;
    const { reactionMs, jitterMs } = this.profile;
    this.nextDecisionAt = time + reactionMs + Math.random() * jitterMs;
    this.decideMove((this.nextDecisionAt - time) / 1000);
  }

  get opponent() {
    return this.scene.opponentOf(this.player);
  }

  // Attacking

  // Casts once a chance to hit has lasted its reaction time
  updateAttack(time) {
    if (time < this.player.nextAttackAt || !this.canHit()) {
      this.castAt = null;
      return;
    }
    if (this.castAt === null) {
      const { attackDelayMs, jitterMs } = this.profile;
      this.castAt = time + attackDelayMs + Math.random() * jitterMs;
    }
    if (time >= this.castAt) {
      this.castAt = null;
      this.scene.attack(this.player);
    }
  }

  // Would a crystal cast now touch the rival, now or a moment from now?
  canHit() {
    const { sprite, crystal, def } = this.player;
    const target = this.opponent.sprite.body;
    const x = sprite.x + def.crystalSide * this.crystalDistance;
    const y = sprite.y;
    const reachX = (crystal.width * CRYSTAL_SCALE + target.width) / 2 - AIM_SLACK;
    const reachY = (crystal.height * CRYSTAL_SCALE + target.height) / 2 - AIM_SLACK;
    const hits = (p) => Math.abs(p.x - x) < reachX && Math.abs(p.y - y) < reachY;

    const lead = this.profile.leadMs / 1000;
    return (
      hits(target.center) ||
      hits(this.project(target.center, target.velocity, lead))
    );
  }

  // Moving

  // Tries each choice (no flap, flap left, flap right) by predicting the
  // path it leads to, followed by the best choice at the next decision,
  // and picks the one that ends up safest and closest to where it wants to be
  decideMove(untilNextDecision) {
    const body = this.player.sprite.body;
    const start = {
      pos: { x: body.center.x, y: body.center.y },
      vel: { x: body.velocity.x, y: body.velocity.y },
    };
    this.danger = this.dangerZone();
    const target = this.targetPosition();

    let best = null;
    [0, -1, 1].forEach((first) => {
      const score =
        this.scoreChoice(start, first, untilNextDecision, target) -
        (first ? FLAP_COST : 0);
      // Ties keep the earlier choice, so it doesn't flap without a reason
      if (!best || score > best.score) best = { dir: first, score };
    });

    let dir = best.dir;
    if (Math.random() < this.profile.mistakeChance) {
      dir = Phaser.Math.RND.pick([0, -1, 1]);
    }
    if (dir) this.scene.flap(this.player, dir);
  }

  scoreChoice(start, first, duration, target) {
    const mid = this.fly(start, first, duration);
    if (mid.dead) return this.deathScore(mid.time);

    let best = -Infinity;
    [0, -1, 1].forEach((second) => {
      const end = this.fly(mid, second, FOLLOW_UP);
      const score = end.dead
        ? this.deathScore(duration + end.time)
        : this.rate(end.pos, target) - (second ? FLAP_COST : 0);
      best = Math.max(best, score);
    });
    return best;
  }

  // Dying later is better than dying sooner
  deathScore(time) {
    return -100000 + time * 1000;
  }

  // Higher is better: close to the target and away from the edges
  rate(pos, target) {
    const { width, height } = this.scene.config;
    const tooClose = (distance) => Math.max(0, EDGE_COMFORT - distance) * 3;
    return (
      -Math.abs(pos.x - target.x) -
      Math.abs(pos.y - target.y) -
      tooClose(pos.x) -
      tooClose(width - pos.x) -
      tooClose(pos.y) -
      tooClose(height - pos.y)
    );
  }

  // Predicts a flight after one choice (dir 0 means no flap).
  // Returns the end position and velocity, or { dead, time } if the
  // path leaves the screen or touches the rival's crystal.
  fly(state, dir, duration) {
    const vel = dir
      ? { x: dir * this.flapVelocity.x, y: this.flapVelocity.y }
      : state.vel;
    for (let t = STEP; t < duration + STEP; t += STEP) {
      const time = Math.min(t, duration);
      if (this.isDeadly(this.project(state.pos, vel, time))) {
        return { dead: true, time };
      }
    }
    return {
      pos: this.project(state.pos, vel, duration),
      vel: { x: vel.x, y: vel.y + this.gravity * duration },
    };
  }

  // Position after t seconds of free flight
  project(pos, vel, t) {
    return {
      x: pos.x + vel.x * t,
      y: pos.y + vel.y * t + 0.5 * this.gravity * t * t,
    };
  }

  isDeadly({ x, y }) {
    const { width, height } = this.scene.config;
    if (
      x < EDGE_MARGIN ||
      y < EDGE_MARGIN ||
      x > width - EDGE_MARGIN ||
      y > height - EDGE_MARGIN
    ) {
      return true;
    }
    return Boolean(this.danger && this.danger.contains(x, y));
  }

  // Where the centre of its body must not go: the rival's crystal,
  // grown by half its own body size plus a margin
  dangerZone() {
    const crystal = this.opponent.crystal.body;
    if (!this.profile.avoidCrystals || !crystal.enable) return null;
    const own = this.player.sprite.body;
    const padX = own.width / 2 + CRYSTAL_MARGIN;
    const padY = own.height / 2 + CRYSTAL_MARGIN;
    return new Phaser.Geom.Rectangle(
      crystal.x - padX,
      crystal.y - padY,
      crystal.width + padX * 2,
      crystal.height + padY * 2
    );
  }

  // Next to its rival, on the side where its crystals appear
  targetPosition() {
    const { width, height } = this.scene.config;
    const rival = this.opponent.sprite.body.center;
    const side = this.player.def.crystalSide;
    return {
      x: Phaser.Math.Clamp(
        rival.x - side * this.crystalDistance,
        EDGE_COMFORT,
        width - EDGE_COMFORT
      ),
      y: Phaser.Math.Clamp(rival.y, 180, height - EDGE_COMFORT),
    };
  }
}

export default CpuController;
