/** Pure shot-scoring rules (spec §3, §4, §8). No Phaser imports — testable. */
import { TUNE } from '../config';
import { BallSpec } from '../data/balls';
import { Personality } from '../data/pockets';

export interface PottedEvent {
  spec: BallSpec;
  pocket: Personality;
  pocketIndex: number;
  /** Rail contacts this ball made during the shot, snapshotted when it drops. */
  railTouches: number;
}

export interface MultPart {
  label: string;
  amount: number;
}

export interface ShotOutcome {
  score: number;
  money: number;
  /** Sum of base values incl. flat ball bonuses (Twin). */
  points: number;
  /** Flat shot bonuses (Score pockets). */
  flat: number;
  mult: number;
  combo: number;
  scratched: boolean;
  multParts: MultPart[];
}

/**
 * Shot Score = (sum of potted base values + flat bonuses) x Mult.
 * Mult starts at 1.0 and everything ADDS to it.
 * A scratch voids the shot's score but keeps money earned (forgiving MVP rule).
 */
export function resolveShot(potted: PottedEvent[], scratched: boolean): ShotOutcome {
  const out: ShotOutcome = {
    score: 0,
    money: 0,
    points: 0,
    flat: 0,
    mult: 1,
    combo: potted.length,
    scratched,
    multParts: []
  };
  if (potted.length === 0) return out;

  const n = potted.length;
  let points = 0;
  let flat = 0;
  let money = 0;
  let mult = 1;

  for (const p of potted) {
    points += p.spec.base;
    switch (p.spec.id) {
      case 'banker':
        money += 2;
        break;
      case 'multiplier':
        mult += 0.5;
        out.multParts.push({ label: 'Multiplier', amount: 0.5 });
        break;
      case 'comet': {
        const rails = Math.min(p.railTouches, 8);
        if (rails > 0) {
          mult += 0.25 * rails;
          out.multParts.push({ label: `Comet ${rails} rail${rails > 1 ? 's' : ''}`, amount: 0.25 * rails });
        }
        break;
      }
      case 'twin':
        if (n >= 2) points += 5;
        break;
    }
  }

  if (n >= 2) {
    const c = TUNE.comboStep * (n - 1);
    mult += c;
    out.multParts.push({ label: `Combo x${n}`, amount: c });
  }

  // Pocket personalities: Score/xMult trigger once per distinct pocket per
  // shot; Money pays per ball (spec wording in §4).
  const scoredPockets = new Set<number>();
  const multPockets = new Set<number>();
  for (const p of potted) {
    if (p.pocket === 'score' && !scoredPockets.has(p.pocketIndex)) {
      scoredPockets.add(p.pocketIndex);
      flat += 25;
    }
    if (p.pocket === 'mult' && !multPockets.has(p.pocketIndex)) {
      multPockets.add(p.pocketIndex);
      mult += 0.5;
      out.multParts.push({ label: 'xMult pocket', amount: 0.5 });
    }
    if (p.pocket === 'money') money += 4;
  }

  out.points = points;
  out.flat = flat;
  out.mult = mult;
  out.money = money;
  out.score = scratched ? 0 : Math.round((points + flat) * mult);
  return out;
}
