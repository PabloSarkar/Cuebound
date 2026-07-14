/** Global tuning + palette. All the knobs from the design spec live here. */

export const W = 1280;
export const H = 720;

/** Hustler-noir palette (spec §14). */
export const PAL = {
  bg: 0x14121a,
  panel: 0x1b1724,
  panelEdge: 0x3fe0d0,
  card: 0x1d1827,
  felt: 0x1e6e4c,
  feltDark: 0x153f2e,
  wood: 0x4a3226,
  woodLight: 0x6b4a37,
  brass: 0xc9a45c,
  cyan: 0x3fe0d0,
  magenta: 0xff4d8d,
  gold: 0xffc24b,
  purple: 0x9c5bff,
  green: 0x59c97b,
  red: 0xff5757,
  cream: 0xf2eee3
};

export const CSS = {
  cyan: '#3fe0d0',
  magenta: '#ff4d8d',
  gold: '#ffc24b',
  green: '#59c97b',
  red: '#ff5757',
  text: '#f2eee3',
  dim: '#8f8a9b',
  white: '#ffffff',
  dark: '#14121a'
};

export const FONT = {
  display: '"Arial Black", "Arial Bold", Impact, sans-serif',
  body: 'Arial, Helvetica, sans-serif'
};

/** Table geometry (all gameplay coordinates derive from this). */
export const TABLE = {
  cx: 640,
  cy: 402,
  w: 920, // felt width
  h: 460, // felt height
  rail: 34, // visible wood rail width
  pocketR: 24, // visual pocket radius
  captureR: 21, // ball-center distance that counts as a pot
  mouth: 34, // half-width of the physical rail gap at each pocket
  ballR: 14
};

/** Game tuning (spec §2, §3, §5, §9). */
export const TUNE = {
  shotsPerDuel: 6,
  reracksPerDuel: 2,
  target1: 100,
  targetMul: 1.55,
  comboStep: 0.25, // +0.25 x (N-1) mult for N balls in one shot
  pressureStep: 0.1, // Pincher: +10% effective target per shark turn
  pincherPocketFactor: 0.8, // Pincher: pockets 20% smaller
  winBonus: 8,
  interestPer: 5, // $1 per $5 held...
  interestCap: 5, // ...capped at $5
  rerollCost: 2,
  lockPrice: 6,
  // feel
  maxShotSpeed: 24,
  minShotSpeed: 3,
  frictionAir: 0.02,
  ballBounce: 0.93,
  railBounce: 0.8,
  stopSpeed: 0.35 // below this a ball is grabbed by the cloth
};
