/** Run state: everything that persists between duels within one run. */
import { TUNE } from '../config';
import { BallSpec, ROSTER, specById } from '../data/balls';
import { Personality } from '../data/pockets';
import { RunSave, clearRun, saveRun, updateMeta } from '../systems/save';

export type RailKind = 'live' | 'kickback' | 'echo';

class RunState {
  duel = 1;
  money = 0;
  duelsWon = 0;
  totalEarned = 0;
  bestShot = 0;
  /** Balls the player owns (duplicates allowed); all are racked each duel. */
  owned: BallSpec[] = [];
  /** Pocket index -> personality locked by a table upgrade. */
  locks = new Map<number, Personality>();
  /** Enchanted rails owned (table upgrades, spec §4). */
  rails = new Set<RailKind>();
  spinMax = TUNE.spinMaxBase;
  spinCharges = TUNE.spinMaxBase;
  /** Receipt shown in the shop after a duel win. */
  lastWinBonus = 0;
  lastInterest = 0;
  lastRewardText = '';

  newRun(): void {
    this.duel = 1;
    this.money = 0;
    this.duelsWon = 0;
    this.totalEarned = 0;
    this.bestShot = 0;
    this.owned = [...ROSTER];
    this.locks.clear();
    this.rails.clear();
    this.spinMax = TUNE.spinMaxBase;
    this.spinCharges = TUNE.spinMaxBase;
    this.lastWinBonus = 0;
    this.lastInterest = 0;
    this.lastRewardText = '';
    clearRun();
  }

  /** Advance to the next duel; spin regenerates +1 per duel (spec §6). */
  nextDuel(): void {
    this.duel++;
    this.spinCharges = Math.min(this.spinMax, this.spinCharges + 1);
  }

  baseTarget(): number {
    return Math.round(TUNE.target1 * Math.pow(TUNE.targetMul, this.duel - 1));
  }

  addMoney(n: number): void {
    this.money += n;
    if (n > 0) this.totalEarned += n;
  }

  /** Duel-win bonus + interest ($1 per $5 held, capped). Called once per win. */
  applyWinPayout(): void {
    this.lastWinBonus = TUNE.winBonus;
    this.addMoney(TUNE.winBonus);
    this.lastInterest = Math.min(Math.floor(this.money / TUNE.interestPer), TUNE.interestCap);
    this.addMoney(this.lastInterest);
  }

  save(stage: 'duel' | 'shop'): void {
    const data: RunSave = {
      v: 1,
      stage,
      duel: this.duel,
      money: this.money,
      duelsWon: this.duelsWon,
      totalEarned: this.totalEarned,
      bestShot: this.bestShot,
      owned: this.owned.map((b) => b.id),
      locks: [...this.locks.entries()],
      rails: [...this.rails],
      spinMax: this.spinMax,
      spinCharges: this.spinCharges
    };
    saveRun(data);
  }

  restore(data: RunSave): void {
    this.duel = data.duel;
    this.money = data.money;
    this.duelsWon = data.duelsWon;
    this.totalEarned = data.totalEarned;
    this.bestShot = data.bestShot;
    this.owned = data.owned.map((id) => specById(id)).filter((b) => b.id !== 'echo');
    this.locks = new Map(data.locks as [number, Personality][]);
    this.rails = new Set(data.rails as RailKind[]);
    this.spinMax = data.spinMax;
    this.spinCharges = data.spinCharges;
    this.lastWinBonus = 0;
    this.lastInterest = 0;
    this.lastRewardText = '';
  }

  /** Push run records into the persistent meta stats. */
  recordMeta(): void {
    updateMeta({ bestShot: this.bestShot, bestDuel: this.duel });
  }
}

export const run = new RunState();
