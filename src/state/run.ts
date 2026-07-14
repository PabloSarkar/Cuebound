/** Run state: everything that persists between duels within one run. */
import { TUNE } from '../config';
import { BallSpec, ROSTER } from '../data/balls';
import { Personality } from '../data/pockets';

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
  /** Receipt shown in the shop after a duel win. */
  lastWinBonus = 0;
  lastInterest = 0;

  newRun(): void {
    this.duel = 1;
    this.money = 0;
    this.duelsWon = 0;
    this.totalEarned = 0;
    this.bestShot = 0;
    this.owned = [...ROSTER];
    this.locks.clear();
    this.lastWinBonus = 0;
    this.lastInterest = 0;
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
}

export const run = new RunState();
