/** Floating/flying text juice (spec §11). */
import Phaser from 'phaser';
import { FONT } from '../config';

export function floatText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  msg: string,
  color: string,
  size = 18,
  rise = 46
): void {
  const t = scene.add
    .text(x, y, msg, {
      fontFamily: FONT.display,
      fontSize: `${size}px`,
      color,
      stroke: '#14121a',
      strokeThickness: 5
    })
    .setOrigin(0.5)
    .setDepth(60)
    .setScale(0.4);
  scene.tweens.add({
    targets: t,
    scale: 1,
    duration: 140,
    ease: 'Back.Out'
  });
  scene.tweens.add({
    targets: t,
    y: y - rise,
    alpha: 0,
    delay: 240,
    duration: 750,
    ease: 'Cubic.Out',
    onComplete: () => t.destroy()
  });
}

/** Pops in, hangs, then flies to (tx, ty) — for scores flying to the meter. */
export function flyText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  tx: number,
  ty: number,
  msg: string,
  color: string,
  size = 34,
  onArrive?: () => void
): void {
  const t = scene.add
    .text(x, y, msg, {
      fontFamily: FONT.display,
      fontSize: `${size}px`,
      color,
      stroke: '#14121a',
      strokeThickness: 7
    })
    .setOrigin(0.5)
    .setDepth(61)
    .setScale(0.2);
  scene.tweens.add({
    targets: t,
    scale: 1.15,
    duration: 200,
    ease: 'Back.Out',
    yoyo: true,
    hold: 320,
    onComplete: () => {
      scene.tweens.add({
        targets: t,
        x: tx,
        y: ty,
        scale: 0.35,
        duration: 380,
        ease: 'Quad.In',
        onComplete: () => {
          t.destroy();
          onArrive?.();
        }
      });
    }
  });
}
