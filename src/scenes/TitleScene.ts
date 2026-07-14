/** Title card: neon sign over a dark hall. Click to start a run. */
import Phaser from 'phaser';
import { CSS, FONT, H, W } from '../config';
import { snd } from '../fx/sound';
import { run } from '../state/run';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    this.add.image(W / 2, H / 2, 'roomlight').setAlpha(0.9);

    const logo = this.add
      .text(W / 2, 240, 'CUEBOUND', {
        fontFamily: FONT.display,
        fontSize: '96px',
        color: CSS.cyan,
        stroke: '#0d3b36',
        strokeThickness: 10
      })
      .setOrigin(0.5)
      .setShadow(0, 0, CSS.cyan, 24, false, true);

    this.add
      .text(W / 2, 318, 'an underground pool circuit roguelite', {
        fontFamily: FONT.body,
        fontSize: '20px',
        fontStyle: 'italic',
        color: CSS.dim
      })
      .setOrigin(0.5);

    this.add
      .text(
        W / 2,
        430,
        'Rack up combos. Read the pockets. Beat the Target\nbefore the shark leans on you.',
        {
          fontFamily: FONT.body,
          fontSize: '17px',
          color: CSS.text,
          align: 'center',
          lineSpacing: 6
        }
      )
      .setOrigin(0.5);

    const prompt = this.add
      .text(W / 2, 540, 'CLICK TO BREAK IN', {
        fontFamily: FONT.display,
        fontSize: '26px',
        color: CSS.gold
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });

    this.add
      .text(W / 2, 660, 'drag to aim · release to fire · Phase 1 MVP', {
        fontFamily: FONT.body,
        fontSize: '14px',
        color: CSS.dim
      })
      .setOrigin(0.5);

    this.tweens.add({ targets: logo, scale: 1.02, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    this.input.once('pointerdown', () => {
      snd.unlock();
      snd.click();
      run.newRun();
      this.scene.start('Duel');
    });
  }
}
