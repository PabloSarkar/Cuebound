/** The Back Room: 4 offers (balls + a pocket-lock table upgrade), $2 re-roll. */
import Phaser from 'phaser';
import { CSS, FONT, H, PAL, TUNE, W } from '../config';
import { BallSpec, ROSTER } from '../data/balls';
import { P_INFO, POCKET_NAMES, Personality } from '../data/pockets';
import { floatText } from '../fx/effects';
import { snd } from '../fx/sound';
import { run } from '../state/run';
import { textButton } from '../ui/button';

type ShopItem =
  | { kind: 'ball'; spec: BallSpec; price: number }
  | { kind: 'lock'; pocketIndex: number; pers: Personality; price: number };

const CARD_W = 250;
const CARD_H = 320;

export class ShopScene extends Phaser.Scene {
  private items!: (ShopItem | null)[];
  private cards!: Phaser.GameObjects.Container[];
  private moneyText!: Phaser.GameObjects.Text;

  constructor() {
    super('Shop');
  }

  create(): void {
    if (import.meta.env.DEV) {
      (window as unknown as { __cuebound?: unknown }).__cuebound = { scene: this, run };
    }
    this.add.image(W / 2, H / 2, 'roomlight').setAlpha(0.75);

    this.add
      .text(W / 2, 56, 'THE BACK ROOM', { fontFamily: FONT.display, fontSize: '42px', color: CSS.cyan })
      .setOrigin(0.5)
      .setShadow(0, 0, CSS.cyan, 16, false, true);
    this.add
      .text(W / 2, 102, `Duel ${run.duel} cleared · win bonus +$${run.lastWinBonus} · interest +$${run.lastInterest}`, {
        fontFamily: FONT.body,
        fontSize: '17px',
        color: CSS.green
      })
      .setOrigin(0.5);

    this.moneyText = this.add
      .text(W - 60, 60, `$${run.money}`, { fontFamily: FONT.display, fontSize: '40px', color: CSS.gold })
      .setOrigin(1, 0.5)
      .setDepth(21);

    this.cards = [];
    this.items = this.rollItems();
    this.renderCards();

    textButton(this, W / 2 - 170, 640, 200, 46, `RE-ROLL  $${TUNE.rerollCost}`, () => {
      if (run.money < TUNE.rerollCost) {
        floatText(this, W / 2 - 170, 600, 'not enough cash', CSS.red, 16);
        return;
      }
      run.addMoney(-TUNE.rerollCost);
      this.items = this.rollItems();
      this.renderCards();
      this.refreshMoney();
    });

    textButton(
      this,
      W / 2 + 190,
      640,
      260,
      46,
      'NEXT DUEL →',
      () => {
        run.duel++;
        this.scene.start('Duel');
      },
      { edge: PAL.gold, color: CSS.gold }
    );

    const next = Math.round(TUNE.target1 * Math.pow(TUNE.targetMul, run.duel));
    this.add
      .text(W / 2 + 190, 678, `next up: Duel ${run.duel + 1} · Target ${next} · Pincher again`, {
        fontFamily: FONT.body,
        fontSize: '13px',
        color: CSS.dim
      })
      .setOrigin(0.5);
  }

  private rollItems(): (ShopItem | null)[] {
    const items: (ShopItem | null)[] = [];
    for (let i = 0; i < 3; i++) {
      const spec = Phaser.Utils.Array.GetRandom(ROSTER);
      items.push({ kind: 'ball', spec, price: spec.price });
    }
    const unlocked = [0, 1, 2, 3, 4, 5].filter((i) => !run.locks.has(i));
    if (unlocked.length > 0) {
      const pocketIndex = Phaser.Utils.Array.GetRandom(unlocked);
      const pers = Phaser.Utils.Array.GetRandom(['score', 'money', 'mult'] as Personality[]);
      items.push({ kind: 'lock', pocketIndex, pers, price: TUNE.lockPrice });
    } else {
      const spec = Phaser.Utils.Array.GetRandom(ROSTER);
      items.push({ kind: 'ball', spec, price: spec.price });
    }
    return items;
  }

