/** Chunky neon-edged button used across scenes. */
import Phaser from 'phaser';
import { CSS, FONT, PAL } from '../config';
import { snd } from '../fx/sound';

export interface Button {
  container: Phaser.GameObjects.Container;
  setLabel(s: string): void;
  setEnabled(b: boolean): void;
}

export function textButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  onClick: () => void,
  opts: { size?: number; color?: string; edge?: number } = {}
): Button {
  const size = opts.size ?? 17;
  const edge = opts.edge ?? PAL.cyan;
  const container = scene.add.container(x, y).setDepth(30);
  const g = scene.add.graphics();
  const text = scene.add
    .text(0, 0, label, { fontFamily: FONT.display, fontSize: `${size}px`, color: opts.color ?? CSS.text })
    .setOrigin(0.5);
  container.add([g, text]);
  container.setSize(w, h);

  let enabled = true;
  const draw = (glow: number) => {
    g.clear();
    g.fillStyle(enabled ? 0x2a2338 : 0x201c29, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
    g.lineStyle(2, edge, enabled ? 0.45 + glow : 0.12);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 10);
  };
  draw(0);

  container.setInteractive(
    new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h),
    Phaser.Geom.Rectangle.Contains
  );
  container.on('pointerover', () => {
    if (!enabled) return;
    snd.hover();
    draw(0.5);
    scene.tweens.add({ targets: container, scale: 1.05, duration: 90 });
  });
  container.on('pointerout', () => {
    draw(0);
    scene.tweens.add({ targets: container, scale: 1, duration: 90 });
  });
  container.on('pointerdown', () => {
    if (!enabled) return;
    snd.click();
    scene.tweens.add({ targets: container, scale: 0.95, duration: 60, yoyo: true });
    onClick();
  });

  return {
    container,
    setLabel(s: string) {
      text.setText(s);
    },
    setEnabled(b: boolean) {
      enabled = b;
      text.setAlpha(b ? 1 : 0.35);
      draw(0);
    }
  };
}
