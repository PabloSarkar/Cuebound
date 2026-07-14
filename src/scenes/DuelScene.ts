/** The duel: top-down pool vs. Pincher. Phase-1 heart of the game. */
import Phaser from 'phaser';
import { CSS, FONT, H, PAL, TABLE, TUNE, W } from '../config';
import { BallSpec } from '../data/balls';
import { P_INFO, Personality, dealPockets, pocketPositions } from '../data/pockets';
import { floatText, flyText } from '../fx/effects';
import { snd } from '../fx/sound';
import { run } from '../state/run';
import { PottedEvent, resolveShot } from '../systems/scoring';
import { Button, textButton } from '../ui/button';

type Phase = 'intro' | 'aim' | 'rolling' | 'resolving' | 'shark' | 'won' | 'lost';

interface TableBall {
  img: Phaser.Physics.Matter.Image;
  spec: BallSpec;
  railTouches: number;
  potted: boolean;
}

const PARK = { x: -400, y: -400 }; // where potted bodies wait off-table

export class DuelScene extends Phaser.Scene {
  private phase!: Phase;
  private shotsLeft!: number;
  private reracksLeft!: number;
  private duelScore!: number;
  private shownScore!: number;
  private pressureTurns!: number;
  private baseTarget!: number;
  private pocketPers!: Personality[];
  private pockets!: { x: number; y: number }[];
  private balls!: TableBall[];
  private cue!: Phaser.Physics.Matter.Image;
  private cuePotted!: boolean;
  private ballByBody!: Map<number, TableBall>;
  private potQueue!: PottedEvent[];
  private scratched!: boolean;
  private shotStart!: number;
  private pocketFactor!: number;

  // aiming
  private aiming!: boolean;
  private aimDir!: Phaser.Math.Vector2;
  private aimPower!: number;
  private aimGfx!: Phaser.GameObjects.Graphics;

  // felt bounds
  private L!: number;
  private R!: number;
  private T!: number;
  private B!: number;

  // HUD
  private scoreText!: Phaser.GameObjects.Text;
  private targetText!: Phaser.GameObjects.Text;
  private pressureText!: Phaser.GameObjects.Text;
  private moneyText!: Phaser.GameObjects.Text;
  private meterFill!: Phaser.GameObjects.Graphics;
  private pipsGfx!: Phaser.GameObjects.Graphics;
  private rerackBtn!: Button;
  private powerFill!: Phaser.GameObjects.Graphics;
  private pocketLabels!: Phaser.GameObjects.Text[];

  constructor() {
    super('Duel');
  }

  create(): void {
    // per-duel state (scene instances persist across restarts — reset here)
    this.phase = 'intro';
    this.shotsLeft = TUNE.shotsPerDuel;
    this.reracksLeft = TUNE.reracksPerDuel;
    this.duelScore = 0;
    this.shownScore = 0;
    this.pressureTurns = 0;
    this.baseTarget = run.baseTarget();
    this.balls = [];
    this.ballByBody = new Map();
    this.potQueue = [];
    this.scratched = false;
    this.cuePotted = false;
    this.aiming = false;
    this.aimDir = new Phaser.Math.Vector2(1, 0);
    this.aimPower = 0;
    this.pocketFactor = TUNE.pincherPocketFactor; // Pincher is the Phase-1 shark
    this.pocketLabels = [];

    this.L = TABLE.cx - TABLE.w / 2;
    this.R = TABLE.cx + TABLE.w / 2;
    this.T = TABLE.cy - TABLE.h / 2;
    this.B = TABLE.cy + TABLE.h / 2;
    this.pockets = pocketPositions();
    this.pocketPers = dealPockets(run.locks);

    this.drawTable();
    this.buildWalls();
    this.drawPockets();
    this.spawnCue();
    this.spawnRack(true);
    this.buildHud();
    this.bindInput();
    this.wireCollisions();
    this.showIntro();

    if (import.meta.env.DEV) {
      // deterministic hooks for automated playtesting
      (window as unknown as { __cuebound?: unknown }).__cuebound = { scene: this, run };
    }
  }

  // ------------------------------------------------------------- table & art

