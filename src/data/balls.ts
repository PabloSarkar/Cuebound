/** Starter ball roster (spec §8). Sharpshooter/Spinner effects unlock with
 *  called shots / spin in Phase 2; in Phase 1 they play as plain values. */

export interface BallSpec {
  id: string;
  name: string;
  base: number;
  color: number;
  accent: number;
  desc: string;
  price: number;
}

export const ROSTER: BallSpec[] = [
  {
    id: 'chip',
    name: 'Chip',
    base: 8,
    color: 0xffc24b,
    accent: 0xffe3a6,
    desc: 'A plucky earner. (Evolves in Phase 3.)',
    price: 4
  },
  {
    id: 'banker',
    name: 'Banker',
    base: 6,
    color: 0x59c97b,
    accent: 0xc0f0d0,
    desc: '+$2 when potted.',
    price: 5
  },
  {
    id: 'multiplier',
    name: 'Multiplier',
    base: 4,
    color: 0xff4d8d,
    accent: 0xffbcd6,
    desc: '+0.5 Mult when potted.',
    price: 6
  },
  {
    id: 'comet',
    name: 'Comet',
    base: 10,
    color: 0x3fe0d0,
    accent: 0xc9fff7,
    desc: '+0.25 Mult per rail it touches before dropping.',
    price: 7
  },
  {
    id: 'twin',
    name: 'Twin',
    base: 5,
    color: 0xb48cff,
    accent: 0xe5d4ff,
    desc: '+5 base if another ball is also potted this shot.',
    price: 4
  },
  {
    id: 'anchor',
    name: 'Anchor',
    base: 14,
    color: 0x7a8699,
    accent: 0xd0d9e2,
    desc: 'High base. No tricks. Reliable.',
    price: 6
  },
  {
    id: 'sharpshooter',
    name: 'Sharpshooter',
    base: 7,
    color: 0xff7847,
    accent: 0xffc7ab,
    desc: 'A steady hand. (Called shots arrive in Phase 2.)',
    price: 5
  },
  {
    id: 'spinner',
    name: 'Spinner',
    base: 6,
    color: 0x9c5bff,
    accent: 0xdcc6ff,
    desc: 'Loves english. (Spin arrives in Phase 2.)',
    price: 5
  }
];

export function specById(id: string): BallSpec {
  const s = ROSTER.find((b) => b.id === id);
  if (!s) throw new Error(`unknown ball id: ${id}`);
  return s;
}
