/** The duel: top-down pool vs. the circuit's sharks. Heart of the game. */
import Phaser from 'phaser';
import { CSS, FONT, H, PAL, TABLE, TUNE, W } from '../config';
import { BallSpec, ECHO_SPEC, RARE_POOL, specById } from '../data/balls';
import { P_INFO, Personality, dealPockets, pocketPositions } from '../data/pockets';
import { SharkDef, sharkForDuel } from '../data/sharks';
import { floatText, flyText } from '../fx/effects';
import { snd } from '../fx/sound';
import { run } from '../state/run';
import { PottedEvent, ShotContext, resolveShot } from '../systems/scoring';
import { Button, textButton } from '../ui/button';

type Phase = 'intro' | 'break' | 'aim' | 'rolling' | 'resolving' | 'shark' | 'won' | 'lost';
type SpinType = 'none' | 'top' | 'back' | 'left' | 'right';
type Spread = 'wide' | 'normal' | 'tight';

interface TableBall {
  img: Phaser.Physics.Matter.Image;
  spec: BallSpec;
  railTouches: number;
  potted: boolean;
  zoneHits: Set<number>;
}

interface HotZone {
  type: 'warm' | 'charged' | 'spring';
  x: number;
  y: number;
  r: number;
  consumed: boolean;
  gfx: Phaser.GameObjects.Container | null;
}

const ZONE_INFO = {
  warm: { color: 0xffc24b, css: CSS.gold, label: 'WARM +10' },
  charged: { color: 0xff4d8d, css: CSS.magenta, label: 'CHARGE +0.5x' },
  spring: { color: 0x3fe0d0, css: CSS.cyan, label: 'SPRING +1' }
} as const;

const SPIN_CHARS: Record<SpinType, string> = { none: '–', top: '▲', back: '▼', left: '◀', right: '▶' };
const PARK = { x: -400, y: -400 }; // where potted bodies wait off-table

export class DuelScene extends Phaser.Scene {
  private phase!: Phase;
  private shark!: SharkDef;
  private stolenSpec: BallSpec | null = null;
  private shotsLeft!: number;
  private reracksLeft!: number;
  private duelScore!: number;
  private shownScore!: number;
  private pressureTurns!: number;
  private baseTarget!: number;
  private pocketPers!: Personality[];
  private pockets!: { x: number; y: number }[];
  private balls!: TableBall[];
  private blockers!: Phaser.Physics.Matter.Image[];
  private zones!: HotZone[];
  private cue!: Phaser.Physics.Matter.Image;
  private cuePotted!: boolean;
  private ballByBody!: Map<number, TableBall>;
  private potQueue!: PottedEvent[];
  private scratched!: boolean;
  private shotStart!: number;
  private pocketFactor!: number;
  private breakMult!: number; // pending perfect-break bonus (first shot)
  private shotBreakMult!: number;
  private shotIndex!: number;

  // spin
  private spinType!: SpinType;
  private spinUsedThisShot!: boolean;
  private spinContactDone!: boolean;
  private spinEnglishLeft!: number;
  private cuePrev!: Phaser.Math.Vector2;
  private spinButtons!: Map<SpinType, { c: Phaser.GameObjects.Container; g: Phaser.GameObjects.Graphics; t: Phaser.GameObjects.Text }>;

