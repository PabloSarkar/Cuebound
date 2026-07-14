/** Pocket personalities (spec §4). Dealt fresh each duel; shop locks pin one. */
import { CSS, TABLE } from '../config';

export type Personality = 'score' | 'money' | 'mult' | 'neutral';

export const P_INFO: Record<
  Personality,
  { label: string; color: number; css: string; blurb: string }
> = {
  score: { label: 'SCORE +25', color: 0xffc24b, css: CSS.gold, blurb: '+25 flat to any shot potting here' },
  money: { label: 'MONEY +$4', color: 0x59c97b, css: CSS.green, blurb: '+$4 per ball dropped here' },
  mult: { label: '×MULT +0.5', color: 0xff4d8d, css: CSS.magenta, blurb: '+0.5 Mult to the shot' },
  neutral: { label: 'NEUTRAL', color: 0x5a5468, css: CSS.dim, blurb: 'nothing' }
};

export const POCKET_NAMES = [
  'Top-Left',
  'Top-Side',
  'Top-Right',
  'Bottom-Right',
  'Bottom-Side',
  'Bottom-Left'
];

/** Pocket centers in table coordinates, same index order as POCKET_NAMES. */
export function pocketPositions(): { x: number; y: number }[] {
  const L = TABLE.cx - TABLE.w / 2;
  const R = TABLE.cx + TABLE.w / 2;
  const T = TABLE.cy - TABLE.h / 2;
  const B = TABLE.cy + TABLE.h / 2;
  return [
    { x: L, y: T },
    { x: TABLE.cx, y: T - 6 },
    { x: R, y: T },
    { x: R, y: B },
    { x: TABLE.cx, y: B + 6 },
    { x: L, y: B }
  ];
}

/**
 * Deal personalities to the 6 pockets. The bag guarantees one Score, one
 * Money and one xMult among unlocked pockets; locks override their pocket
 * (so locks can stack duplicates — that is their point).
 */
export function dealPockets(locks: Map<number, Personality>): Personality[] {
  const bag: Personality[] = ['score', 'money', 'mult', 'neutral', 'neutral', 'neutral'];
  Phaser.Utils.Array.Shuffle(bag);
  const out: Personality[] = [];
  for (let i = 0; i < 6; i++) {
    out.push(locks.get(i) ?? bag.pop()!);
  }
  return out;
}
