/** Simple draggable volume slider. */
import Phaser from 'phaser';
import { PAL } from '../config';

export function slider(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  initial: number,
  onChange: (v: number) => void
): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const track = scene.add.graphics();
  track.fillStyle(0x0f0c16, 1);
  track.fillRoundedRect(-w / 2, -4, w, 8, 4);
  const fill = scene.add.graphics();
  const knob = scene.add.circle(0, 0, 10, PAL.cyan);
  knob.setStrokeStyle(2, 0x0d3b36);
  c.add([track, fill, knob]);

  let value = Phaser.Math.Clamp(initial, 0, 1);
  const redraw = () => {
    const kx = -w / 2 + value * w;
    knob.setPosition(kx, 0);
    fill.clear();
    fill.fillStyle(PAL.cyan, 0.5);
    fill.fillRoundedRect(-w / 2, -4, Math.max(8, value * w), 8, 4);
  };
  redraw();

  knob.setInteractive({ useHandCursor: true, draggable: true });
  knob.on('drag', (_p: Phaser.Input.Pointer, dragX: number) => {
    value = Phaser.Math.Clamp((dragX + w / 2) / w, 0, 1);
    redraw();
    onChange(value);
  });
  // click anywhere on the track to jump
  const hit = scene.add
    .zone(0, 0, w + 24, 28)
    .setInteractive({ useHandCursor: true });
  hit.on('pointerdown', (p: Phaser.Input.Pointer) => {
    const local = p.x - (c.x + (c.parentContainer?.x ?? 0));
    value = Phaser.Math.Clamp((local + w / 2) / w, 0, 1);
    redraw();
    onChange(value);
  });
  c.addAt(hit, 0);
  return c;
}