  private drawTable(): void {
    this.add.image(W / 2, H / 2, 'roomlight').setDepth(0);

    const g = this.add.graphics().setDepth(1);
    const { rail } = TABLE;
    // drop shadow
    g.fillStyle(0x000000, 0.45);
    g.fillRoundedRect(this.L - rail - 4, this.T - rail + 8, TABLE.w + rail * 2 + 8, TABLE.h + rail * 2 + 8, 26);
    // worn wooden rails
    g.fillStyle(PAL.wood, 1);
    g.fillRoundedRect(this.L - rail, this.T - rail, TABLE.w + rail * 2, TABLE.h + rail * 2, 22);
    g.lineStyle(2, PAL.woodLight, 0.7);
    g.strokeRoundedRect(this.L - rail + 3, this.T - rail + 3, TABLE.w + rail * 2 - 6, TABLE.h + rail * 2 - 6, 19);

    this.add.image(TABLE.cx, TABLE.cy, 'felt').setDepth(1);

    // felt edge shading (vignette toward the rails)
    const v = this.add.graphics().setDepth(2);
    v.lineStyle(10, 0x0e2c20, 0.35);
    v.strokeRect(this.L + 5, this.T + 5, TABLE.w - 10, TABLE.h - 10);
    v.lineStyle(3, 0x0a221a, 0.5);
    v.strokeRect(this.L, this.T, TABLE.w, TABLE.h);
  }

  private drawPockets(): void {
    const g = this.add.graphics().setDepth(3);
    this.pockets.forEach((p, i) => {
      const info = P_INFO[this.pocketPers[i]];
      // brass rim + hole
      g.fillStyle(0x07060a, 1);
      g.fillCircle(p.x, p.y, TABLE.pocketR);
      g.lineStyle(3, PAL.brass, 0.9);
      g.strokeCircle(p.x, p.y, TABLE.pocketR);
      // personality glow ring
      if (this.pocketPers[i] !== 'neutral') {
        g.lineStyle(6, info.color, 0.22);
        g.strokeCircle(p.x, p.y, TABLE.pocketR + 7);
        g.lineStyle(2.5, info.color, 0.85);
        g.strokeCircle(p.x, p.y, TABLE.pocketR + 4);
      }
      // label above/below the rail
      const top = p.y < TABLE.cy;
      const ly = top ? this.T - TABLE.rail - 14 : this.B + TABLE.rail + 14;
      const locked = run.locks.has(i);
      const label = this.add
        .text(p.x, ly, (locked ? '[LOCK] ' : '') + info.label, {
          fontFamily: FONT.display,
          fontSize: '13px',
          color: info.css,
          stroke: '#0d0b12',
          strokeThickness: 4
        })
        .setOrigin(0.5)
        .setDepth(3);
      this.pocketLabels.push(label);
    });
  }

  /** Static rail bodies with pocket-mouth gaps. Pincher narrows the mouths. */
  private buildWalls(): void {
    const th = 60;
    const gap = TABLE.mouth * this.pocketFactor;
    const { L, R, T, B } = this;
    const mk = (x: number, y: number, w: number, h: number) =>
      this.matter.add.rectangle(x, y, w, h, {
        isStatic: true,
        label: 'rail',
        restitution: TUNE.railBounce,
        friction: 0,
        frictionStatic: 0
      });
    const seg = (x1: number, x2: number, y: number) =>
      mk((x1 + x2) / 2, y, Math.max(4, x2 - x1), th);
    const segV = (y1: number, y2: number, x: number) =>
      mk(x, (y1 + y2) / 2, th, Math.max(4, y2 - y1));

    seg(L + gap, TABLE.cx - gap, T - th / 2); // top-left rail
    seg(TABLE.cx + gap, R - gap, T - th / 2); // top-right rail
    seg(L + gap, TABLE.cx - gap, B + th / 2); // bottom-left rail
    seg(TABLE.cx + gap, R - gap, B + th / 2); // bottom-right rail
    segV(T + gap, B - gap, L - th / 2); // left rail
    segV(T + gap, B - gap, R + th / 2); // right rail
  }

  // ------------------------------------------------------------------ spawns

  private makeBall(spec: BallSpec, x: number, y: number): TableBall {
    const img = this.matter.add.image(x, y, `ball-${spec.id}`, undefined, {
      shape: { type: 'circle', radius: TABLE.ballR },
      label: 'ball',
      restitution: TUNE.ballBounce,
      friction: 0,
      frictionStatic: 0,
      frictionAir: TUNE.frictionAir
    });
    img.setDepth(5);
    const tb: TableBall = { img, spec, railTouches: 0, potted: false };
    this.ballByBody.set((img.body as MatterJS.BodyType).id, tb);
    return tb;
  }

