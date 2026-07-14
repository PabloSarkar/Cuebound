/** Run over. Show the damage, offer another go. */
import Phaser from 'phaser';
import { CSS, FONT, H, PAL, W } from '../config';
import { run } from '../state/run';
import { clearRun } from '../systems/save';
import { textButton } from '../ui/button';

export class GameOverScene extends Phaser.Scene {
  private finalScore = 0;
  private finalTarget = 0;

  constructor() {
    super('GameOver');
  }

  init(data: { score?: number; target?: number }): void {
    this.finalScore = data.score ?? 0;
    this.finalTarget = data.target ?? 0;
  }

  create(): void {
    if (import.meta.env.DEV) {
      (window as unknown as { __cuebound?: unknown }).__cuebound = { scene: this, run };
    }
    clearRun(); // a lost run cannot be continued
    run.recordMeta();

    this.add.image(W / 2, H / 2, 'roomlight').setAlpha(0.5);
    this.add.image(W / 2, H / 2, 'vignette');
    this.cameras.main.fadeIn(300, 8, 7, 12);

    this.add
      .text(W / 2, 170, 'HUSTLED OUT OF THE HALL', {
        fontFamily: FONT.display,
        fontSize: '52px',
        color: CSS.red,
        resolution: 2
      })
      .setOrigin(0.5)
      .setShadow(0, 0, CSS.red, 18, false, true);

    this.add
      .text(W / 2, 236, `The circuit racks your cue on duel ${run.duel}.`, {
        fontFamily: FONT.body,
        fontSize: '19px',
        fontStyle: 'italic',
        color: CSS.dim,
        resolution: 2
      })
      .setOrigin(0.5);

    const lines = [
      `Duels won            ${run.duelsWon}`,
      `Final duel           ${this.finalScore} / ${this.finalTarget} needed`,
      `Best shot            ${run.bestShot}`,
      `Balls in the bag     ${run.owned.length}`,
      `Cash earned          $${run.totalEarned}`
    ];
    const panel = this.add.graphics();
    panel.fillStyle(PAL.panel, 0.95);
    panel.fillRoundedRect(W / 2 - 250, 290, 500, 200, 14);
    panel.lineStyle(1.5, PAL.panelEdge, 0.25);
    panel.strokeRoundedRect(W / 2 - 250, 290, 500, 200, 14);
    this.add
      .text(W / 2, 390, lines.join('\n'), {
        fontFamily: 'Courier New, monospace',
        fontSize: '19px',
        color: CSS.text,
        lineSpacing: 10,
        resolution: 2
      })
      .setOrigin(0.5);

    textButton(
      this,
      W / 2 - 150,
      570,
      270,
      54,
      "RACK 'EM AGAIN",
      () => {
        run.newRun();
        this.scene.start('Duel');
      },
      { size: 19, edge: PAL.gold, color: CSS.gold }
    );
    textButton(this, W / 2 + 160, 570, 240, 54, 'MAIN MENU', () => this.scene.start('Menu'), {
      size: 19
    });
  }
}
