/** Starter ball roster (spec §8). Sharpshooter and Spinner come alive in
 *  Phase 2 via called shots and the spin resource. */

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
    desc: '+0.5 Mult when it lands a called shot.',
    price: 5
  },
  {
    id: 'spinner',
    name: 'Spinner',
    base: 6,
    color: 0x9c5bff,
    accent: 0xdcc6ff,
    desc: '+0.5 Mult if potted with any spin applied.',
    price: 5
  }
];

/** Bonus ball conjured by Echo Rails — never sold, never kept between duels. */
export const ECHO_SPEC: BallSpec = {
  id: 'echo',
  name: 'Echo',
  base: 10,
  color: 0xf2eee3,
  accent: 0x3fe0d0,
  desc: 'A ghost of a banked shot. Base 10.',
  price: 0
};

/** Pool the Magpie's defeat reward draws from. */
export const RARE_POOL = ['comet', 'anchor', 'multiplier'];

export function specById(id: string): BallSpec {
  if (id === 'echo') return ECHO_SPEC;
  const s = ROSTER.find((b) => b.id === id);
  if (!s) throw new Error(`unknown ball id: ${id}`);
  return s;
}