  /** Loose broken-rack cluster on the right side of the felt. */
  private clusterSpots(n: number, avoid: { x: number; y: number }[]): { x: number; y: number }[] {
    const center = { x: TABLE.cx + 175, y: TABLE.cy };
    const spots: { x: number; y: number }[] = [];
    const ok = (x: number, y: number) => {
      if (x < this.L + 44 || x > this.R - 44 || y < this.T + 44 || y > this.B - 44) return false;
      for (const p of this.pockets) if (Phaser.Math.Distance.Between(x, y, p.x, p.y) < 72) return false;
      for (const s of spots) if (Phaser.Math.Distance.Between(x, y, s.x, s.y) < TABLE.ballR * 2.25) return false;
      for (const a of avoid) if (Phaser.Math.Distance.Between(x, y, a.x, a.y) < TABLE.ballR * 3) return false;
      return true;
    };
    for (let i = 0; i < n; i++) {
      let placed = false;
      for (let t = 0; t < 500 && !placed; t++) {
        const rad = 24 + Math.random() * (95 + t * 0.6); // widen if crowded
        const ang = Math.random() * Math.PI * 2;
        const x = center.x + Math.cos(ang) * rad;
        const y = center.y + Math.sin(ang) * rad * 0.75;
        if (ok(x, y)) {
          spots.push({ x, y });
          placed = true;
        }
      }
      if (!placed) spots.push({ x: center.x - 120 + i * 30, y: this.T + 60 });
    }
    return spots;
  }

  private spawnRack(initial: boolean): void {
    const avoid = this.cue?.body && !this.cuePotted ? [{ x: this.cue.x, y: this.cue.y }] : [];
    const spots = this.clusterSpots(run.owned.length, avoid);
    if (initial) {
      run.owned.forEach((spec, i) => this.makeBall(spec, spots[i].x, spots[i].y));
    } else {
      this.balls.forEach((tb, i) => {
        tb.potted = false;
        tb.railTouches = 0;
        tb.img.setStatic(false);
        tb.img.setPosition(spots[i].x, spots[i].y);
        tb.img.setVelocity(0, 0);
        tb.img.setVisible(true).setScale(1).setAlpha(1);
      });
    }
    this.balls = initial ? [...this.ballByBody.values()] : this.balls;
  }

  private spawnCue(): void {
    this.cue = this.matter.add.image(this.L + 130, TABLE.cy, 'ball-cue', undefined, {
      shape: { type: 'circle', radius: TABLE.ballR },
      label: 'cue',
      restitution: TUNE.ballBounce,
      friction: 0,
      frictionStatic: 0,
      frictionAir: TUNE.frictionAir
    });
    this.cue.setDepth(5);
  }

  private respawnCue(): void {
    let x = this.L + 130;
    let y = TABLE.cy;
    for (let t = 0; t < 200; t++) {
      const clear = this.balls.every(
        (b) => b.potted || Phaser.Math.Distance.Between(x, y, b.img.x, b.img.y) > TABLE.ballR * 2.4
      );
      if (clear) break;
      x = this.L + 80 + Math.random() * 240;
      y = this.T + 60 + Math.random() * (TABLE.h - 120);
    }
    this.cuePotted = false;
    this.cue.setStatic(false);
    this.cue.setPosition(x, y);
    this.cue.setVelocity(0, 0);
    this.cue.setVisible(true).setScale(1).setAlpha(1);
  }

  // --------------------------------------------------------------------- HUD

  private buildHud(): void {
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(PAL.panel, 0.94);
    g.fillRoundedRect(12, 8, W - 24, 74, 12);
    g.lineStyle(1.5, PAL.panelEdge, 0.22);
    g.strokeRoundedRect(12, 8, W - 24, 74, 12);

    this.add.image(52, 45, 'shark-pincher').setScale(0.72).setDepth(21);
    this.add
      .text(96, 16, `DUEL ${run.duel}`, { fontFamily: FONT.display, fontSize: '22px', color: CSS.gold })
      .setDepth(21);
    this.add
      .text(96, 44, 'vs PINCHER · tighter pockets · +10% pressure/turn', {
        fontFamily: FONT.body,
        fontSize: '12px',
        color: CSS.dim
      })
      .setDepth(21);

    // target meter
    this.scoreText = this.add
      .text(430, 13, 'SCORE 0', { fontFamily: FONT.display, fontSize: '16px', color: CSS.cyan })
      .setDepth(21);
    this.targetText = this.add
      .text(870, 13, `TARGET ${this.baseTarget}`, { fontFamily: FONT.display, fontSize: '16px', color: CSS.gold })
      .setOrigin(1, 0)
      .setDepth(21);
    const mg = this.add.graphics().setDepth(21);
    mg.fillStyle(0x0f0c16, 1);
    mg.fillRoundedRect(430, 38, 440, 20, 10);
    mg.lineStyle(1.5, PAL.panelEdge, 0.3);
    mg.strokeRoundedRect(430, 38, 440, 20, 10);
    this.meterFill = this.add.graphics().setDepth(22);
    this.pressureText = this.add
      .text(650, 62, '', { fontFamily: FONT.display, fontSize: '11px', color: CSS.red })
      .setOrigin(0.5, 0)
      .setDepth(21);

    this.moneyText = this.add
      .text(915, 44, `$${run.money}`, { fontFamily: FONT.display, fontSize: '30px', color: CSS.gold })
      .setOrigin(0, 0.5)
      .setDepth(21);

    this.add
      .text(1035, 14, 'SHOTS', { fontFamily: FONT.display, fontSize: '11px', color: CSS.dim })
      .setOrigin(0.5, 0)
      .setDepth(21);
    this.pipsGfx = this.add.graphics().setDepth(21);

    this.rerackBtn = textButton(
      this,
      1185,
      44,
      150,
      34,
      `RE-RACK ×${this.reracksLeft}`,
      () => this.doRerack(),
      { size: 14, edge: PAL.gold }
    );

    // power bar (bottom-left)
    this.add
      .text(40, 690, 'POWER', { fontFamily: FONT.display, fontSize: '13px', color: CSS.dim })
      .setOrigin(0, 0.5)
      .setDepth(21);
    const pb = this.add.graphics().setDepth(21);
    pb.fillStyle(0x0f0c16, 1);
    pb.fillRoundedRect(112, 682, 190, 16, 8);
    pb.lineStyle(1.5, PAL.panelEdge, 0.3);
    pb.strokeRoundedRect(112, 682, 190, 16, 8);
    this.powerFill = this.add.graphics().setDepth(22);

    this.add
      .text(W / 2, 700, 'drag from anywhere on the felt to aim · release to fire', {
        fontFamily: FONT.body,
        fontSize: '13px',
        color: CSS.dim
      })
      .setOrigin(0.5)
      .setDepth(21);

    this.aimGfx = this.add.graphics().setDepth(8);
    this.updateHud();
  }

