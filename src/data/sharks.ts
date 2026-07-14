/** Rival sharks (spec §5). All use the pressure-meter duel model; each layers
 *  one signature gimmick on top. */

export interface SharkDef {
  id: 'pincher' | 'magpie' | 'wall';
  name: string;
  portrait: string; // texture key
  color: number;
  quote: string;
  /** One-line gimmick summary for the HUD. */
  gimmick: string;
  /** Longer description for the duel intro. */
  intro: string;
  pocketFactor: number;
  stealsHighest: boolean;
  dropsBlockers: boolean;
  rewardText: string;
}

export const SHARKS: SharkDef[] = [
  {
    id: 'pincher',
    name: 'PINCHER',
    portrait: 'shark-pincher',
    color: 0xff4d8d,
    quote: '"Cute little pockets you\'ve got there."',
    gimmick: 'tighter pockets · +10% pressure/turn',
    intro: 'Pockets 20% tighter · Target +10% every turn he takes',
    pocketFactor: 0.8,
    stealsHighest: false,
    dropsBlockers: false,
    rewardText: ''
  },
  {
    id: 'magpie',
    name: 'THE MAGPIE',
    portrait: 'shark-magpie',
    color: 0x9c5bff,
    quote: '"Ooh, shiny. Mine now."',
    gimmick: 'steals your best ball · +10% pressure/turn',
    intro: 'Pockets your highest-base ball this duel · Target +10% per turn',
    pocketFactor: 1,
    stealsHighest: true,
    dropsBlockers: false,
    rewardText: '+$12 · a rare ball'
  },
  {
    id: 'wall',
    name: 'THE WALL',
    portrait: 'shark-wall',
    color: 0x7a8699,
    quote: '"Nothing gets through."',
    gimmick: 'drops blockers · +10% pressure/turn',
    intro: 'Drops a blocker ball every turn he takes · Target +10% per turn',
    pocketFactor: 1,
    stealsHighest: false,
    dropsBlockers: true,
    rewardText: '+$10 · +1 max spin'
  }
];

/** Deterministic rotation so Continue resumes against the same shark. */
export function sharkForDuel(duel: number): SharkDef {
  return SHARKS[(duel - 1) % SHARKS.length];
}
