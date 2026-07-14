/** Homepage: the underground hall at closing time. Neon, dust, one lazy ball. */
import Phaser from 'phaser';
import { CSS, FONT, H, PAL, VERSION, W } from '../config';
import { snd } from '../fx/sound';
import { run } from '../state/run';
import { loadMeta, loadRun, loadSettings, saveSettings } from '../systems/save';
import { textButton } from '../ui/button';
import { slider } from '../ui/slider';

export class MenuScene extends Phaser.Scene {
  private overlay: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Menu');
  }

  create(): void {
    if (import.meta.env.DEV) {
      (window as unknown as { __cuebound?: unknown }).__cuebound = { scene: this, run };
    }
    this.overlay = null;

    // --- the hall
    this.add.image(W / 2, H / 2, 'hall-bg');
    this.add.image(W / 2, H / 2, 'roomlight').setAlpha(0.8);

    // neon bar signs (flickering)
    const sign1 = this.add
      .text(125, 236, 'THE FELT PIT', {
        fontFamily: FONT.display,
        fontSize: '20px',
        color: CSS.magenta,
        resolution: 2
      })
      .setOrigin(0.5)
      .setShadow(0, 0, CSS.magenta, 14, false, true);
    const sign2 = this.add
      .text(W - 120, 300, 'OPEN LATE', {
        fontFamily: FONT.display,
        fontSize: '15px',
        color: CSS.cyan,
        resolution: 2
      })
      .setOrigin(0.5)
      .setAngle(-4)
      .setShadow(0, 0, CSS.cyan, 12, false, true);
    const flicker = () => {
      const target = Math.random() < 0.5 ? sign1 : sign2;
      this.tweens.add({
        targets: target,
        alpha: 0.25 + Math.random() * 0.3,
        duration: 60,
        yoyo: true,
        repeat: Math.random() < 0.3 ? 2 : 0
      });
      this.time.delayedCall(1200 + Math.random() * 3800, flicker);
    };
    this.time.delayedCall(1500, flicker);

    // drifting dust motes in the lamplight
    this.add.particles(0, 0, 'spark', {
      x: { min: W / 2 - 380, max: W / 2 + 380 },
      y: { min: 180, max: 560 },
      lifespan: 9000,
      speedX: { min: 3, max: 14 },
      speedY: { min: -4, max: 4 },
      scale: { min: 0.05, max: 0.14 },
      alpha: { start: 0, end: 0.16, ease: 'Sine.InOut', random: true },
      quantity: 1,
      frequency: 320,
      blendMode: Phaser.BlendModes.ADD
    });

    // one ball forever rolling across the felt
    const roller = this.add.image(-40, 540, 'ball-comet').setScale(0.95);
    const roll = () => {
      roller.setPosition(-40, 536 + Math.random() * 26);
      this.tweens.add({
        targets: roller,
        x: W + 40,
        rotation: 26,
        duration: 15000,
        ease: 'Sine.InOut',
        onComplete: () => this.time.delayedCall(2600, roll)
      });
    };
    roll();

    this.add.image(W / 2, H / 2, 'vignette');

    // --- title treatment
    const logo = this.add
      .text(W / 2, 148, 'CUEBOUND', {
        fontFamily: FONT.display,
        fontSize: '92px',
        color: CSS.cyan,
        stroke: '#0d3b36',
        strokeThickness: 10,
        resolution: 2
      })
      .setOrigin(0.5)
      .setShadow(0, 0, CSS.cyan, 26, false, true);
    this.tweens.add({ targets: logo, scale: 1.015, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    this.add
      .text(W / 2, 216, 'rack up. cash out. don\'t get sharked.', {
        fontFamily: FONT.body,
        fontSize: '19px',
        fontStyle: 'italic',
        color: CSS.dim,
        resolution: 2
      })
      .setOrigin(0.5);

    // --- menu
    const save = loadRun();
    const items: { label: string; onClick: () => void }[] = [
      { label: 'NEW RUN', onClick: () => this.newRun() }
    ];
    if (save) items.push({ label: 'CONTINUE', onClick: () => this.continueRun() });
    items.push(
      { label: 'HOW TO PLAY', onClick: () => this.showHowTo() },
      { label: 'SETTINGS', onClick: () => this.showSettings() },
      { label: 'QUIT', onClick: () => this.quit() }
    );
    const y0 = save ? 306 : 330;
    items.forEach((item, i) => {
      const primary = item.label === 'NEW RUN' || item.label === 'CONTINUE';
      textButton(this, W / 2, y0 + i * 58, 300, 47, item.label, item.onClick, {
        size: 18,
        edge: primary ? PAL.gold : PAL.cyan,
        color: primary ? CSS.gold : CSS.text
      });
    });
    if (save) {
      this.add
        .text(W / 2 + 170, y0 + 58, `duel ${save.duel} · $${save.money}`, {
          fontFamily: FONT.body,
          fontSize: '13px',
          color: CSS.dim,
          resolution: 2
        })
        .setOrigin(0, 0.5);
    }

    // --- corner details
    this.add
      .text(18, H - 14, `v${VERSION} — Phase 2`, {
        fontFamily: FONT.body,
        fontSize: '13px',
        color: CSS.dim,
        resolution: 2
      })
      .setOrigin(0, 1);
    const meta = loadMeta();
    if (meta.bestShot > 0 || meta.bestDuel > 0) {
      this.add
        .text(W - 18, H - 14, `best shot ${meta.bestShot} · furthest duel ${meta.bestDuel}`, {
          fontFamily: FONT.body,
          fontSize: '13px',
          color: CSS.dim,
          resolution: 2
        })
        .setOrigin(1, 1);
    }

    // the bar hums once the player touches anything (autoplay policy)
    this.input.once('pointerdown', () => {
      snd.unlock();
      snd.startMusic();
    });
  }

  private newRun(): void {
    run.newRun();
    this.startGame('Duel');
  }

  private continueRun(): void {
    const save = loadRun();
    if (!save) return;
    run.restore(save);
    this.startGame(save.stage === 'shop' ? 'Shop' : 'Duel');
  }

  private startGame(scene: string): void {
    this.cameras.main.fadeOut(320, 8, 7, 12);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(scene));
  }

  private quit(): void {
    window.close();
    this.time.delayedCall(150, () => {
      const t = this.add
        .text(W / 2, 660, 'your browser wants you to close the tab yourself', {
          fontFamily: FONT.body,
          fontSize: '14px',
          color: CSS.dim,
          resolution: 2
        })
        .setOrigin(0.5);
      this.tweens.add({ targets: t, alpha: 0, delay: 2200, duration: 600, onComplete: () => t.destroy() });
    });
  }

  // ------------------------------------------------------------- overlays

  private buildOverlay(title: string, height: number): Phaser.GameObjects.Container {
    this.overlay?.destroy();
    const c = this.add.container(0, 0).setDepth(200);
    const block = this.add
      .rectangle(W / 2, H / 2, W, H, 0x0b0910, 0.72)
      .setInteractive(); // swallow clicks behind the panel
    const panelW = 640;
    const px = W / 2 - panelW / 2;
    const py = H / 2 - height / 2;
    const g = this.add.graphics();
    g.fillStyle(PAL.panel, 0.98);
    g.fillRoundedRect(px, py, panelW, height, 18);
    g.lineStyle(2, PAL.panelEdge, 0.35);
    g.strokeRoundedRect(px, py, panelW, height, 18);
    const t = this.add
      .text(W / 2, py + 40, title, { fontFamily: FONT.display, fontSize: '28px', color: CSS.cyan, resolution: 2 })
      .setOrigin(0.5);
    c.add([block, g, t]);
    const close = textButton(this, W / 2, py + height - 44, 160, 40, 'CLOSE', () => {
      c.destroy();
      if (this.overlay === c) this.overlay = null;
    });
    c.add(close.container);
    this.overlay = c;
    return c;
  }

  private showHowTo(): void {
    const c = this.buildOverlay('HOW TO PLAY', 470);
    const lines = [
      ['THE DUEL', 'Reach the Target score in 6 shots (+2 re-racks) while the shark leans on you.'],
      ['SHOOTING', 'Drag on the felt to aim, release to fire. Longer drag = more power.'],
      ['SCORING', 'Shot = (ball bases + flat bonuses) x Mult. Potting N balls adds +0.25x(N-1).'],
      ['THE TABLE', 'Pockets deal personalities each duel. Hot-zones buff balls that roll through.'],
      ['SPIN & CALLS', 'Spend spin charges for english. Call a ball + pocket for x1.5 on that ball.'],
      ['THE BREAK', 'Stop the sweeping marker in the green for a wide scatter, +2x first shot and $5.']
    ];
    lines.forEach(([head, body], i) => {
      const y = 205 + i * 52;
      c.add(
        this.add.text(W / 2 - 280, y, head, {
          fontFamily: FONT.display,
          fontSize: '13px',
          color: CSS.gold,
          resolution: 2
        })
      );
      c.add(
        this.add.text(W / 2 - 160, y - 1, body, {
          fontFamily: FONT.body,
          fontSize: '13.5px',
          color: CSS.text,
          wordWrap: { width: 430 },
          resolution: 2
        })
      );
    });
  }

  private showSettings(): void {
    const c = this.buildOverlay('SETTINGS', 340);
    const s = loadSettings();
    const py = H / 2 - 170;

    c.add(
      this.add.text(W / 2 - 270, py + 100, 'MUSIC', {
        fontFamily: FONT.display,
        fontSize: '15px',
        color: CSS.text,
        resolution: 2
      })
    );
    c.add(
      slider(this, W / 2 + 60, py + 110, 300, s.music, (v) => {
        s.music = v;
        snd.setVolumes(s.music, s.sfx);
        saveSettings(s);
      })
    );

    c.add(
      this.add.text(W / 2 - 270, py + 156, 'SFX', {
        fontFamily: FONT.display,
        fontSize: '15px',
        color: CSS.text,
        resolution: 2
      })
    );
    c.add(
      slider(this, W / 2 + 60, py + 166, 300, s.sfx, (v) => {
        s.sfx = v;
        snd.setVolumes(s.music, s.sfx);
        saveSettings(s);
        snd.click();
      })
    );

    const fsLabel = () => (this.scale.isFullscreen ? 'FULLSCREEN: ON' : 'FULLSCREEN: OFF');
    const fsBtn = textButton(this, W / 2, py + 232, 260, 42, fsLabel(), () => {
      if (this.scale.isFullscreen) this.scale.stopFullscreen();
      else this.scale.startFullscreen();
      this.time.delayedCall(120, () => fsBtn.setLabel(fsLabel()));
    });
    c.add(fsBtn.container);
  }
}