  private effTarget(): number {
    return Math.round(this.baseTarget * (1 + TUNE.pressureStep * this.pressureTurns));
  }

  private updateHud(): void {
    this.scoreText.setText(`SCORE ${Math.round(this.shownScore)}`);
    this.targetText.setText(`TARGET ${this.effTarget()}`);
    this.moneyText.setText(`$${run.money}`);
    this.pressureText.setText(
      this.pressureTurns > 0 ? `PINCHER LEANS IN — TARGET +${Math.round(this.pressureTurns * TUNE.pressureStep * 100)}%` : ''
    );

    const frac = Phaser.Math.Clamp(this.shownScore / this.effTarget(), 0, 1);
    this.meterFill.clear();
    if (frac > 0) {
      this.meterFill.fillStyle(frac >= 1 ? PAL.gold : PAL.cyan, 1);
      this.meterFill.fillRoundedRect(432, 40, Math.max(10, 436 * frac), 16, 8);
    }

    this.pipsGfx.clear();
    for (let i = 0; i < TUNE.shotsPerDuel; i++) {
      const x = 1035 - (TUNE.shotsPerDuel - 1) * 9 + i * 18;
      if (i < this.shotsLeft) {
        this.pipsGfx.fillStyle(PAL.cyan, 1);
        this.pipsGfx.fillCircle(x, 46, 6);
      } else {
        this.pipsGfx.lineStyle(1.5, PAL.cyan, 0.3);
        this.pipsGfx.strokeCircle(x, 46, 6);
      }
    }

    this.rerackBtn.setLabel(`RE-RACK ×${this.reracksLeft}`);
    this.rerackBtn.setEnabled(this.phase === 'aim' && this.reracksLeft > 0);
  }

  private animateScoreTo(value: number): void {
    this.tweens.addCounter({
      from: this.shownScore,
      to: value,
      duration: 420,
      ease: 'Cubic.Out',
      onUpdate: (tw) => {
        this.shownScore = tw.getValue() ?? value;
        this.updateHud();
      }
    });
  }

  // ------------------------------------------------------------------- input

