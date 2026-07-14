/** Generates every texture procedurally — no external assets. */
import Phaser from 'phaser';
import { H, PAL, TABLE, W } from '../config';
import { ROSTER } from '../data/balls';

const BALL_TEX = 40; // texture size; ball drawn at r=TABLE.ballR in the middle

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.makeBallTextures();
    this.makeFelt();
    this.makeRoomLight();
    this.makeSpark();
    this.makePincherPortrait();
    this.scene.start('Title');
  }

  private makeBallTextures(): void {
    for (const spec of ROSTER) {
      this.drawBall(`ball-${spec.id}`, spec.color, spec.accent, true);
    }
    this.drawBall('ball-cue', 0xf2eee3, 0xffffff, false);
  }

  /** Glossy cel-shaded sphere with a simple face (art spec §14). */
  private drawBall(key: string, color: number, accent: number, face: boolean): void {
    const g = this.add.graphics();
    const c = BALL_TEX / 2;
    const r = TABLE.ballR;
    const darker = Phaser.Display.Color.IntegerToColor(color).darken(28).color;

    // accent glow ring
    g.lineStyle(3, accent, 0.35);
    g.strokeCircle(c, c, r + 2.5);
    // two-tone cel shading: dark base, lighter disc offset up-left
    g.fillStyle(darker, 1);
    g.fillCircle(c, c, r);
    g.fillStyle(color, 1);
    g.fillCircle(c - 1.5, c - 2, r - 2.5);
    // bold outline
    g.lineStyle(1.5, 0x0d0b12, 0.5);
    g.strokeCircle(c, c, r);
    // gloss
    g.fillStyle(0xffffff, 0.55);
    g.fillEllipse(c - 5, c - 6.5, 8, 5);

    if (face) {
      // eyes
      g.fillStyle(0xffffff, 1);
      g.fillCircle(c - 4.5, c - 1.5, 3.3);
      g.fillCircle(c + 4.5, c - 1.5, 3.3);
      g.fillStyle(0x181420, 1);
      g.fillCircle(c - 4.2, c - 1, 1.7);
      g.fillCircle(c + 4.8, c - 1, 1.7);
      // smile
      g.lineStyle(1.6, 0x181420, 0.85);
      g.beginPath();
      g.arc(c, c + 3.5, 3.4, Phaser.Math.DegToRad(25), Phaser.Math.DegToRad(155));
      g.strokePath();
    } else {
      g.fillStyle(0x9a93a8, 0.9);
      g.fillCircle(c, c + 1, 2);
    }

    g.generateTexture(key, BALL_TEX, BALL_TEX);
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
    // backdrop + neon ring
    g.fillStyle(0x241f2e, 1);
    g.fillCircle(c, c, 44);
    g.lineStyle(2.5, PAL.magenta, 0.85);
    g.strokeCircle(c, c, 44);
    // claws behind head
    g.fillStyle(0xb03350, 1);
    g.fillCircle(c - 27, c - 12, 12);
    g.fillCircle(c + 27, c - 12, 12);
    g.fillStyle(0x241f2e, 1); // notch each claw into a pincer
    g.fillTriangle(c - 27, c - 16, c - 14, c - 12, c - 27, c - 8);
    g.fillTriangle(c + 27, c - 16, c + 14, c - 12, c + 27, c - 8);
    // head
    g.fillStyle(0xd8455f, 1);
    g.fillCircle(c, c + 8, 24);
    g.fillStyle(0xe8617a, 1);
    g.fillCircle(c - 2, c + 5, 20);
    // angry eyes
    g.fillStyle(0xffffff, 1);
    g.fillCircle(c - 8, c + 2, 6);
    g.fillCircle(c + 8, c + 2, 6);
    g.fillStyle(0x181420, 1);
    g.fillCircle(c - 7, c + 3, 2.8);
    g.fillCircle(c + 7, c + 3, 2.8);
    g.fillStyle(0xd8455f, 1); // lids slanted down-in for the scowl
    g.fillTriangle(c - 15, c - 6, c - 1, c - 6, c - 15, c + 2);
    g.fillTriangle(c + 15, c - 6, c + 1, c - 6, c + 15, c + 2);
    // flat unimpressed mouth
    g.lineStyle(2.5, 0x181420, 0.9);
    g.lineBetween(c - 7, c + 20, c + 7, c + 20);
    g.generateTexture('shark-pincher', 96, 96);
    g.destroy();
  }
}
