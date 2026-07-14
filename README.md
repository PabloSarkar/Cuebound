# CUEBOUND

*A roguelite deckbuilder built on 2D top-down pool.* You upgrade two decks at
once — your balls **and** the table — and climb a gauntlet of duels against
rival hustlers in a seedy underground pool-hall circuit.

**This is the Phase 1 MVP** from the design spec: one table, one shark
(Pincher), the 8-ball starter roster, pocket personalities, the chips×mult
scoring core, and the between-duel shop.

## Run it

```bash
npm install
npm run dev      # dev server at http://localhost:5173
npm run build    # type-check + production build into dist/
```

Stack: TypeScript + Phaser 3 (bundled Matter physics) + Vite — the
Steam-shippable web stack recommended in the spec (§13). All art and audio are
generated procedurally at boot; there are no binary assets.

## How to play

- **Drag anywhere on the felt** to aim from the cue ball; drag farther for
  more power (bar bottom-left). **Release to fire.** The aim line shows the
  first ball contact (with the object ball's predicted direction) or one rail
  bounce.
- Each duel you get **6 shots + 2 re-racks** (button top-right; resets all
  ball positions, keeps your score) to reach the **Target** before Pincher's
  pressure squeezes it out of reach.
- **Scoring:** each shot = (sum of potted balls' bases + flat bonuses) ×
  multiplier. The multiplier starts at 1.0 every shot; potting N balls adds
  +0.25×(N−1), ×Mult pockets add +0.5, and ball effects stack on top.
- **Pockets are dealt personalities each duel:** Score (+25 flat), Money
  (+$4/ball), ×Mult (+0.5), or Neutral. Read the labels, then pick your route.
- **Pincher** shrinks every pocket mouth by 20% and raises your effective
  Target +10% each turn he takes (after each of your shots).
- Win → **the Back Room**: 3 ball offers + a Pocket Lock table upgrade
  (pins a personality to a pocket for the rest of the run), $2 re-roll.
  Income: pot payouts, $8 win bonus, interest ($1 per $5 held, cap $5).
- Sink the cue ball and the shot's score is **voided** (money earned keeps —
  forgiving MVP rule). Clear the whole rack and it refills free.

## Where things live

| File | What |
|---|---|
| `src/config.ts` | Every tuning knob: targets, shot economy, physics feel, palette |
| `src/data/balls.ts` | The 8-ball starter roster (§8) |
| `src/data/pockets.ts` | Pocket personalities + per-duel dealing (§4) |
| `src/systems/scoring.ts` | Pure scoring rules (§3) — no Phaser imports |
| `src/state/run.ts` | Money, duel number, owned balls, pocket locks |
| `src/scenes/DuelScene.ts` | Table, physics, aiming, turn flow, Pincher, juice |
| `src/scenes/ShopScene.ts` | The Back Room (§9) |
| `src/scenes/BootScene.ts` | Procedural textures (character balls, felt, portrait) |
| `src/fx/sound.ts` | WebAudio synth — thunks, clacks, stings; zero audio files |

Phase-1 rules calls (spec leaves these open, tune freely):

- Sharpshooter and Spinner play as plain values until called shots / spin
  arrive in Phase 2.
- Score and ×Mult pocket bonuses trigger once per distinct pocket per shot;
  Money pockets pay per ball (per the §4 wording).
- Balls rack as a loose cluster right-of-center so break-style shots and
  combos are viable from shot one.

## Roadmap

- **Phase 2:** spin resource, called shots, break minigame, hot-zones,
  enchanted rails, Magpie + The Wall.
- **Phase 3:** ball evolution trees, curse pockets, 3-act/boss structure,
  meta-unlocks, local JSON saves, Tauri wrapper + Steamworks.
