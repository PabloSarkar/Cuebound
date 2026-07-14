/** Global tuning + palette. All the knobs from the design spec live here. */

export const W = 1280;
export const H = 720;
export const VERSION = '0.2.0';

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
  purple: '#9c5bff',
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
  cy: 396,
  w: 920, // felt width
  h: 460, // felt height
  rail: 34, // visible wood rail width
  pocketR: 24, // visual pocket radius
  captureR: 21, // ball-center distance that counts as a pot
  mouth: 34, // half-width of the physical rail gap at each pocket
  ballR: 14
};

/** Game tuning (spec §2, §3, §5, §6, §9). */
export const TUNE = {
  shotsPerDuel: 6,
  reracksPerDuel: 2,
  target1: 100,
  targetMul: 1.55,
  comboStep: 0.25, // +0.25 x (N-1) mult for N balls in one shot
  pressureStep: 0.1, // sharks: +10% effective target per shark turn
  winBonus: 8,
  interestPer: 5, // $1 per $5 held...
  interestCap: 5, // ...capped at $5
  rerollCost: 2,
  lockPrice: 6,
  railPrice: 8,
  spinUpPrice: 7,
  // spin (§6)
  spinMaxBase: 3,
  spinMaxCap: 6,
  spinTopBoost: 5, // follow impulse after first object-ball contact
  spinBackBoost: 7, // draw impulse after first object-ball contact
  spinEnglishTurn: 0.22, // radians of throw per rail bounce with side english
  spinnerMult: 0.5,
  // called shots (§6)
  callFactor: 1.5,
  sharpshooterMult: 0.5,
  // break minigame (§6)
  breakPerfectWindow: 0.06, // |t - 0.5| for a perfect stop
  breakGoodWindow: 0.2,
  breakPerfectMult: 2, // extra mult on the first shot
  breakPerfectCash: 5,
  breakGoodCash: 2,
  breakSweepMs: 780,
  // hot-zones (§4)
  zoneRadius: 56,
  warmBase: 10,
  chargedMult: 0.5,
  chargedCap: 2, // max charged-zone bonuses per shot
  // enchanted rails (§4)
  liveRailMult: 0.3,
  liveRailCap: 6, // max rail touches that pay Live Rails mult
  kickbackCash: 3,
  echoBase: 10,
  // sharks (§5)
  pincherPocketFactor: 0.8,
  magpieCash: 12,
  wallCash: 10,
  blockerMax: 4,
  blockerR: 17,
  // feel
  maxShotSpeed: 24,
  minShotSpeed: 3,
  frictionAir: 0.02,
  ballBounce: 0.93,
  railBounce: 0.8,
  stopSpeed: 0.35 // below this a ball is grabbed by the cloth
};
