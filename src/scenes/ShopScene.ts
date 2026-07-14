/** The Back Room: 4 offers (balls + a table/spin upgrade), $2 re-roll. */
import Phaser from 'phaser';
import { CSS, FONT, H, PAL, TUNE, W } from '../config';
import { BallSpec, ROSTER } from '../data/balls';
import { P_INFO, POCKET_NAMES, Personality } from '../data/pockets';
import { floatText } from '../fx/effects';
import { snd } from '../fx/sound';
import { RailKind, run } from '../state/run';
import { textButton } from '../ui/button';

type ShopItem =
  | { kind: 'ball'; spec: BallSpec; price: number }
  | { kind: 'lock'; pocketIndex: number; pers: Personality; price: number }
  | { kind: 'rail'; rail: RailKind; price: number }
  | { kind: 'spin'; price: number };

const RAIL_INFO: Record<RailKind, { name: string; desc: string; color: number }> = {
  live: {
    name: 'LIVE RAILS',
    desc: `Bank shots crackle: +${TUNE.liveRailMult} Mult per rail touched by a banked pot.`,
    color: 0x3fe0d0
  },
  kickback: {
    name: 'KICKBACK RAILS',
    desc: `Banked pots pay +$${TUNE.kickbackCash}. The house skims for you.`,
    color: 0x59c97b
  },
  echo: {
    name: 'ECHO RAILS',
    desc: `A banked pot spawns a bonus Echo ball worth base ${TUNE.echoBase}.`,
    color: 0xb48cff
  }
};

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
    this.add.image(W / 2, H / 2, 'vignette').setAlpha(0.8);
    this.cameras.main.fadeIn(300, 8, 7, 12);

    this.add
      .text(W / 2, 54, 'THE BACK ROOM', { fontFamily: FONT.display, fontSize: '42px', color: CSS.cyan, resolution: 2 })
      .setOrigin(0.5)
      .setShadow(0, 0, CSS.cyan, 16, false, true);
    this.add
      .text(W / 2, 100, `Duel ${run.duel} cleared · win bonus +$${run.lastWinBonus} · interest +$${run.lastInterest}`, {
        fontFamily: FONT.body,
        fontSize: '16px',
        color: CSS.green,
        resolution: 2
      })
      .setOrigin(0.5);
    if (run.lastRewardText) {
      this.add
        .text(W / 2, 126, run.lastRewardText, { fontFamily: FONT.body, fontSize: '14px', color: CSS.cyan, resolution: 2 })
        .setOrigin(0.5);
    }

    this.moneyText = this.add
      .text(W - 60, 60, `$${run.money}`, { fontFamily: FONT.display, fontSize: '40px', color: CSS.gold, resolution: 2 })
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
        run.nextDuel();
        this.cameras.main.fadeOut(280, 8, 7, 12);
        this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Duel'));
      },
      { edge: PAL.gold, color: CSS.gold }
    );

    const next = Math.round(TUNE.target1 * Math.pow(TUNE.targetMul, run.duel));
    this.add
      .text(W / 2 + 190, 678, `next up: Duel ${run.duel + 1} · Target ${next}`, {
        fontFamily: FONT.body,
        fontSize: '13px',
        color: CSS.dim,
        resolution: 2
      })
      .setOrigin(0.5);
  }

  private rollItems(): (ShopItem | null)[] {
    const items: (ShopItem | null)[] = [];
    for (let i = 0; i < 3; i++) {
      const spec = Phaser.Utils.Array.GetRandom(ROSTER);
      items.push({ kind: 'ball', spec, price: spec.price });
    }
    items.push(this.rollUpgrade());
    return items;
  }

  /** Slot 4 rotates between pocket locks, rail enchants and spin upgrades. */
  private rollUpgrade(): ShopItem {
    const kinds: ('lock' | 'rail' | 'spin')[] = [];
    const unlocked = [0, 1, 2, 3, 4, 5].filter((i) => !run.locks.has(i));
    const unownedRails = (['live', 'kickback', 'echo'] as RailKind[]).filter((r) => !run.rails.has(r));
    if (unlocked.length > 0) kinds.push('lock');
    if (unownedRails.length > 0) kinds.push('rail', 'rail'); // rails headline Phase 2
    if (run.spinMax < TUNE.spinMaxCap) kinds.push('spin');
    if (kinds.length === 0) {
      const spec = Phaser.Utils.Array.GetRandom(ROSTER);
      return { kind: 'ball', spec, price: spec.price };
    }
    const kind = Phaser.Utils.Array.GetRandom(kinds);
    if (kind === 'lock') {
      return {
        kind: 'lock',
        pocketIndex: Phaser.Utils.Array.GetRandom(unlocked),
        pers: Phaser.Utils.Array.GetRandom(['score', 'money', 'mult'] as Personality[]),
        price: TUNE.lockPrice
      };
    }
    if (kind === 'rail') {
      return { kind: 'rail', rail: Phaser.Utils.Array.GetRandom(unownedRails), price: TUNE.railPrice };
    }
    return { kind: 'spin', price: TUNE.spinUpPrice };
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
      const c = this.buildCard(item, x0 + i * (CARD_W + gap), 386, i);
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
        .text(0, 0, 'SOLD', { fontFamily: FONT.display, fontSize: '30px', color: CSS.dim, resolution: 2 })
        .setOrigin(0.5)
        .setAlpha(0.6);
      c.add(sold);
      return c;
    }

    let edge: number;
    let title: string;
    let desc: string;
    let tag: string;
    if (item.kind === 'ball') {
      edge = item.spec.color;
      const img = this.add.image(0, -86, `ballbig-${item.spec.id}`).setScale(0.92);
      c.add(img);
      this.tweens.add({ targets: img, y: -92, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      title = item.spec.name.toUpperCase();
      desc = `Base ${item.spec.base}. ${item.spec.desc}`;
      tag = 'BALL';
    } else if (item.kind === 'lock') {
      edge = P_INFO[item.pers].color;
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
    } else if (item.kind === 'rail') {
      const info = RAIL_INFO[item.rail];
      edge = info.color;
      const icon = this.add.graphics();
      for (let i = 0; i < 3; i++) {
        icon.lineStyle(5 - i, info.color, 0.9 - i * 0.28);
        icon.strokeRoundedRect(-40 + i * 7, -108 + i * 13, 80 - i * 14, 44 - i * 16, 8);
      }
      c.add(icon);
      title = info.name;
      desc = info.desc;
      tag = 'TABLE UPGRADE';
    } else {
      edge = PAL.purple;
      const t = this.add
        .text(0, -86, '↻', { fontFamily: FONT.display, fontSize: '52px', color: CSS.purple, resolution: 2 })
        .setOrigin(0.5);
      c.add(t);
      this.tweens.add({ targets: t, angle: 360, duration: 6000, repeat: -1 });
      title = 'SPIN UP';
      desc = `+1 max spin charge (now ${run.spinMax} → ${run.spinMax + 1}). English wins games.`;
      tag = 'SPIN UPGRADE';
    }

    g.lineStyle(2, edge, 0.7);
    g.strokeRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 16);

    const tagText = this.add
      .text(0, -CARD_H / 2 + 18, tag, { fontFamily: FONT.display, fontSize: '11px', color: CSS.dim, resolution: 2 })
      .setOrigin(0.5);
    const titleText = this.add
      .text(0, -30, title, { fontFamily: FONT.display, fontSize: '20px', color: CSS.text, resolution: 2 })
      .setOrigin(0.5);
    const descText = this.add
      .text(0, 28, desc, {
        fontFamily: FONT.body,
        fontSize: '14px',
        color: '#c9c4d4',
        align: 'center',
        wordWrap: { width: CARD_W - 36 },
        lineSpacing: 4,
        resolution: 2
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
      () => this.buyItem(item, x, y, slot),
      { size: 16, edge }
    );
    c.add(buy.container);
    return c;
  }

  private buyItem(item: ShopItem, x: number, y: number, slot: number): void {
    if (run.money < item.price) {
      floatText(this, x, y + CARD_H / 2 - 70, 'not enough cash', CSS.red, 15);
      return;
    }
    run.addMoney(-item.price);
    snd.buy();
    if (item.kind === 'ball') {
      run.owned.push(item.spec);
      floatText(this, x, y - CARD_H / 2 - 10, `${item.spec.name} joins the rack!`, CSS.cyan, 17);
    } else if (item.kind === 'lock') {
      run.locks.set(item.pocketIndex, item.pers);
      floatText(this, x, y - CARD_H / 2 - 10, 'pocket locked!', CSS.gold, 17);
    } else if (item.kind === 'rail') {
      run.rails.add(item.rail);
      floatText(this, x, y - CARD_H / 2 - 10, `${RAIL_INFO[item.rail].name} installed!`, CSS.cyan, 17);
    } else {
      run.spinMax = Math.min(TUNE.spinMaxCap, run.spinMax + 1);
      run.spinCharges = Math.min(run.spinMax, run.spinCharges + 1);
      floatText(this, x, y - CARD_H / 2 - 10, '+1 max spin!', CSS.purple, 17);
    }
    run.save('shop');
    this.items[slot] = null;
    this.refreshMoney();
    const rebuilt = this.buildCard(null, x, y, slot);
    this.cards[slot].destroy();
    this.cards[slot] = rebuilt;
  }
}