  private refreshMoney(): void {
    this.moneyText.setText(`$${run.money}`);
  }

  private renderCards(): void {
    this.cards.forEach((c) => c.destroy());
    this.cards = [];
    const gap = 30;
    const x0 = W / 2 - 1.5 * (CARD_W + gap);
    this.items.forEach((item, i) => {
      const c = this.buildCard(item, x0 + i * (CARD_W + gap), 380, i);
      this.cards.push(c);
    });
  }

  private buildCard(item: ShopItem | null, x: number, y: number, slot: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(PAL.card, 1);
    g.fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 16);
    c.add(g);

    if (!item) {
      g.lineStyle(1.5, 0x4a4458, 0.6);
      g.strokeRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 16);
      const sold = this.add
        .text(0, 0, 'SOLD', { fontFamily: FONT.display, fontSize: '30px', color: CSS.dim })
        .setOrigin(0.5)
        .setAlpha(0.6);
      c.add(sold);
      return c;
    }

    const edge = item.kind === 'ball' ? item.spec.color : P_INFO[item.pers].color;
    g.lineStyle(2, edge, 0.7);
    g.strokeRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 16);

    let title: string;
    let desc: string;
    let tag: string;
    if (item.kind === 'ball') {
      const img = this.add.image(0, -86, `ball-${item.spec.id}`).setScale(2.4);
      c.add(img);
      this.tweens.add({ targets: img, y: -92, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      title = item.spec.name.toUpperCase();
      desc = `Base ${item.spec.base}. ${item.spec.desc}`;
      tag = 'BALL';
    } else {
      const ring = this.add.graphics();
      ring.fillStyle(0x07060a, 1);
      ring.fillCircle(0, -86, 26);
      ring.lineStyle(3, PAL.brass, 0.9);
      ring.strokeCircle(0, -86, 26);
      ring.lineStyle(3, P_INFO[item.pers].color, 0.9);
      ring.strokeCircle(0, -86, 32);
      c.add(ring);
      title = 'POCKET LOCK';
      desc = `The ${POCKET_NAMES[item.pocketIndex]} pocket permanently deals ${P_INFO[item.pers].label} — every duel from now on.`;
      tag = 'TABLE UPGRADE';
    }

    const tagText = this.add
      .text(0, -CARD_H / 2 + 18, tag, { fontFamily: FONT.display, fontSize: '11px', color: CSS.dim })
      .setOrigin(0.5);
    const titleText = this.add
      .text(0, -30, title, { fontFamily: FONT.display, fontSize: '21px', color: CSS.text })
      .setOrigin(0.5);
    const descText = this.add
      .text(0, 28, desc, {
        fontFamily: FONT.body,
        fontSize: '14px',
        color: '#c9c4d4',
        align: 'center',
        wordWrap: { width: CARD_W - 36 },
        lineSpacing: 4
      })
      .setOrigin(0.5, 0.5);
    c.add([tagText, titleText, descText]);

    const buy = textButton(
      this,
      0,
      CARD_H / 2 - 36,
      150,
      42,
      `BUY  $${item.price}`,
      () => {
        if (run.money < item.price) {
          floatText(this, x, y + CARD_H / 2 - 70, 'not enough cash', CSS.red, 15);
          return;
        }
        run.addMoney(-item.price);
        snd.buy();
        if (item.kind === 'ball') {
          run.owned.push(item.spec);
          floatText(this, x, y - CARD_H / 2 - 10, `${item.spec.name} joins the rack!`, CSS.cyan, 17);
        } else {
          run.locks.set(item.pocketIndex, item.pers);
          floatText(this, x, y - CARD_H / 2 - 10, 'pocket locked!', CSS.gold, 17);
        }
        this.items[slot] = null;
        this.refreshMoney();
        const rebuilt = this.buildCard(null, x, y, slot);
        this.cards[slot].destroy();
        this.cards[slot] = rebuilt;
      },
      { size: 16, edge }
    );
    c.add(buy.container);
    return c;
  }
}