  // called shot
  private callMode!: 'off' | 'ball' | 'pocket';
  private call!: { tb: TableBall; pocketIndex: number } | null;
  private callGfx!: Phaser.GameObjects.Graphics;
  private callBtn!: Button;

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
  private spinPipsGfx!: Phaser.GameObjects.Graphics;
  private rerackBtn!: Button;
  private powerFill!: Phaser.GameObjects.Graphics;
  private hintText!: Phaser.GameObjects.Text;
  private breakTag: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('Duel');
  }

  create(): void {
    // per-duel state (scene instances persist across restarts — reset here)
    this.phase = 'intro';
    this.shark = sharkForDuel(run.duel);
    this.stolenSpec = null;
    this.shotsLeft = TUNE.shotsPerDuel;
    this.reracksLeft = TUNE.reracksPerDuel;
    this.duelScore = 0;
    this.shownScore = 0;
    this.pressureTurns = 0;
    this.baseTarget = run.baseTarget();
    this.balls = [];
    this.blockers = [];
    this.zones = [];
    this.ballByBody = new Map();
    this.potQueue = [];
    this.scratched = false;
    this.cuePotted = false;
    this.breakMult = 0;
    this.shotBreakMult = 0;
    this.shotIndex = 0;
    this.spinType = 'none';
    this.spinUsedThisShot = false;
    this.spinContactDone = false;
    this.spinEnglishLeft = 0;
    this.cuePrev = new Phaser.Math.Vector2();
    this.callMode = 'off';
    this.call = null;
    this.aiming = false;
    this.aimDir = new Phaser.Math.Vector2(1, 0);
    this.aimPower = 0;
    this.pocketFactor = this.shark.pocketFactor;
    this.breakTag = null;

    this.L = TABLE.cx - TABLE.w / 2;
    this.R = TABLE.cx + TABLE.w / 2;
    this.T = TABLE.cy - TABLE.h / 2;
    this.B = TABLE.cy + TABLE.h / 2;
    this.pockets = pocketPositions();
    this.pocketPers = dealPockets(run.locks);

    if (this.shark.stealsHighest && run.owned.length > 0) {
      this.stolenSpec = run.owned.reduce((a, b) => (b.base > a.base ? b : a));
    }

    this.drawTable();
    this.buildWalls();
    this.drawPockets();
    this.spawnCue();
    this.buildHud();
    this.bindInput();
    this.wireCollisions();
    this.add.image(W / 2, H / 2, 'vignette').setDepth(15);
    this.cameras.main.fadeIn(300, 8, 7, 12);
    this.showIntro();

    run.recordMeta();
    run.save('duel');

    if (import.meta.env.DEV) {
      (window as unknown as { __cuebound?: unknown }).__cuebound = { scene: this, run };
    }
  }

  // ------------------------------------------------------------- table & art

  private drawTable(): void {
    this.add.image(W / 2, H / 2, 'roomlight').setDepth(0);

    const g = this.add.graphics().setDepth(1);
    const { rail } = TABLE;
    g.fillStyle(0x000000, 0.45);
    g.fillRoundedRect(this.L - rail - 4, this.T - rail + 8, TABLE.w + rail * 2 + 8, TABLE.h + rail * 2 + 8, 26);
    g.fillStyle(PAL.wood, 1);
    g.fillRoundedRect(this.L - rail, this.T - rail, TABLE.w + rail * 2, TABLE.h + rail * 2, 22);
    g.lineStyle(2, PAL.woodLight, 0.7);
    g.strokeRoundedRect(this.L - rail + 3, this.T - rail + 3, TABLE.w + rail * 2 - 6, TABLE.h + rail * 2 - 6, 19);

    this.add.image(TABLE.cx, TABLE.cy, 'felt').setDepth(1);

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
      g.fillStyle(0x07060a, 1);
      g.fillCircle(p.x, p.y, TABLE.pocketR);
      g.lineStyle(3, PAL.brass, 0.9);
      g.strokeCircle(p.x, p.y, TABLE.pocketR);
      if (this.pocketPers[i] !== 'neutral') {
        g.lineStyle(6, info.color, 0.22);
        g.strokeCircle(p.x, p.y, TABLE.pocketR + 7);
        g.lineStyle(2.5, info.color, 0.85);
        g.strokeCircle(p.x, p.y, TABLE.pocketR + 4);
      }
      const top = p.y < TABLE.cy;
      const ly = top ? this.T - TABLE.rail - 13 : this.B + TABLE.rail + 13;
      const locked = run.locks.has(i);
      this.add
        .text(p.x, ly, (locked ? '[LOCK] ' : '') + info.label, {
          fontFamily: FONT.display,
          fontSize: '12.5px',
          color: info.css,
          stroke: '#0d0b12',
          strokeThickness: 4,
          resolution: 2
        })
        .setOrigin(0.5)
        .setDepth(3);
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
    const seg = (x1: number, x2: number, y: number) => mk((x1 + x2) / 2, y, Math.max(4, x2 - x1), th);
    const segV = (y1: number, y2: number, x: number) => mk(x, (y1 + y2) / 2, th, Math.max(4, y2 - y1));

    seg(L + gap, TABLE.cx - gap, T - th / 2);
    seg(TABLE.cx + gap, R - gap, T - th / 2);
    seg(L + gap, TABLE.cx - gap, B + th / 2);
    seg(TABLE.cx + gap, R - gap, B + th / 2);
    segV(T + gap, B - gap, L - th / 2);
    segV(T + gap, B - gap, R + th / 2);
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
    const tb: TableBall = { img, spec, railTouches: 0, potted: false, zoneHits: new Set() };
    this.ballByBody.set((img.body as MatterJS.BodyType).id, tb);
    this.balls.push(tb);
    return tb;
  }

  private rackSpecs(): BallSpec[] {
    if (!this.stolenSpec) return [...run.owned];
    const out = [...run.owned];
    const idx = out.indexOf(this.stolenSpec);
    if (idx >= 0) out.splice(idx, 1);
    return out;
  }

  private clusterSpots(n: number, avoid: { x: number; y: number; d?: number }[], spread: Spread): { x: number; y: number }[] {
    const center = { x: TABLE.cx + 175, y: TABLE.cy };
    const spots: { x: number; y: number }[] = [];
    const minDist = spread === 'wide' ? 34 : spread === 'tight' ? 29 : TABLE.ballR * 2.25;
    const ok = (x: number, y: number) => {
      if (x < this.L + 44 || x > this.R - 44 || y < this.T + 44 || y > this.B - 44) return false;
      for (const p of this.pockets) if (Phaser.Math.Distance.Between(x, y, p.x, p.y) < 72) return false;
      for (const s of spots) if (Phaser.Math.Distance.Between(x, y, s.x, s.y) < minDist) return false;
      for (const a of avoid) if (Phaser.Math.Distance.Between(x, y, a.x, a.y) < (a.d ?? TABLE.ballR * 3)) return false;
      return true;
    };
    for (let i = 0; i < n; i++) {
      let placed = false;
      for (let t = 0; t < 500 && !placed; t++) {
        let x: number;
        let y: number;
        if (spread === 'wide') {
          x = this.L + 60 + Math.random() * (TABLE.w - 120);
          y = this.T + 54 + Math.random() * (TABLE.h - 108);
        } else {
          const base = spread === 'tight' ? 16 : 24;
          const growth = spread === 'tight' ? 0.35 : 0.6;
          const rad = base + Math.random() * (spread === 'tight' ? 60 : 95) + t * growth;
          const ang = Math.random() * Math.PI * 2;
          x = center.x + Math.cos(ang) * rad;
          y = center.y + Math.sin(ang) * rad * 0.75;
        }
        if (ok(x, y)) {
          spots.push({ x, y });
          placed = true;
        }
      }
      if (!placed) spots.push({ x: center.x - 120 + i * 30, y: this.T + 60 });
    }
    return spots;
  }

  private avoidList(): { x: number; y: number; d?: number }[] {
    const out: { x: number; y: number; d?: number }[] = [];
    if (this.cue?.body && !this.cuePotted) out.push({ x: this.cue.x, y: this.cue.y, d: TABLE.ballR * 3 });
    for (const b of this.blockers) out.push({ x: b.x, y: b.y, d: 46 });
    return out;
  }

  private spawnRack(spread: Spread): void {
    const specs = this.rackSpecs();
    const spots = this.clusterSpots(specs.length, this.avoidList(), spread);
    specs.forEach((spec, i) => this.makeBall(spec, spots[i].x, spots[i].y));
  }

  /** Reposition every existing (even potted) ball — re-rack / fresh rack. */
  private repositionRack(): void {
    const spots = this.clusterSpots(this.balls.length, this.avoidList(), 'normal');
    this.balls.forEach((tb, i) => {
      tb.potted = false;
      tb.railTouches = 0;
      tb.zoneHits.clear();
      tb.img.setStatic(false);
      tb.img.setPosition(spots[i].x, spots[i].y);
      tb.img.setVelocity(0, 0);
      tb.img.setVisible(true).setScale(1).setAlpha(1);
    });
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
      const clear =
        this.balls.every((b) => b.potted || Phaser.Math.Distance.Between(x, y, b.img.x, b.img.y) > TABLE.ballR * 2.4) &&
        this.blockers.every((b) => Phaser.Math.Distance.Between(x, y, b.x, b.y) > 44);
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

  // --------------------------------------------------------------- hot-zones

  private rollZones(): void {
    for (const z of this.zones) z.gfx?.destroy();
    this.zones = [];
    const count = run.duel >= 3 ? 2 : 1;
    const types: HotZone['type'][] = [];
    for (let i = 0; i < count; i++) {
      const r = Math.random();
      types.push(r < 0.4 ? 'warm' : r < 0.8 ? 'charged' : 'spring');
    }
    for (const type of types) {
      let x = TABLE.cx;
      let y = TABLE.cy;
      for (let t = 0; t < 300; t++) {
        x = this.L + 100 + Math.random() * (TABLE.w - 200);
        y = this.T + 90 + Math.random() * (TABLE.h - 180);
        const clearPockets = this.pockets.every((p) => Phaser.Math.Distance.Between(x, y, p.x, p.y) > 95);
        const clearZones = this.zones.every((z) => Phaser.Math.Distance.Between(x, y, z.x, z.y) > 150);
        if (clearPockets && clearZones) break;
      }
      const zone: HotZone = { type, x, y, r: TUNE.zoneRadius, consumed: false, gfx: null };
      zone.gfx = this.drawZone(zone);
      this.zones.push(zone);
    }
  }

  private drawZone(zone: HotZone): Phaser.GameObjects.Container {
    const info = ZONE_INFO[zone.type];
    const c = this.add.container(zone.x, zone.y).setDepth(2);
    const g = this.add.graphics();
    g.fillStyle(info.color, 0.11);
    g.fillCircle(0, 0, zone.r);
    g.lineStyle(2, info.color, 0.55);
    g.strokeCircle(0, 0, zone.r);
    g.lineStyle(5, info.color, 0.14);
    g.strokeCircle(0, 0, zone.r - 5);
    const t = this.add
      .text(0, 0, info.label, {
        fontFamily: FONT.display,
        fontSize: '11px',
        color: info.css,
        stroke: '#0d2018',
        strokeThickness: 3,
        resolution: 2
      })
      .setOrigin(0.5)
      .setAlpha(0.9);
    c.add([g, t]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, duration: 400 });
    this.tweens.add({ targets: g, scale: 1.05, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    return c;
  }

  private trackZones(): void {
    if (this.zones.length === 0) return;
    for (const tb of this.balls) {
      if (tb.potted) continue;
      this.zones.forEach((zone, i) => {
        if (tb.zoneHits.has(i)) return;
        if (Phaser.Math.Distance.Between(tb.img.x, tb.img.y, zone.x, zone.y) < zone.r) {
          tb.zoneHits.add(i);
          if (zone.type === 'spring' && !zone.consumed && run.spinCharges < run.spinMax) {
            zone.consumed = true;
            run.spinCharges++;
            snd.zoneRefund();
            floatText(this, zone.x, zone.y - 20, '+1 SPIN', CSS.cyan, 16);
            this.updateHud();
          }
        }
      });
    }
  }

  // ---------------------------------------------------------------- blockers

  private dropBlocker(): void {
    if (this.blockers.length >= TUNE.blockerMax) return;
    let x = TABLE.cx;
    let y = TABLE.cy;
    for (let t = 0; t < 300; t++) {
      x = this.L + 140 + Math.random() * (TABLE.w - 280);
      y = this.T + 70 + Math.random() * (TABLE.h - 140);
      const clearBalls = this.balls.every((b) => b.potted || Phaser.Math.Distance.Between(x, y, b.img.x, b.img.y) > 52);
      const clearCue = this.cuePotted || Phaser.Math.Distance.Between(x, y, this.cue.x, this.cue.y) > 70;
      const clearPockets = this.pockets.every((p) => Phaser.Math.Distance.Between(x, y, p.x, p.y) > 90);
      if (clearBalls && clearCue && clearPockets) break;
    }
    const img = this.matter.add.image(x, y, 'blocker', undefined, {
      shape: { type: 'circle', radius: TUNE.blockerR },
      label: 'blocker',
      restitution: 0.6,
      friction: 0,
      frictionStatic: 0,
      frictionAir: 0.035,
      density: 0.0028
    });
    img.setDepth(5);
    img.setScale(1.7).setAlpha(0);
    this.tweens.add({ targets: img, scale: 1, alpha: 1, duration: 260, ease: 'Back.In' });
    this.time.delayedCall(270, () => {
      snd.blocker();
      this.cameras.main.shake(90, 0.003);
    });
    this.blockers.push(img);
  }

  private vanishBlocker(img: Phaser.Physics.Matter.Image, pocketIdx: number): void {
    this.blockers = this.blockers.filter((b) => b !== img);
    const p = this.pockets[pocketIdx];
    const burst = this.add.particles(p.x, p.y, 'spark', {
      speed: { min: 40, max: 140 },
      lifespan: 350,
      scale: { start: 0.7, end: 0 },
      quantity: 8,
      tint: 0x7a8699,
      emitting: false
    });
    burst.setDepth(7);
    burst.explode(8);
    this.time.delayedCall(500, () => burst.destroy());
    snd.thud(1);
    floatText(this, p.x, p.y < TABLE.cy ? p.y + 30 : p.y - 30, 'blocker gone', CSS.dim, 13);
    this.matter.world.remove(img.body as MatterJS.BodyType);
    img.destroy();
  }

  // --------------------------------------------------------------------- HUD

  private buildHud(): void {
    const g = this.add.graphics().setDepth(20);
    g.fillStyle(PAL.panel, 0.94);
    g.fillRoundedRect(12, 8, W - 24, 76, 12);
    g.lineStyle(1.5, PAL.panelEdge, 0.22);
    g.strokeRoundedRect(12, 8, W - 24, 76, 12);
    // bottom control bar
    g.fillStyle(PAL.panel, 0.9);
    g.fillRoundedRect(12, 680, W - 24, 32, 10);
    g.lineStyle(1.5, PAL.panelEdge, 0.16);
    g.strokeRoundedRect(12, 680, W - 24, 32, 10);

    this.add.image(50, 46, this.shark.portrait).setScale(0.7).setDepth(21);
    this.add
      .text(94, 16, `DUEL ${run.duel} — ${this.shark.name}`, {
        fontFamily: FONT.display,
        fontSize: '17px',
        color: CSS.gold,
        resolution: 2
      })
      .setDepth(21);
    this.add
      .text(94, 44, this.shark.gimmick, { fontFamily: FONT.body, fontSize: '12px', color: CSS.dim, resolution: 2 })
      .setDepth(21);

    // target meter
    this.scoreText = this.add
      .text(380, 13, 'SCORE 0', { fontFamily: FONT.display, fontSize: '15px', color: CSS.cyan, resolution: 2 })
      .setDepth(21);
    this.targetText = this.add
      .text(830, 13, `TARGET ${this.baseTarget}`, { fontFamily: FONT.display, fontSize: '15px', color: CSS.gold, resolution: 2 })
      .setOrigin(1, 0)
      .setDepth(21);
    const mg = this.add.graphics().setDepth(21);
    mg.fillStyle(0x0f0c16, 1);
    mg.fillRoundedRect(380, 37, 450, 18, 9);
    mg.lineStyle(1.5, PAL.panelEdge, 0.3);
    mg.strokeRoundedRect(380, 37, 450, 18, 9);
    this.meterFill = this.add.graphics().setDepth(22);
    this.pressureText = this.add
      .text(605, 60, '', { fontFamily: FONT.display, fontSize: '10px', color: CSS.red, resolution: 2 })
      .setOrigin(0.5, 0)
      .setDepth(21);

    this.add
      .text(868, 14, 'CASH', { fontFamily: FONT.display, fontSize: '10px', color: CSS.dim, resolution: 2 })
      .setDepth(21);
    this.moneyText = this.add
      .text(868, 30, `$${run.money}`, { fontFamily: FONT.display, fontSize: '24px', color: CSS.gold, resolution: 2 })
      .setDepth(21);

    this.add
      .text(985, 14, 'SHOTS', { fontFamily: FONT.display, fontSize: '10px', color: CSS.dim, resolution: 2 })
      .setDepth(21);
    this.pipsGfx = this.add.graphics().setDepth(21);

    this.add
      .text(1120, 14, 'SPIN', { fontFamily: FONT.display, fontSize: '10px', color: CSS.dim, resolution: 2 })
      .setDepth(21);
    this.spinPipsGfx = this.add.graphics().setDepth(21);

    // ------- bottom bar
    this.add
      .text(36, 696, 'POWER', { fontFamily: FONT.display, fontSize: '12px', color: CSS.dim, resolution: 2 })
      .setOrigin(0, 0.5)
      .setDepth(21);
    const pb = this.add.graphics().setDepth(21);
    pb.fillStyle(0x0f0c16, 1);
    pb.fillRoundedRect(102, 688, 196, 16, 8);
    pb.lineStyle(1.5, PAL.panelEdge, 0.3);
    pb.strokeRoundedRect(102, 688, 196, 16, 8);
    this.powerFill = this.add.graphics().setDepth(22);

    this.add
      .text(346, 696, 'ENGLISH', { fontFamily: FONT.display, fontSize: '12px', color: CSS.dim, resolution: 2 })
      .setOrigin(0, 0.5)
      .setDepth(21);
    this.spinButtons = new Map();
    (['none', 'top', 'back', 'left', 'right'] as SpinType[]).forEach((type, i) => {
      this.makeSpinButton(440 + i * 34, 696, type);
    });

    this.callBtn = textButton(this, 680, 696, 130, 26, 'CALL SHOT', () => this.toggleCall(), {
      size: 12,
      edge: PAL.magenta
    });

    this.hintText = this.add
      .text(905, 696, '', { fontFamily: FONT.body, fontSize: '12px', color: CSS.dim, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(21);

    this.rerackBtn = textButton(this, 1190, 696, 140, 26, `RE-RACK ×${this.reracksLeft}`, () => this.doRerack(), {
      size: 12,
      edge: PAL.gold
    });

    this.aimGfx = this.add.graphics().setDepth(8);
    this.callGfx = this.add.graphics().setDepth(7);
    this.updateHud();
  }

  private makeSpinButton(x: number, y: number, type: SpinType): void {
    const c = this.add.container(x, y).setDepth(21);
    const g = this.add.graphics();
    const t = this.add
      .text(0, 0, SPIN_CHARS[type], { fontFamily: FONT.display, fontSize: '13px', color: CSS.text, resolution: 2 })
      .setOrigin(0.5);
    c.add([g, t]);
    c.setSize(30, 30);
    c.setInteractive(new Phaser.Geom.Circle(0, 0, 15), Phaser.Geom.Circle.Contains);
    c.on('pointerdown', () => this.selectSpin(type));
    c.on('pointerover', () => snd.hover());
    this.spinButtons.set(type, { c, g, t });
    this.paintSpinButton(type);
  }

  private paintSpinButton(type: SpinType): void {
    const btn = this.spinButtons.get(type);
    if (!btn) return;
    const selected = this.spinType === type;
    const usable = type === 'none' || run.spinCharges > 0;
    btn.g.clear();
    btn.g.fillStyle(selected ? 0x11424d : 0x241f31, 1);
    btn.g.fillCircle(0, 0, 14);
    btn.g.lineStyle(2, selected ? PAL.cyan : 0x3fe0d0, selected ? 0.95 : 0.25);
    btn.g.strokeCircle(0, 0, 14);
    btn.t.setColor(selected ? CSS.cyan : CSS.text);
    btn.c.setAlpha(usable ? 1 : 0.3);
  }

  private selectSpin(type: SpinType): void {
    if (this.phase !== 'aim') return;
    if (type !== 'none' && run.spinCharges <= 0) return;
    this.spinType = this.spinType === type ? 'none' : type;
    snd.spinSelect();
    for (const t of this.spinButtons.keys()) this.paintSpinButton(t);
    this.updateHint();
  }

  private effTarget(): number {
    return Math.round(this.baseTarget * (1 + TUNE.pressureStep * this.pressureTurns));
  }

  private updateHud(): void {
    this.scoreText.setText(`SCORE ${Math.round(this.shownScore)}`);
    this.targetText.setText(`TARGET ${this.effTarget()}`);
    this.moneyText.setText(`$${run.money}`);
    this.pressureText.setText(
      this.pressureTurns > 0
        ? `${this.shark.name} LEANS IN — TARGET +${Math.round(this.pressureTurns * TUNE.pressureStep * 100)}%`
        : ''
    );

    const frac = Phaser.Math.Clamp(this.shownScore / this.effTarget(), 0, 1);
    this.meterFill.clear();
    if (frac > 0) {
      this.meterFill.fillStyle(frac >= 1 ? PAL.gold : PAL.cyan, 1);
      this.meterFill.fillRoundedRect(382, 39, Math.max(10, 446 * frac), 14, 7);
    }

    this.pipsGfx.clear();
    for (let i = 0; i < TUNE.shotsPerDuel; i++) {
      const x = 988 + i * 17;
      if (i < this.shotsLeft) {
        this.pipsGfx.fillStyle(PAL.cyan, 1);
        this.pipsGfx.fillCircle(x, 46, 6);
      } else {
        this.pipsGfx.lineStyle(1.5, PAL.cyan, 0.3);
        this.pipsGfx.strokeCircle(x, 46, 6);
      }
    }

    this.spinPipsGfx.clear();
    for (let i = 0; i < run.spinMax; i++) {
      const x = 1124 + i * 16;
      const y = 46;
      if (i < run.spinCharges) {
        this.spinPipsGfx.fillStyle(PAL.purple, 1);
        this.spinPipsGfx.fillTriangle(x, y - 6, x + 6, y, x, y + 6);
        this.spinPipsGfx.fillTriangle(x, y - 6, x - 6, y, x, y + 6);
      } else {
        this.spinPipsGfx.lineStyle(1.2, PAL.purple, 0.35);
        this.spinPipsGfx.strokeCircle(x, y, 5);
      }
    }

    this.rerackBtn.setLabel(`RE-RACK ×${this.reracksLeft}`);
    this.rerackBtn.setEnabled(this.phase === 'aim' && this.reracksLeft > 0);
    this.callBtn.setLabel(this.call ? 'CALL SET ✕' : this.callMode !== 'off' ? 'CANCEL CALL' : 'CALL SHOT');
    this.callBtn.setEnabled(this.phase === 'aim');
    for (const t of this.spinButtons.keys()) this.paintSpinButton(t);
    this.updateHint();
  }

  private updateHint(): void {
    let hint = '';
    if (this.phase === 'aim') {
      if (this.callMode === 'ball') hint = 'click a ball to call it';
      else if (this.callMode === 'pocket') hint = 'now click its pocket';
      else if (this.breakMult > 0) hint = `+${TUNE.breakPerfectMult}x waiting on your first shot — drag to aim`;
      else hint = 'drag on the felt to aim · release to fire';
    } else if (this.phase === 'rolling') {
      hint = '...';
    }
    this.hintText.setText(hint);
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
    const zone = this.add.zone(TABLE.cx, TABLE.cy, TABLE.w + 120, TABLE.h + 88).setInteractive();
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.phase !== 'aim') return;
      if (this.callMode === 'ball') {
        this.pickCallBall(p);
        return;
      }
      if (this.callMode === 'pocket') {
        this.pickCallPocket(p);
        return;
      }
      if (this.cuePotted) return;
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

  // ------------------------------------------------------------- called shot

  private toggleCall(): void {
    if (this.phase !== 'aim') return;
    if (this.call || this.callMode !== 'off') {
      this.call = null;
      this.callMode = 'off';
      this.callGfx.clear();
    } else {
      this.callMode = 'ball';
    }
    this.updateHud();
  }

  private pickCallBall(p: Phaser.Input.Pointer): void {
    let best: TableBall | null = null;
    let bd = 44;
    for (const tb of this.balls) {
      if (tb.potted) continue;
      const d = Phaser.Math.Distance.Between(p.x, p.y, tb.img.x, tb.img.y);
      if (d < bd) {
        bd = d;
        best = tb;
      }
    }
    if (!best) return;
    this.call = { tb: best, pocketIndex: -1 };
    this.callMode = 'pocket';
    snd.click();
    this.drawCall();
    this.updateHud();
  }

  private pickCallPocket(p: Phaser.Input.Pointer): void {
    let best = -1;
    let bd = 64;
    this.pockets.forEach((pk, i) => {
      const d = Phaser.Math.Distance.Between(p.x, p.y, pk.x, pk.y);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best < 0 || !this.call) return;
    this.call.pocketIndex = best;
    this.callMode = 'off';
    snd.callSet();
    this.drawCall();
    this.updateHud();
  }

  private drawCall(): void {
    const g = this.callGfx;
    g.clear();
    if (!this.call) return;
    const tb = this.call.tb;
    g.lineStyle(2.5, PAL.magenta, 0.95);
    g.strokeCircle(tb.img.x, tb.img.y, TABLE.ballR + 5);
    if (this.call.pocketIndex >= 0) {
      const pk = this.pockets[this.call.pocketIndex];
      g.lineStyle(3, PAL.magenta, 0.9);
      g.strokeCircle(pk.x, pk.y, TABLE.pocketR + 9);
      g.lineStyle(1.5, PAL.magenta, 0.5);
      this.dashLine(g, tb.img.x, tb.img.y, pk.x, pk.y);
    }
  }

  // -------------------------------------------------------------------- aim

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
    this.powerFill.fillRoundedRect(104, 690, Math.max(8, 192 * power), 12, 6);
  }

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

    // nearest obstacle along the ray (ghost-ball contact)
    interface Hit {
      t: number;
      x: number;
      y: number;
      r: number;
      arrow: boolean;
    }
    const candidates: Hit[] = [];
    const test = (bx: number, by: number, br: number, arrow: boolean) => {
      const RR = TABLE.ballR + br;
      const cx = bx - ox;
      const cy = by - oy;
      const proj = cx * d.x + cy * d.y;
      if (proj <= 0) return;
      const disc = proj * proj - (cx * cx + cy * cy) + RR * RR;
      if (disc <= 0) return;
      const tt = proj - Math.sqrt(disc);
      if (tt > 0) candidates.push({ t: tt, x: bx, y: by, r: br, arrow });
    };
    for (const b of this.balls) if (!b.potted) test(b.img.x, b.img.y, TABLE.ballR, true);
    for (const b of this.blockers) test(b.x, b.y, TUNE.blockerR, false);

    const wall = this.castToWall(ox, oy, d.x, d.y);
    g.lineStyle(2, 0xffffff, 0.75);

    let h: Hit | null = null;
    for (const cand of candidates) if (!h || cand.t < h.t) h = cand;
    if (h && h.t < wall.t) {
      const px = ox + d.x * h.t;
      const py = oy + d.y * h.t;
      this.dashLine(g, ox, oy, px, py);
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.strokeCircle(px, py, TABLE.ballR);
      if (h.arrow) {
        const nlen = Math.hypot(h.x - px, h.y - py) || 1;
        g.lineStyle(2.5, PAL.gold, 0.9);
        g.lineBetween(h.x, h.y, h.x + ((h.x - px) / nlen) * 58, h.y + ((h.y - py) / nlen) * 58);
      }
    } else if (wall.t < 3000) {
      const px = ox + d.x * wall.t;
      const py = oy + d.y * wall.t;
      this.dashLine(g, ox, oy, px, py);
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
    if (this.spinType !== 'none') {
      // english indicator riding on the cue ball
      const off = { top: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] }[this.spinType];
      g.fillStyle(PAL.purple, 0.95);
      g.fillCircle(ox + off[0] * 8, oy + off[1] * 8, 3.4);
    }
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
    this.spinContactDone = false;
    this.spinEnglishLeft = 3;
    this.shotBreakMult = this.shotIndex === 0 ? this.breakMult : 0;
    this.breakMult = 0;
    this.breakTag?.destroy();
    this.breakTag = null;
    this.shotIndex++;
    for (const b of this.balls) {
      b.railTouches = 0;
      b.zoneHits.clear();
    }
    for (const z of this.zones) z.consumed = false;
    this.spinUsedThisShot = this.spinType !== 'none';
    if (this.spinUsedThisShot) {
      run.spinCharges--;
      floatText(this, this.cue.x, this.cue.y - 26, '-1 SPIN', CSS.purple, 14);
    }
    this.callGfx.clear();
    const speed = TUNE.minShotSpeed + (TUNE.maxShotSpeed - TUNE.minShotSpeed) * this.aimPower;
    this.cue.setVelocity(this.aimDir.x * speed, this.aimDir.y * speed);
    this.cuePrev.set(this.aimDir.x * speed, this.aimDir.y * speed);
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
          const other = rail === a ? b : a;
          const tb = this.ballByBody.get(other.id);
          if (tb && !tb.potted) tb.railTouches++;
          if (other.label === 'cue') this.applyEnglish();
          snd.thud(speed / 14);
        } else {
          const cueInvolved = a.label === 'cue' || b.label === 'cue';
          const ballInvolved = a.label === 'ball' || b.label === 'ball';
          if (cueInvolved && ballInvolved) this.applyFollowDraw();
          snd.clack(speed / TUNE.maxShotSpeed);
        }
      }
    });
  }

  /** Topspin/backspin: nudge the cue along/against its pre-impact line. */
  private applyFollowDraw(): void {
    if (this.spinContactDone || (this.spinType !== 'top' && this.spinType !== 'back')) return;
    this.spinContactDone = true;
    const dir = this.cuePrev.clone().normalize();
    const boost = this.spinType === 'top' ? TUNE.spinTopBoost : -TUNE.spinBackBoost;
    const scale = Phaser.Math.Clamp(this.cuePrev.length() / 14, 0.4, 1.2);
    this.time.delayedCall(30, () => {
      if (this.phase !== 'rolling' || this.cuePotted || !this.cue.body) return;
      const body = this.cue.body as MatterJS.BodyType;
      this.cue.setVelocity(body.velocity.x + dir.x * boost * scale, body.velocity.y + dir.y * boost * scale);
    });
  }

  /** Side english: throw the cue's line off each rail bounce. */
  private applyEnglish(): void {
    if ((this.spinType !== 'left' && this.spinType !== 'right') || this.spinEnglishLeft <= 0) return;
    this.spinEnglishLeft--;
    const turn = this.spinType === 'right' ? TUNE.spinEnglishTurn : -TUNE.spinEnglishTurn;
    this.time.delayedCall(25, () => {
      if (this.phase !== 'rolling' || this.cuePotted || !this.cue.body) return;
      const body = this.cue.body as MatterJS.BodyType;
      const v = new Phaser.Math.Vector2(body.velocity.x, body.velocity.y).rotate(turn);
      this.cue.setVelocity(v.x, v.y);
    });
  }

  update(): void {
    if (this.phase !== 'rolling') return;
    this.trackZones();
    this.checkPockets();

    const active: MatterJS.BodyType[] = [];
    if (!this.cuePotted) active.push(this.cue.body as MatterJS.BodyType);
    for (const b of this.balls) if (!b.potted) active.push(b.img.body as MatterJS.BodyType);
    for (const b of this.blockers) if (b.body) active.push(b.body as MatterJS.BodyType);
    let moving = false;
    for (const body of active) {
      if (body.speed > 0.005 && body.speed < TUNE.stopSpeed) {
        const img = body.gameObject as Phaser.Physics.Matter.Image | null;
        img?.setVelocity(0, 0);
      } else if (body.speed >= TUNE.stopSpeed) {
        moving = true;
      }
    }
    if (!this.cuePotted) {
      const body = this.cue.body as MatterJS.BodyType;
      this.cuePrev.set(body.velocity.x, body.velocity.y);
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
    const pocketAt = (x: number, y: number): number => {
      for (let i = 0; i < 6; i++) {
        if (Phaser.Math.Distance.Between(x, y, this.pockets[i].x, this.pockets[i].y) < capture) return i;
      }
      return inGap(x, y) ? nearestPocket(x, y) : -1;
    };

    for (const b of this.balls) {
      if (b.potted) continue;
      const idx = pocketAt(b.img.x, b.img.y);
      if (idx >= 0) this.potObjectBall(b, idx);
    }
    for (const b of [...this.blockers]) {
      const idx = pocketAt(b.x, b.y);
      if (idx >= 0) this.vanishBlocker(b, idx);
    }
    if (!this.cuePotted) {
      const idx = pocketAt(this.cue.x, this.cue.y);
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

    let warm = 0;
    let charged = 0;
    for (const zi of tb.zoneHits) {
      if (this.zones[zi]?.type === 'warm') warm++;
      if (this.zones[zi]?.type === 'charged') charged++;
    }
    const called = this.call !== null && this.call.tb === tb && this.call.pocketIndex === pocketIdx;
    this.potQueue.push({
      spec: tb.spec,
      pocket: pers,
      pocketIndex: pocketIdx,
      railTouches: tb.railTouches,
      warmZones: warm,
      chargedZones: charged,
      called
    });
    snd.pot(this.potQueue.length - 1);

    const lx = Phaser.Math.Clamp(pocket.x, this.L + 40, this.R - 40);
    const top = pocket.y < TABLE.cy;
    floatText(this, lx, pocket.y + (top ? 30 : -30), `+${tb.spec.base}`, CSS.white, 19);
    if (called) {
      floatText(this, lx, pocket.y + (top ? 78 : -78), 'CALLED! ×1.5', CSS.magenta, 17);
      snd.callSet();
    }
    if (tb.spec.id === 'banker') floatText(this, lx, pocket.y + (top ? 56 : -56), '+$2', CSS.green, 16);
    if (pers === 'money') floatText(this, lx + 26, pocket.y + (top ? 56 : -56), '+$4', CSS.green, 16);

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
    if (!this.cuePotted) this.cue.setVelocity(0, 0);
    for (const b of this.balls) if (!b.potted) b.img.setVelocity(0, 0);

    const ctx: ShotContext = {
      potted: this.potQueue,
      scratched: this.scratched,
      spinApplied: this.spinUsedThisShot,
      breakMult: this.shotBreakMult,
      rails: {
        live: run.rails.has('live'),
        kickback: run.rails.has('kickback'),
        echo: run.rails.has('echo')
      }
    };
    const outcome = resolveShot(ctx);
    if (this.cuePotted) this.respawnCue();
    this.call = null;
    this.callGfx.clear();
    this.spinType = 'none';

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
      const pts = Number.isInteger(outcome.points) ? outcome.points : outcome.points.toFixed(1);
      floatText(this, TABLE.cx, TABLE.cy + 34, `(${pts}${flatPart}) × ${outcome.mult.toFixed(2)}`, CSS.dim, 18, 30);
      for (let i = 0; i < Math.min(outcome.multParts.length, 5); i++) {
        const mp = outcome.multParts[i];
        floatText(this, TABLE.cx, TABLE.cy + 66 + i * 24, `${mp.label}  +${mp.amount.toFixed(2)}×`, CSS.magenta, 14, 24);
      }
      const big = outcome.combo >= 2 || outcome.score >= 60;
      flyText(this, TABLE.cx, TABLE.cy - 24, 605, 46, `+${outcome.score}`, CSS.gold, big ? 44 : 32, () => {
        snd.scoreLand(big);
        this.animateScoreTo(this.duelScore);
      });
      if (outcome.combo >= 2) {
        this.cameras.main.shake(120 + outcome.combo * 60, 0.0035 + outcome.combo * 0.0015);
      }
    } else {
      floatText(this, TABLE.cx, TABLE.cy - 20, 'no drop', CSS.dim, 20, 30);
    }

    if (outcome.echoSpawn) this.time.delayedCall(500, () => this.spawnEchoBall());

    this.updateHud();
    this.time.delayedCall(1250, () => this.postShot());
  }

  private spawnEchoBall(): void {
    const spots = this.clusterSpots(1, this.avoidList(), 'wide');
    const tb = this.makeBall(ECHO_SPEC, spots[0].x, spots[0].y);
    tb.img.setAlpha(0).setScale(1.6);
    this.tweens.add({ targets: tb.img, alpha: 1, scale: 1, duration: 320, ease: 'Back.Out' });
    snd.echoSpawn();
    floatText(this, spots[0].x, spots[0].y - 26, 'ECHO +10', CSS.cyan, 15);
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
      this.repositionRack();
      floatText(this, TABLE.cx, TABLE.cy - 60, 'FRESH RACK', CSS.cyan, 30);
    }
    this.sharkTurn();
  }

  private sharkTurn(): void {
    this.phase = 'shark';
    this.pressureTurns++;
    snd.pressure();
    if (this.shark.dropsBlockers) this.dropBlocker();

    const headline =
      this.shark.id === 'pincher'
        ? 'PINCHER TIGHTENS THE SCREWS'
        : this.shark.id === 'magpie'
          ? 'THE MAGPIE PREENS'
          : 'THE WALL BUILDS';
    const sub = this.shark.dropsBlockers
      ? `Blocker dropped · Target now ${Math.round(this.baseTarget * (1 + TUNE.pressureStep * this.pressureTurns))}`
      : `Target squeezed to ${Math.round(this.baseTarget * (1 + TUNE.pressureStep * this.pressureTurns))}`;

    const c = this.add.container(W + 200, 150).setDepth(70);
    const bg = this.add.graphics();
    bg.fillStyle(0x241f2e, 0.96);
    bg.fillRoundedRect(-190, -44, 380, 88, 14);
    bg.lineStyle(2, this.shark.color, 0.8);
    bg.strokeRoundedRect(-190, -44, 380, 88, 14);
    const face = this.add.image(-140, 0, this.shark.portrait).setScale(0.7);
    const t1 = this.add.text(-95, -26, headline, {
      fontFamily: FONT.display,
      fontSize: '15px',
      color: CSS.magenta,
      resolution: 2
    });
    const t2 = this.add.text(-95, 2, sub, { fontFamily: FONT.body, fontSize: '14px', color: CSS.text, resolution: 2 });
    c.add([bg, face, t1, t2]);
    this.tweens.add({ targets: c, x: W / 2 + 240, duration: 260, ease: 'Back.Out' });
    this.tweens.add({
      targets: c,
      alpha: 0,
      delay: 1150,
      duration: 220,
      onComplete: () => {
        c.destroy();
        this.rollZones(); // hot-zones shift every shot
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
    this.call = null;
    this.callMode = 'off';
    this.callGfx.clear();
    this.repositionRack();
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

    // shark-specific defeat rewards (spec §5)
    let rewardLine = '';
    if (this.shark.id === 'magpie') {
      run.addMoney(TUNE.magpieCash);
      const rare = specById(RARE_POOL[Math.floor(Math.random() * RARE_POOL.length)]);
      run.owned.push(rare);
      rewardLine = `The Magpie coughs up +$${TUNE.magpieCash} · ${rare.name} joins your rack`;
      if (this.stolenSpec) rewardLine += ` · your ${this.stolenSpec.name} returns`;
    } else if (this.shark.id === 'wall') {
      run.addMoney(TUNE.wallCash);
      if (run.spinMax < TUNE.spinMaxCap) {
        run.spinMax++;
        run.spinCharges = Math.min(run.spinMax, run.spinCharges + 1);
        rewardLine = `The Wall crumbles: +$${TUNE.wallCash} · +1 max spin`;
      } else {
        rewardLine = `The Wall crumbles: +$${TUNE.wallCash}`;
      }
    }
    run.lastRewardText = rewardLine;
    run.recordMeta();
    run.save('shop');
    snd.win();
    this.updateHud();

    const overlay = this.add.graphics().setDepth(90);
    overlay.fillStyle(0x0b0910, 0.7);
    overlay.fillRect(0, 0, W, H);
    this.add
      .text(W / 2, 290, 'DUEL WON', { fontFamily: FONT.display, fontSize: '64px', color: CSS.gold, resolution: 2 })
      .setOrigin(0.5)
      .setDepth(91)
      .setShadow(0, 0, CSS.gold, 22, false, true);
    this.add
      .text(W / 2, 362, `+$${run.lastWinBonus} win bonus · +$${run.lastInterest} interest`, {
        fontFamily: FONT.body,
        fontSize: '19px',
        color: CSS.green,
        resolution: 2
      })
      .setOrigin(0.5)
      .setDepth(91);
    if (rewardLine) {
      this.add
        .text(W / 2, 394, rewardLine, { fontFamily: FONT.body, fontSize: '16px', color: CSS.cyan, resolution: 2 })
        .setOrigin(0.5)
        .setDepth(91);
    }

    const burst = this.add.particles(W / 2, 290, 'spark', {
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

    this.time.delayedCall(2100, () => this.scene.start('Shop'));
  }

  private runLost(): void {
    this.phase = 'lost';
    run.recordMeta();
    snd.lose();
    const overlay = this.add.graphics().setDepth(90);
    overlay.fillStyle(0x0b0910, 0.75);
    overlay.fillRect(0, 0, W, H);
    this.add
      .text(W / 2, 330, 'HUSTLED.', { fontFamily: FONT.display, fontSize: '64px', color: CSS.red, resolution: 2 })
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
      .text(W / 2, 210, `DUEL ${run.duel}`, { fontFamily: FONT.display, fontSize: '58px', color: CSS.gold, resolution: 2 })
      .setOrigin(0.5);
    const target = this.add
      .text(W / 2, 280, `TARGET ${this.baseTarget}`, { fontFamily: FONT.display, fontSize: '30px', color: CSS.cyan, resolution: 2 })
      .setOrigin(0.5);
    const face = this.add.image(W / 2 - 200, 400, this.shark.portrait).setScale(1.1);
    const name = this.add.text(W / 2 - 140, 366, this.shark.name, {
      fontFamily: FONT.display,
      fontSize: '26px',
      color: Phaser.Display.Color.IntegerToColor(this.shark.color).rgba,
      resolution: 2
    });
    let introLines = `${this.shark.quote}\n${this.shark.intro}`;
    if (this.stolenSpec) introLines += `\nSteals your ${this.stolenSpec.name} (base ${this.stolenSpec.base}) this duel!`;
    const quote = this.add.text(W / 2 - 140, 402, introLines, {
      fontFamily: FONT.body,
      fontSize: '15px',
      color: CSS.text,
      lineSpacing: 5,
      resolution: 2
    });
    const prompt = this.add
      .text(W / 2, 560, 'CLICK FOR THE BREAK', { fontFamily: FONT.display, fontSize: '20px', color: CSS.dim, resolution: 2 })
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.3, duration: 550, yoyo: true, repeat: -1 });
    c.add([bg, title, target, face, name, quote, prompt]);

    const dismiss = () => {
      if (this.phase !== 'intro') return;
      this.phase = 'break';
      this.tweens.add({ targets: c, alpha: 0, duration: 240, onComplete: () => c.destroy() });
      if (this.stolenSpec) {
        snd.steal();
        floatText(this, TABLE.cx, TABLE.cy - 40, `MAGPIE STEALS YOUR ${this.stolenSpec.name.toUpperCase()}!`, CSS.purple, 22);
      }
      this.startBreak();
    };
    this.input.once('pointerdown', dismiss);
    this.time.delayedCall(2800, dismiss);
  }

  // ----------------------------------------------------------- break minigame

  private startBreak(): void {
    const c = this.add.container(0, 0).setDepth(96);
    const bg = this.add.rectangle(W / 2, H / 2, W, H, 0x0b0910, 0.55);
    const title = this.add
      .text(W / 2, 250, 'THE BREAK', { fontFamily: FONT.display, fontSize: '44px', color: CSS.cyan, resolution: 2 })
      .setOrigin(0.5)
      .setShadow(0, 0, CSS.cyan, 16, false, true);

    const bw = 520;
    const bh = 30;
    const bx = W / 2 - bw / 2;
    const by = 350;
    const bar = this.add.graphics();
    bar.fillStyle(0x0f0c16, 1);
    bar.fillRoundedRect(bx - 4, by - 4, bw + 8, bh + 8, 10);
    // weak / good / perfect bands
    bar.fillStyle(0x5a2b35, 1);
    bar.fillRoundedRect(bx, by, bw, bh, 7);
    const goodW = TUNE.breakGoodWindow * bw;
    bar.fillStyle(0xa8842e, 1);
    bar.fillRect(bx + bw / 2 - goodW, by, goodW * 2, bh);
    const perfW = TUNE.breakPerfectWindow * bw;
    bar.fillStyle(0x2e8c5a, 1);
    bar.fillRect(bx + bw / 2 - perfW, by, perfW * 2, bh);
    bar.lineStyle(1.5, PAL.panelEdge, 0.4);
    bar.strokeRoundedRect(bx - 4, by - 4, bw + 8, bh + 8, 10);

    const marker = this.add.rectangle(bx, by + bh / 2, 5, bh + 14, 0xffffff);
    const hint = this.add
      .text(W / 2, 420, 'CLICK TO STRIKE — land the green for a perfect break', {
        fontFamily: FONT.body,
        fontSize: '16px',
        color: CSS.text,
        resolution: 2
      })
      .setOrigin(0.5);
    c.add([bg, title, bar, marker, hint]);

    const sweep = { t: 0 };
    const tween = this.tweens.add({
      targets: sweep,
      t: 1,
      duration: TUNE.breakSweepMs,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
      onUpdate: () => marker.setX(bx + sweep.t * bw)
    });

    const stop = () => {
      tween.stop();
      const off = Math.abs(sweep.t - 0.5);
      const quality = off <= TUNE.breakPerfectWindow ? 2 : off <= TUNE.breakGoodWindow ? 1 : 0;
      snd.breakResult(quality);

      let msg: string;
      let color: string;
      let spread: Spread;
      if (quality === 2) {
        msg = `PERFECT BREAK!  +${TUNE.breakPerfectMult}× on your first shot · +$${TUNE.breakPerfectCash}`;
        color = CSS.green;
        spread = 'wide';
        this.breakMult = TUNE.breakPerfectMult;
        run.addMoney(TUNE.breakPerfectCash);
        this.cameras.main.shake(200, 0.006);
      } else if (quality === 1) {
        msg = `GOOD BREAK  +$${TUNE.breakGoodCash}`;
        color = CSS.gold;
        spread = 'normal';
        run.addMoney(TUNE.breakGoodCash);
        this.cameras.main.shake(120, 0.003);
      } else {
        msg = 'WEAK BREAK — the rack barely opens';
        color = CSS.red;
        spread = 'tight';
      }
      hint.setText('');
      const result = this.add
        .text(W / 2, 420, msg, { fontFamily: FONT.display, fontSize: '22px', color, resolution: 2 })
        .setOrigin(0.5);
      c.add(result);

      this.spawnRack(spread);
      this.rollZones();
      snd.strike(quality === 2 ? 1 : 0.5);

      this.time.delayedCall(1000, () => {
        this.tweens.add({ targets: c, alpha: 0, duration: 240, onComplete: () => c.destroy() });
        this.phase = 'aim';
        if (this.breakMult > 0) {
          this.breakTag = this.add
            .text(605, 62, `+${TUNE.breakPerfectMult}× FIRST SHOT READY`, {
              fontFamily: FONT.display,
              fontSize: '11px',
              color: CSS.green,
              resolution: 2
            })
            .setOrigin(0.5, 0)
            .setDepth(23);
        }
        this.updateHud();
      });
    };
    bg.setInteractive();
    bg.once('pointerdown', stop);
  }
}
