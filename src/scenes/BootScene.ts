/** Generates every texture procedurally — no external assets. */
import Phaser from 'phaser';
import { H, PAL, TABLE, W } from '../config';
import { ECHO_SPEC, ROSTER } from '../data/balls';

const BALL_TEX = 40; // texture size; ball drawn at r=TABLE.ballR in the middle

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.makeBallTextures();
    this.makeFelt();
    this.makeRoomLight();
    this.makeVignette();
    this.makeSpark();
    this.makePincherPortrait();
    this.makeMagpiePortrait();
    this.makeWallPortrait();
    this.makeBlocker();
    this.makeHallBackdrop();
    this.scene.start('Menu');
  }

  private makeBallTextures(): void {
    for (const spec of [...ROSTER, ECHO_SPEC]) {
      this.drawBall(`ball-${spec.id}`, spec.color, spec.accent, spec.id !== 'echo', 1);
      // 2x version for shop cards and menus so scaled-up art stays crisp
      this.drawBall(`ballbig-${spec.id}`, spec.color, spec.accent, spec.id !== 'echo', 2.6);
    }
    this.drawBall('ball-cue', 0xf2eee3, 0xffffff, false, 1);
    this.drawBall('ballbig-cue', 0xf2eee3, 0xffffff, false, 2.6);
  }

  /** Glossy cel-shaded sphere with a simple face (art spec §14). */
  private drawBall(key: string, color: number, accent: number, face: boolean, k: number): void {
    const g = this.add.graphics();
    const c = (BALL_TEX * k) / 2;
    const r = TABLE.ballR * k;
    const darker = Phaser.Display.Color.IntegerToColor(color).darken(28).color;

    // accent glow ring
    g.lineStyle(3 * k, accent, 0.35);
    g.strokeCircle(c, c, r + 2.5 * k);
    // two-tone cel shading: dark base, lighter disc offset up-left
    g.fillStyle(darker, 1);
    g.fillCircle(c, c, r);
    g.fillStyle(color, 1);
    g.fillCircle(c - 1.5 * k, c - 2 * k, r - 2.5 * k);
    // bold outline
    g.lineStyle(1.5 * k, 0x0d0b12, 0.5);
    g.strokeCircle(c, c, r);
    // gloss
    g.fillStyle(0xffffff, 0.55);
    g.fillEllipse(c - 5 * k, c - 6.5 * k, 8 * k, 5 * k);

    if (face) {
      g.fillStyle(0xffffff, 1);
      g.fillCircle(c - 4.5 * k, c - 1.5 * k, 3.3 * k);
      g.fillCircle(c + 4.5 * k, c - 1.5 * k, 3.3 * k);
      g.fillStyle(0x181420, 1);
      g.fillCircle(c - 4.2 * k, c - 1 * k, 1.7 * k);
      g.fillCircle(c + 4.8 * k, c - 1 * k, 1.7 * k);
      g.lineStyle(1.6 * k, 0x181420, 0.85);
      g.beginPath();
      g.arc(c, c + 3.5 * k, 3.4 * k, Phaser.Math.DegToRad(25), Phaser.Math.DegToRad(155));
      g.strokePath();
    } else {
      g.fillStyle(0x9a93a8, 0.9);
      g.fillCircle(c, c + 1 * k, 2 * k);
    }

    g.generateTexture(key, BALL_TEX * k, BALL_TEX * k);
    g.destroy();
  }

  /** The Wall's blocker: a scowling brick of a ball. Worth nothing. */
  private makeBlocker(): void {
    const g = this.add.graphics();
    const r = 17;
    const c = r + 4;
    g.fillStyle(0x3a3f4a, 1);
    g.fillCircle(c, c, r);
    g.fillStyle(0x4c5260, 1);
    g.fillCircle(c - 1.5, c - 2, r - 3);
    // mortar lines to sell "brick"
    g.lineStyle(1.5, 0x2a2e37, 0.9);
    g.lineBetween(c - r + 3, c - 4, c + r - 3, c - 4);
    g.lineBetween(c - r + 4, c + 5, c + r - 4, c + 5);
    g.lineBetween(c - 3, c - r + 3, c - 3, c - 4);
    g.lineBetween(c + 5, c - 4, c + 5, c + 5);
    g.lineStyle(2, 0x14121a, 0.7);
    g.strokeCircle(c, c, r);
    // grumpy brows
    g.lineStyle(2, 0x14121a, 0.9);
    g.lineBetween(c - 8, c - 7, c - 2, c - 5);
    g.lineBetween(c + 8, c - 7, c + 2, c - 5);
    g.generateTexture('blocker', (r + 4) * 2, (r + 4) * 2);
    g.destroy();
  }

  /** Spotlit felt with a soft vignette and a hint of cloth grain. */
  private makeFelt(): void {
    const tex = this.textures.createCanvas('felt', TABLE.w, TABLE.h);
    if (!tex) return;
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(
      TABLE.w / 2,
      TABLE.h / 2,
      60,
      TABLE.w / 2,
      TABLE.h / 2,
      TABLE.w * 0.62
    );
    grad.addColorStop(0, '#27835a');
    grad.addColorStop(0.55, '#1e6e4c');
    grad.addColorStop(1, '#153f2e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, TABLE.w, TABLE.h);
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * TABLE.w;
      const y = Math.random() * TABLE.h;
      ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(x, y, 1.4, 1.4);
    }
    tex.refresh();
  }

  /** Warm key light over the table + faint neon spill from the bar signs. */
  private makeRoomLight(): void {
    const tex = this.textures.createCanvas('roomlight', W, H);
    if (!tex) return;
    const ctx = tex.getContext();
    const warm = ctx.createRadialGradient(W / 2, 400, 90, W / 2, 400, 680);
    warm.addColorStop(0, 'rgba(255,214,150,0.13)');
    warm.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, W, H);
    const pink = ctx.createRadialGradient(90, 80, 10, 90, 80, 420);
    pink.addColorStop(0, 'rgba(255,77,141,0.07)');
    pink.addColorStop(1, 'rgba(255,77,141,0)');
    ctx.fillStyle = pink;
    ctx.fillRect(0, 0, W, H);
    const cyan = ctx.createRadialGradient(W - 80, H - 60, 10, W - 80, H - 60, 420);
    cyan.addColorStop(0, 'rgba(63,224,208,0.06)');
    cyan.addColorStop(1, 'rgba(63,224,208,0)');
    ctx.fillStyle = cyan;
    ctx.fillRect(0, 0, W, H);
    tex.refresh();
  }

  /** Full-screen soft vignette for depth (polish pass). */
  private makeVignette(): void {
    const tex = this.textures.createCanvas('vignette', W, H);
    if (!tex) return;
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
    g.addColorStop(0, 'rgba(8,7,12,0)');
    g.addColorStop(1, 'rgba(8,7,12,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    tex.refresh();
  }

  private makeSpark(): void {
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillCircle(4, 4, 4);
    g.generateTexture('spark', 8, 8);
    g.destroy();
  }

  /** Pincher: a mean little crab-faced shark portrait, cel style. */
  private makePincherPortrait(): void {
    const g = this.add.graphics();
    const c = 48;
    g.fillStyle(0x241f2e, 1);
    g.fillCircle(c, c, 44);
    g.lineStyle(2.5, PAL.magenta, 0.85);
    g.strokeCircle(c, c, 44);
    g.fillStyle(0xb03350, 1);
    g.fillCircle(c - 27, c - 12, 12);
    g.fillCircle(c + 27, c - 12, 12);
    g.fillStyle(0x241f2e, 1);
    g.fillTriangle(c - 27, c - 16, c - 14, c - 12, c - 27, c - 8);
    g.fillTriangle(c + 27, c - 16, c + 14, c - 12, c + 27, c - 8);
    g.fillStyle(0xd8455f, 1);
    g.fillCircle(c, c + 8, 24);
    g.fillStyle(0xe8617a, 1);
    g.fillCircle(c - 2, c + 5, 20);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(c - 8, c + 2, 6);
    g.fillCircle(c + 8, c + 2, 6);
    g.fillStyle(0x181420, 1);
    g.fillCircle(c - 7, c + 3, 2.8);
    g.fillCircle(c + 7, c + 3, 2.8);
    g.fillStyle(0xd8455f, 1);
    g.fillTriangle(c - 15, c - 6, c - 1, c - 6, c - 15, c + 2);
    g.fillTriangle(c + 15, c - 6, c + 1, c - 6, c + 15, c + 2);
    g.lineStyle(2.5, 0x181420, 0.9);
    g.lineBetween(c - 7, c + 20, c + 7, c + 20);
    g.generateTexture('shark-pincher', 96, 96);
    g.destroy();
  }

  /** The Magpie: a sly, glossy-eyed bird with a taste for shiny things. */
  private makeMagpiePortrait(): void {
    const g = this.add.graphics();
    const c = 48;
    g.fillStyle(0x241f2e, 1);
    g.fillCircle(c, c, 44);
    g.lineStyle(2.5, PAL.purple, 0.85);
    g.strokeCircle(c, c, 44);
    // head: ink-black with a purple sheen
    g.fillStyle(0x201d2b, 1);
    g.fillCircle(c, c + 4, 25);
    g.fillStyle(0x342d47, 1);
    g.fillCircle(c - 4, c, 20);
    // white chest patch
    g.fillStyle(0xe8e4f0, 1);
    g.fillEllipse(c + 2, c + 22, 26, 16);
    // beak: sharp gold-grey wedge
    g.fillStyle(0x8f8a9b, 1);
    g.fillTriangle(c + 8, c - 2, c + 34, c + 6, c + 8, c + 12);
    g.lineStyle(1.5, 0x14121a, 0.6);
    g.lineBetween(c + 8, c + 5, c + 30, c + 6);
    // one big greedy eye with a gold glint
    g.fillStyle(0xffffff, 1);
    g.fillCircle(c - 6, c - 4, 8);
    g.fillStyle(0x181420, 1);
    g.fillCircle(c - 4.5, c - 3, 4.2);
    g.fillStyle(0xffc24b, 1);
    g.fillCircle(c - 6.5, c - 5.5, 1.8);
    // sly lowered lid
    g.fillStyle(0x201d2b, 1);
    g.fillRect(c - 15, c - 13, 18, 5);
    // a stolen coin tucked under its wing
    g.fillStyle(0xffc24b, 1);
    g.fillCircle(c - 20, c + 20, 7);
    g.lineStyle(1.5, 0xa87b1e, 0.9);
    g.strokeCircle(c - 20, c + 20, 7);
    g.generateTexture('shark-magpie', 96, 96);
    g.destroy();
  }

  /** The Wall: a slab of bricks with a flat stare. */
  private makeWallPortrait(): void {
    const g = this.add.graphics();
    const c = 48;
    g.fillStyle(0x241f2e, 1);
    g.fillCircle(c, c, 44);
    g.lineStyle(2.5, 0x7a8699, 0.85);
    g.strokeCircle(c, c, 44);
    // brick slab head
    g.fillStyle(0x3a3f4a, 1);
    g.fillRoundedRect(c - 26, c - 22, 52, 48, 6);
    g.fillStyle(0x4c5260, 1);
    g.fillRoundedRect(c - 23, c - 19, 46, 20, 5);
    // mortar lines
    g.lineStyle(2, 0x2a2e37, 1);
    g.lineBetween(c - 26, c - 6, c + 26, c - 6);
    g.lineBetween(c - 26, c + 10, c + 26, c + 10);
    g.lineBetween(c - 8, c - 22, c - 8, c - 6);
    g.lineBetween(c + 10, c - 6, c + 10, c + 10);
    g.lineBetween(c - 4, c + 10, c - 4, c + 26);
    // deadpan eyes in a dark visor band
    g.fillStyle(0x181420, 0.85);
    g.fillRoundedRect(c - 20, c - 15, 40, 12, 4);
    g.fillStyle(0xf2eee3, 1);
    g.fillRect(c - 14, c - 12, 8, 5);
    g.fillRect(c + 6, c - 12, 8, 5);
    // flat mouth
    g.lineStyle(3, 0x181420, 0.9);
    g.lineBetween(c - 9, c + 18, c + 9, c + 18);
    g.generateTexture('shark-wall', 96, 96);
    g.destroy();
  }

  /** Painted backdrop for the main menu: dark hall, lamp over a table. */
  private makeHallBackdrop(): void {
    const tex = this.textures.createCanvas('hall-bg', W, H);
    if (!tex) return;
    const ctx = tex.getContext();

    // back wall
    const wall = ctx.createLinearGradient(0, 0, 0, H);
    wall.addColorStop(0, '#191622');
    wall.addColorStop(0.62, '#121017');
    wall.addColorStop(1, '#0c0a10');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);

    // floorline shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 470, W, H - 470);

    // hanging lamp cord + shade above the table
    ctx.strokeStyle = '#0a090d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, 120);
    ctx.stroke();
    ctx.fillStyle = '#221c14';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 70, 168);
    ctx.lineTo(W / 2 + 70, 168);
    ctx.lineTo(W / 2 + 34, 122);
    ctx.lineTo(W / 2 - 34, 122);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,233,189,0.55)';
    ctx.beginPath();
    ctx.ellipse(W / 2, 170, 50, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // light cone
    const cone = ctx.createLinearGradient(0, 170, 0, 560);
    cone.addColorStop(0, 'rgba(255,222,160,0.20)');
    cone.addColorStop(1, 'rgba(255,222,160,0.02)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 60, 172);
    ctx.lineTo(W / 2 + 60, 172);
    ctx.lineTo(W / 2 + 430, 560);
    ctx.lineTo(W / 2 - 430, 560);
    ctx.closePath();
    ctx.fill();

    // the table (slight perspective trapezoid)
    const tw = 640;
    const ty = 470;
    const th = 130;
    ctx.fillStyle = '#0a0810';
    ctx.beginPath(); // drop shadow
    ctx.ellipse(W / 2, ty + th + 26, tw * 0.56, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3c2a20';
    ctx.beginPath();
    ctx.moveTo(W / 2 - tw / 2, ty + th);
    ctx.lineTo(W / 2 + tw / 2, ty + th);
    ctx.lineTo(W / 2 + tw / 2 - 50, ty);
    ctx.lineTo(W / 2 - tw / 2 + 50, ty);
    ctx.closePath();
    ctx.fill();
    const feltG = ctx.createLinearGradient(0, ty, 0, ty + th);
    feltG.addColorStop(0, '#27835a');
    feltG.addColorStop(1, '#17583e');
    ctx.fillStyle = feltG;
    ctx.beginPath();
    ctx.moveTo(W / 2 - tw / 2 + 26, ty + th - 18);
    ctx.lineTo(W / 2 + tw / 2 - 26, ty + th - 18);
    ctx.lineTo(W / 2 + tw / 2 - 66, ty + 14);
    ctx.lineTo(W / 2 - tw / 2 + 66, ty + 14);
    ctx.closePath();
    ctx.fill();
    // warm pool of light on the felt
    const pool = ctx.createRadialGradient(W / 2, ty + 60, 20, W / 2, ty + 60, 300);
    pool.addColorStop(0, 'rgba(255,232,180,0.22)');
    pool.addColorStop(1, 'rgba(255,232,180,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(W / 2 - 320, ty, 640, th);
    // table legs
    ctx.fillStyle = '#241a13';
    ctx.fillRect(W / 2 - tw / 2 + 40, ty + th, 26, 74);
    ctx.fillRect(W / 2 + tw / 2 - 66, ty + th, 26, 74);

    // distant bar counter silhouette, left
    ctx.fillStyle = '#171420';
    ctx.fillRect(0, 380, 250, 340);
    ctx.fillStyle = '#100e16';
    ctx.fillRect(0, 380, 250, 16);
    // bottles on a shelf
    for (let i = 0; i < 6; i++) {
      const bx = 26 + i * 36;
      ctx.fillStyle = ['#2c4a5e', '#452c5e', '#5e2c40', '#2c5e46'][i % 4];
      ctx.fillRect(bx, 320, 14, 58);
      ctx.fillRect(bx + 4, 304, 6, 18);
    }
    ctx.fillStyle = '#0d0b12';
    ctx.fillRect(0, 300, 250, 6);

    // a faint doorway glow, right
    const door = ctx.createLinearGradient(W - 180, 0, W - 60, 0);
    door.addColorStop(0, 'rgba(63,224,208,0)');
    door.addColorStop(1, 'rgba(63,224,208,0.05)');
    ctx.fillStyle = door;
    ctx.fillRect(W - 180, 240, 120, 480);

    tex.refresh();
  }
}
