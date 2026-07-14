/** Pure shot-scoring rules (spec §3, §4, §6, §8). No Phaser imports — testable. */
import { TUNE } from '../config';
import { BallSpec } from '../data/balls';
import { Personality } from '../data/pockets';

export interface PottedEvent {
  spec: BallSpec;
  pocket: Personality;
  pocketIndex: number;
  /** Rail contacts this ball made during the shot, snapshotted when it drops. */
  railTouches: number;
  /** Distinct Warm hot-zones this ball rolled through this shot. */
  warmZones: number;
  /** Distinct Charged hot-zones this ball rolled through this shot. */
  chargedZones: number;
  /** True if this was the called ball AND it dropped in the called pocket. */
  called: boolean;
}

export interface RailsOwned {
  live: boolean;
  kickback: boolean;
  echo: boolean;
}

export interface ShotContext {
  potted: PottedEvent[];
  scratched: boolean;
  /** Any english was applied to this shot (Spinner's trigger). */
  spinApplied: boolean;
  /** Extra mult from a perfect break — first shot of the duel only. */
  breakMult: number;
  rails: RailsOwned;
}

export interface MultPart {
  label: string;
  amount: number;
}

export interface ShotOutcome {
  score: number;
  money: number;
  /** Sum of ball contributions incl. flat ball bonuses (Twin, Warm, calls). */
  points: number;
  /** Flat shot bonuses (Score pockets). */
  flat: number;
  mult: number;
  combo: number;
  scratched: boolean;
  callHit: boolean;
  /** Echo Rails: a banked pot spawns one base-10 bonus ball. */
  echoSpawn: boolean;
  multParts: MultPart[];
}

export function emptyContext(): ShotContext {
  return {
    potted: [],
    scratched: false,
    spinApplied: false,
    breakMult: 0,
    rails: { live: false, kickback: false, echo: false }
  };
}

/**
 * Shot Score = (sum of ball contributions + flat bonuses) x Mult.
 * Mult starts at 1.0 and everything ADDS to it.
 * A scratch voids the shot's score but keeps money earned (forgiving MVP rule).
 */
export function resolveShot(ctx: ShotContext): ShotOutcome {
  const out: ShotOutcome = {
    score: 0,
    money: 0,
    points: 0,
    flat: 0,
    mult: 1,
    combo: ctx.potted.length,
    scratched: ctx.scratched,
    callHit: ctx.potted.some((p) => p.called),
    echoSpawn: false,
    multParts: []
  };
  if (ctx.potted.length === 0) return out;

  const n = ctx.potted.length;
  let points = 0;
  let flat = 0;
  let money = 0;
  let mult = 1;

  if (ctx.breakMult > 0) {
    mult += ctx.breakMult;
    out.multParts.push({ label: 'Perfect break', amount: ctx.breakMult });
  }

  for (const p of ctx.potted) {
    let pts = p.spec.base;
    if (p.spec.id === 'twin' && n >= 2) pts += 5;
    pts += TUNE.warmBase * p.warmZones;
    if (p.called) pts *= TUNE.callFactor;
    points += pts;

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
      case 'spinner':
        if (ctx.spinApplied) {
          mult += TUNE.spinnerMult;
          out.multParts.push({ label: 'Spinner english', amount: TUNE.spinnerMult });
        }
        break;
      case 'sharpshooter':
        if (p.called) {
          mult += TUNE.sharpshooterMult;
          out.multParts.push({ label: 'Sharpshooter call', amount: TUNE.sharpshooterMult });
        }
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
  for (const p of ctx.potted) {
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

  // Charged hot-zones: +0.5 Mult per zone pass by a potted ball, capped.
  const charged = Math.min(
    ctx.potted.reduce((s, p) => s + p.chargedZones, 0),
    TUNE.chargedCap
  );
  if (charged > 0) {
    mult += TUNE.chargedMult * charged;
    out.multParts.push({ label: `Charged zone x${charged}`, amount: TUNE.chargedMult * charged });
  }

  // Enchanted rails (trigger on bank shots — rail touched before the pot).
  const bankedPots = ctx.potted.filter((p) => p.railTouches > 0);
  if (ctx.rails.live && bankedPots.length > 0) {
    const touches = Math.min(
      bankedPots.reduce((s, p) => s + p.railTouches, 0),
      TUNE.liveRailCap
    );
    mult += TUNE.liveRailMult * touches;
    out.multParts.push({ label: `Live Rails x${touches}`, amount: TUNE.liveRailMult * touches });
  }
  if (ctx.rails.kickback && bankedPots.length > 0) {
    money += TUNE.kickbackCash * bankedPots.length;
  }
  out.echoSpawn = ctx.rails.echo && bankedPots.length > 0;

  out.points = points;
  out.flat = flat;
  out.mult = mult;
  out.money = money;
  out.score = ctx.scratched ? 0 : Math.round((points + flat) * mult);
  return out;
}