  private bindInput(): void {
    const zone = this.add
      .zone(TABLE.cx, TABLE.cy, TABLE.w + 120, TABLE.h + 88)
      .setInteractive();
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.phase !== 'aim' || this.cuePotted) return;
      this.aiming = true;
      this.updateAim(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.aiming) this.updateAim(p);
    });
    this.input.on('pointerup', () => {
      if (!this.aiming) return;
      this.aiming = false;
      this.aimGfx.clear();
      const power = this.aimPower;
      this.drawPower(0);
      if (this.phase === 'aim' && power > 0.05) this.fire();
    });
  }

  private updateAim(p: Phaser.Input.Pointer): void {
    const dx = p.x - this.cue.x;
    const dy = p.y - this.cue.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) {
      this.aimPower = 0;
      this.aimGfx.clear();
      this.drawPower(0);
      return;
    }
    this.aimDir.set(dx / dist, dy / dist);
    this.aimPower = Phaser.Math.Clamp((dist - 20) / 280, 0, 1);
    this.drawAim();
    this.drawPower(this.aimPower);
  }

  private drawPower(power: number): void {
    this.powerFill.clear();
    if (power <= 0) return;
    const color = power < 0.5 ? PAL.cyan : power < 0.85 ? PAL.gold : PAL.magenta;
    this.powerFill.fillStyle(color, 1);
    this.powerFill.fillRoundedRect(114, 684, Math.max(8, 186 * power), 12, 6);
  }

  /** Distance to the felt walls (inset by ball radius) along a ray. */
  private castToWall(x: number, y: number, dx: number, dy: number): { t: number; nx: number; ny: number } {
    const l = this.L + TABLE.ballR;
    const r = this.R - TABLE.ballR;
    const t = this.T + TABLE.ballR;
    const b = this.B - TABLE.ballR;
    let best = 4000;
    let nx = 0;
    let ny = 0;
    if (dx > 1e-6) {
      const tt = (r - x) / dx;
      if (tt >= 0 && tt < best) {
        best = tt;
        nx = -1;
        ny = 0;
      }
    } else if (dx < -1e-6) {
      const tt = (l - x) / dx;
      if (tt >= 0 && tt < best) {
        best = tt;
        nx = 1;
        ny = 0;
      }
    }
    if (dy > 1e-6) {
      const tt = (b - y) / dy;
      if (tt >= 0 && tt < best) {
        best = tt;
        nx = 0;
        ny = -1;
      }
    } else if (dy < -1e-6) {
      const tt = (t - y) / dy;
      if (tt >= 0 && tt < best) {
        best = tt;
        nx = 0;
        ny = 1;
      }
    }
    return { t: best, nx, ny };
  }

  private drawAim(): void {
    const g = this.aimGfx;
    g.clear();
    if (this.aimPower <= 0) return;
    const ox = this.cue.x;
    const oy = this.cue.y;
    const d = this.aimDir;

    // nearest object ball along the ray (ghost-ball contact at 2R)
    let tBall = Infinity;
    let hitBall: TableBall | null = null;
    const RR = TABLE.ballR * 2;
    for (const b of this.balls) {
      if (b.potted) continue;
      const cx = b.img.x - ox;
      const cy = b.img.y - oy;
      const proj = cx * d.x + cy * d.y;
      if (proj <= 0) continue;
      const disc = proj * proj - (cx * cx + cy * cy) + RR * RR;
      if (disc <= 0) continue;
      const tt = proj - Math.sqrt(disc);
      if (tt > 0 && tt < tBall) {
        tBall = tt;
        hitBall = b;
      }
    }

    const wall = this.castToWall(ox, oy, d.x, d.y);
    g.lineStyle(2, 0xffffff, 0.75);

    if (hitBall && tBall < wall.t) {
      const px = ox + d.x * tBall;
      const py = oy + d.y * tBall;
      this.dashLine(g, ox, oy, px, py);
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.strokeCircle(px, py, TABLE.ballR);
      // predicted object-ball direction
      const bx = hitBall.img.x;
      const by = hitBall.img.y;
      const nlen = Math.hypot(bx - px, by - py) || 1;
      g.lineStyle(2.5, PAL.gold, 0.9);
      g.lineBetween(bx, by, bx + ((bx - px) / nlen) * 58, by + ((by - py) / nlen) * 58);
    } else if (wall.t < 3000) {
      const px = ox + d.x * wall.t;
      const py = oy + d.y * wall.t;
      this.dashLine(g, ox, oy, px, py);
      // one bounce reflection (spec §12)
      const dot = d.x * wall.nx + d.y * wall.ny;
      const rx = d.x - 2 * dot * wall.nx;
      const ry = d.y - 2 * dot * wall.ny;
      const w2 = this.castToWall(px, py, rx, ry);
      const len = Math.min(210, w2.t);
      g.lineStyle(2, 0xffffff, 0.35);
      this.dashLine(g, px, py, px + rx * len, py + ry * len);
    }

    g.lineStyle(1.5, PAL.cyan, 0.5);
    g.strokeCircle(ox, oy, TABLE.ballR + 4);
  }

  private dashLine(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number): void {
    const dash = 10;
    const gap = 7;
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 1) return;
    const dx = (x2 - x1) / len;
    const dy = (y2 - y1) / len;
    for (let s = 0; s < len; s += dash + gap) {
      const e = Math.min(s + dash, len);
      g.lineBetween(x1 + dx * s, y1 + dy * s, x1 + dx * e, y1 + dy * e);
    }
  }

  // -------------------------------------------------------------------- shot

  private fire(): void {
    this.shotsLeft--;
    this.phase = 'rolling';
    this.shotStart = this.time.now;
    this.potQueue = [];
    this.scratched = false;
    for (const b of this.balls) b.railTouches = 0;
    const speed = TUNE.minShotSpeed + (TUNE.maxShotSpeed - TUNE.minShotSpeed) * this.aimPower;
    this.cue.setVelocity(this.aimDir.x * speed, this.aimDir.y * speed);
    snd.strike(this.aimPower);
    this.updateHud();
  }

  private wireCollisions(): void {
    this.matter.world.on('collisionstart', (e: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
      for (const pair of e.pairs) {
        const a = pair.bodyA as MatterJS.BodyType;
        const b = pair.bodyB as MatterJS.BodyType;
        const speed = Math.max(a.speed, b.speed);
        if (this.phase !== 'rolling') continue;
        const rail = a.label === 'rail' ? a : b.label === 'rail' ? b : null;
        if (rail) {
          const ballBody = rail === a ? b : a;
          const tb = this.ballByBody.get(ballBody.id);
          if (tb && !tb.potted) tb.railTouches++;
          snd.thud(speed / 14);
        } else {
          snd.clack(speed / TUNE.maxShotSpeed);
        }
      }
    });
  }

  update(): void {
    if (this.phase !== 'rolling') return;
    this.checkPockets();
    if (this.phase !== 'rolling') return; // a pot may have ended the phase via all-potted? (defensive)

    // cloth grab: kill crawling balls so shots resolve snappily
    const active: MatterJS.BodyType[] = [];
    if (!this.cuePotted) active.push(this.cue.body as MatterJS.BodyType);
    for (const b of this.balls) if (!b.potted) active.push(b.img.body as MatterJS.BodyType);
    let moving = false;
    for (const body of active) {
      if (body.speed > 0.005 && body.speed < TUNE.stopSpeed) {
        const img = body.gameObject as Phaser.Physics.Matter.Image | null;
        img?.setVelocity(0, 0);
      } else if (body.speed >= TUNE.stopSpeed) {
        moving = true;
      }
    }
    const elapsed = this.time.now - this.shotStart;
    if ((!moving && elapsed > 650) || elapsed > 11000) this.resolve();
  }

  private checkPockets(): void {
    const capture = TABLE.captureR * this.pocketFactor;
    const inGap = (x: number, y: number) =>
      x < this.L + 2 || x > this.R - 2 || y < this.T + 2 || y > this.B - 2;

    const nearestPocket = (x: number, y: number): number => {
      let best = 0;
      let bd = Infinity;
      this.pockets.forEach((p, i) => {
        const d = Phaser.Math.Distance.Between(x, y, p.x, p.y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      return best;
    };

    // object balls
    for (const b of this.balls) {
      if (b.potted) continue;
      const x = b.img.x;
      const y = b.img.y;
      let idx = -1;
      for (let i = 0; i < 6; i++) {
        if (Phaser.Math.Distance.Between(x, y, this.pockets[i].x, this.pockets[i].y) < capture) {
          idx = i;
          break;
        }
      }
      if (idx < 0 && inGap(x, y)) idx = nearestPocket(x, y); // slipped into a mouth
      if (idx >= 0) this.potObjectBall(b, idx);
    }
    // cue ball
    if (!this.cuePotted) {
      const x = this.cue.x;
      const y = this.cue.y;
      let idx = -1;
      for (let i = 0; i < 6; i++) {
        if (Phaser.Math.Distance.Between(x, y, this.pockets[i].x, this.pockets[i].y) < capture) {
          idx = i;
          break;
        }
      }
      if (idx < 0 && inGap(x, y)) idx = nearestPocket(x, y);
      if (idx >= 0) this.potCue(idx);
    }
  }

  private sinkSnapshot(img: Phaser.Physics.Matter.Image, texture: string, pocket: { x: number; y: number }): void {
    const snap = this.add.image(img.x, img.y, texture).setDepth(6);
    this.tweens.add({
      targets: snap,
      x: pocket.x,
      y: pocket.y,
      scale: 0.15,
      alpha: 0.4,
      duration: 170,
      ease: 'Quad.In',
      onComplete: () => snap.destroy()
    });
  }

  private park(img: Phaser.Physics.Matter.Image): void {
    img.setVelocity(0, 0);
    img.setPosition(PARK.x + Math.random() * 60, PARK.y + Math.random() * 60);
    img.setStatic(true);
    img.setVisible(false);
  }

  private potObjectBall(tb: TableBall, pocketIdx: number): void {
    tb.potted = true;
    const pocket = this.pockets[pocketIdx];
    const pers = this.pocketPers[pocketIdx];
    this.sinkSnapshot(tb.img, `ball-${tb.spec.id}`, pocket);
    this.park(tb.img);
    this.potQueue.push({
      spec: tb.spec,
      pocket: pers,
      pocketIndex: pocketIdx,
      railTouches: tb.railTouches
    });
    snd.pot(this.potQueue.length - 1);

    const lx = Phaser.Math.Clamp(pocket.x, this.L + 40, this.R - 40);
    const top = pocket.y < TABLE.cy;
    floatText(this, lx, pocket.y + (top ? 30 : -30), `+${tb.spec.base}`, CSS.white, 19);
    if (tb.spec.id === 'banker') {
      floatText(this, lx, pocket.y + (top ? 56 : -56), '+$2', CSS.green, 16);
    }
    if (pers === 'money') {
      floatText(this, lx + 26, pocket.y + (top ? 56 : -56), '+$4', CSS.green, 16);
    }

    const burst = this.add.particles(pocket.x, pocket.y, 'spark', {
      speed: { min: 60, max: 210 },
      lifespan: 420,
      scale: { start: 0.9, end: 0 },
      quantity: 14,
      tint: pers === 'neutral' ? tb.spec.color : P_INFO[pers].color,
      emitting: false
    });
    burst.setDepth(7);
    burst.explode(14);
    this.time.delayedCall(700, () => burst.destroy());
  }

  private potCue(pocketIdx: number): void {
    this.cuePotted = true;
    this.scratched = true;
    const pocket = this.pockets[pocketIdx];
    this.sinkSnapshot(this.cue, 'ball-cue', pocket);
    this.park(this.cue);
    snd.scratch();
    floatText(this, TABLE.cx, TABLE.cy - 40, 'SCRATCH!', CSS.red, 34, 30);
  }

  // ----------------------------------------------------------------- resolve

  private resolve(): void {
    this.phase = 'resolving';
    // hard-stop everything
    if (!this.cuePotted) this.cue.setVelocity(0, 0);
    for (const b of this.balls) if (!b.potted) b.img.setVelocity(0, 0);

    const outcome = resolveShot(this.potQueue, this.scratched);
    if (this.cuePotted) this.respawnCue();

    if (outcome.money > 0) {
      run.addMoney(outcome.money);
      snd.cash();
    }

    if (outcome.scratched) {
      floatText(this, TABLE.cx, TABLE.cy, 'shot voided — cue ball down', CSS.red, 18, 36);
    } else if (outcome.combo > 0) {
      this.duelScore += outcome.score;
      run.bestShot = Math.max(run.bestShot, outcome.score);

      const flatPart = outcome.flat > 0 ? ` + ${outcome.flat}` : '';
      floatText(
        this,
        TABLE.cx,
        TABLE.cy + 34,
        `(${outcome.points}${flatPart}) × ${outcome.mult.toFixed(2)}`,
        CSS.dim,
        18,
        30
      );
      for (let i = 0; i < outcome.multParts.length; i++) {
        const mp = outcome.multParts[i];
        floatText(this, TABLE.cx, TABLE.cy + 66 + i * 24, `${mp.label}  +${mp.amount.toFixed(2)}×`, CSS.magenta, 14, 24);
      }
      const big = outcome.combo >= 2 || outcome.score >= 60;
      flyText(this, TABLE.cx, TABLE.cy - 24, 640, 48, `+${outcome.score}`, CSS.gold, big ? 44 : 32, () => {
        snd.scoreLand(big);
        this.animateScoreTo(this.duelScore);
      });
      if (outcome.combo >= 2) {
        this.cameras.main.shake(120 + outcome.combo * 60, 0.0035 + outcome.combo * 0.0015);
      }
    } else {
      floatText(this, TABLE.cx, TABLE.cy - 20, 'no drop', CSS.dim, 20, 30);
    }

    this.updateHud();
    this.time.delayedCall(1250, () => this.postShot());
  }

  private postShot(): void {
    if (this.duelScore >= this.effTarget()) {
      this.duelWon();
      return;
    }
    if (this.shotsLeft <= 0) {
      this.runLost();
      return;
    }
    if (this.balls.every((b) => b.potted)) {
      this.spawnRack(false);
      floatText(this, TABLE.cx, TABLE.cy - 60, 'FRESH RACK', CSS.cyan, 30);
    }
    this.sharkTurn();
  }

  private sharkTurn(): void {
    this.phase = 'shark';
    this.pressureTurns++;
    snd.pressure();

    const c = this.add.container(W + 200, 150).setDepth(70);
    const bg = this.add.graphics();
    bg.fillStyle(0x241f2e, 0.96);
    bg.fillRoundedRect(-190, -44, 380, 88, 14);
    bg.lineStyle(2, PAL.magenta, 0.8);
    bg.strokeRoundedRect(-190, -44, 380, 88, 14);
    const face = this.add.image(-140, 0, 'shark-pincher').setScale(0.7);
    const t1 = this.add.text(-95, -26, 'PINCHER TIGHTENS THE SCREWS', {
      fontFamily: FONT.display,
      fontSize: '15px',
      color: CSS.magenta
    });
    const t2 = this.add.text(-95, 2, `Target squeezed to ${Math.round(this.baseTarget * (1 + TUNE.pressureStep * this.pressureTurns))}`, {
      fontFamily: FONT.body,
      fontSize: '14px',
      color: CSS.text
    });
    c.add([bg, face, t1, t2]);
    this.tweens.add({ targets: c, x: W / 2 + 240, duration: 260, ease: 'Back.Out' });
    this.tweens.add({
      targets: c,
      alpha: 0,
      delay: 1150,
      duration: 220,
      onComplete: () => {
        c.destroy();
        this.phase = 'aim';
        this.updateHud();
        this.targetText.setColor(CSS.red);
        this.time.delayedCall(350, () => this.targetText.setColor(CSS.gold));
      }
    });
  }

  private doRerack(): void {
    if (this.phase !== 'aim' || this.reracksLeft <= 0) return;
    this.reracksLeft--;
    this.spawnRack(false);
    if (this.cuePotted) this.respawnCue();
    floatText(this, TABLE.cx, TABLE.cy - 60, 'RE-RACK', CSS.gold, 30);
    snd.thud(1);
    this.updateHud();
  }

  // --------------------------------------------------------------- end state

  private duelWon(): void {
    this.phase = 'won';
    run.duelsWon++;
    run.applyWinPayout();
    snd.win();
    this.updateHud();

    const overlay = this.add.graphics().setDepth(90);
    overlay.fillStyle(0x0b0910, 0.7);
    overlay.fillRect(0, 0, W, H);
    this.add
      .text(W / 2, 300, 'DUEL WON', { fontFamily: FONT.display, fontSize: '64px', color: CSS.gold })
      .setOrigin(0.5)
      .setDepth(91)
      .setShadow(0, 0, CSS.gold, 22, false, true);
    this.add
      .text(
        W / 2,
        372,
        `Pincher pays up: +$${run.lastWinBonus} win bonus · +$${run.lastInterest} interest`,
        { fontFamily: FONT.body, fontSize: '19px', color: CSS.green }
      )
      .setOrigin(0.5)
      .setDepth(91);

    const burst = this.add.particles(W / 2, 300, 'spark', {
      speed: { min: 120, max: 380 },
      lifespan: 900,
      scale: { start: 1.2, end: 0 },
      quantity: 40,
      tint: [PAL.gold, PAL.cyan, PAL.magenta],
      emitting: false
    });
    burst.setDepth(92);
    burst.explode(40);
    this.cameras.main.shake(220, 0.004);

    this.time.delayedCall(2000, () => this.scene.start('Shop'));
  }

  private runLost(): void {
    this.phase = 'lost';
    snd.lose();
    const overlay = this.add.graphics().setDepth(90);
    overlay.fillStyle(0x0b0910, 0.75);
    overlay.fillRect(0, 0, W, H);
    this.add
      .text(W / 2, 330, 'HUSTLED.', { fontFamily: FONT.display, fontSize: '64px', color: CSS.red })
      .setOrigin(0.5)
      .setDepth(91);
    this.time.delayedCall(1600, () =>
      this.scene.start('GameOver', { score: this.duelScore, target: this.effTarget() })
    );
  }

  // ------------------------------------------------------------------- intro

  private showIntro(): void {
    const c = this.add.container(0, 0).setDepth(100);
    const bg = this.add.graphics();
    bg.fillStyle(0x0b0910, 0.72);
    bg.fillRect(0, 0, W, H);
    const title = this.add
      .text(W / 2, 236, `DUEL ${run.duel}`, { fontFamily: FONT.display, fontSize: '58px', color: CSS.gold })
      .setOrigin(0.5);
    const target = this.add
      .text(W / 2, 306, `TARGET ${this.baseTarget}`, { fontFamily: FONT.display, fontSize: '30px', color: CSS.cyan })
      .setOrigin(0.5);
    const face = this.add.image(W / 2 - 200, 420, 'shark-pincher').setScale(1.1);
    const name = this.add.text(W / 2 - 140, 392, 'PINCHER', {
      fontFamily: FONT.display,
      fontSize: '26px',
      color: CSS.magenta
    });
    const quote = this.add.text(
      W / 2 - 140,
      428,
      '"Cute little pockets you\'ve got there."\nPockets 20% tighter · Target +10% every turn he takes',
      { fontFamily: FONT.body, fontSize: '15px', color: CSS.text, lineSpacing: 5 }
    );
    const prompt = this.add
      .text(W / 2, 560, 'CLICK TO RACK UP', { fontFamily: FONT.display, fontSize: '20px', color: CSS.dim })
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.3, duration: 550, yoyo: true, repeat: -1 });
    c.add([bg, title, target, face, name, quote, prompt]);

    const dismiss = () => {
      if (this.phase !== 'intro') return;
      this.tweens.add({
        targets: c,
        alpha: 0,
        duration: 240,
        onComplete: () => c.destroy()
      });
      this.phase = 'aim';
      this.updateHud();
    };
    this.input.once('pointerdown', dismiss);
    this.time.delayedCall(2600, dismiss);
  }
}
