# CUEBOUND

*A roguelite deckbuilder built on 2D top-down pool.* You upgrade two decks at
once — your balls **and** the table — and climb a gauntlet of duels against
rival hustlers in a seedy underground pool-hall circuit.

**Now at Phase 2**: main menu with save/continue, the spin resource, called
shots, the break minigame, hot-zones, enchanted rails, and three rival sharks.

## Run it

```bash
npm install
npm run dev      # dev server at http://localhost:5173
npm run build    # type-check + production build into dist/
```

Stack: TypeScript + Phaser 3 (bundled Matter physics) + Vite — the
Steam-shippable web stack recommended in the spec (§13). All art, sound, and
the ambient lo-fi bar track are generated procedurally at boot; there are no
binary assets. Saves are a local JSON blob (localStorage).

## How to play

- **Main menu:** New Run, Continue (if a run is saved), How to Play, Settings
  (music/SFX/fullscreen), Quit. Your best shot and furthest duel persist.
- **The break** opens every duel: stop the sweeping marker — green = wide
  scatter, +2× on your first shot, +$5; amber = +$2; red = a clustered mess.
- **Drag anywhere on the felt** to aim; release to fire. The aim line shows
  the first contact (with the object ball's predicted line) or one rail bounce.
- **Spin:** 3 charges (+1 each duel). Arm topspin/backspin for follow/draw
  after contact, or side english to throw the cue's line off rails. The
  Spinner ball pays +0.5 Mult when potted on a spin shot.
- **Called shots:** CALL SHOT → click a ball → click a pocket. Land it for
  ×1.5 on that ball (Sharpshooter adds +0.5 Mult on a landed call). No
  penalty for missing.
- **Hot-zones** drift each shot: Warm (+10 base), Charged (+0.5 Mult),
  Spring (+1 spin charge refund) buff balls that roll through.
- **Scoring:** shot = (bases + flat bonuses) × Mult; combos add +0.25×(N−1);
  pocket personalities (Score/Money/×Mult/Neutral) are dealt each duel.
- **Sharks** rotate by duel, all squeezing your Target +10% per turn:
  **Pincher** (pockets 20% tighter), **The Magpie** (steals your best ball;
  pays $12 + a rare ball when beaten), **The Wall** (drops blocker balls;
  pays $10 + a max spin charge).
- **The Back Room:** 3 ball offers + a rotating upgrade — pocket locks,
  enchanted rails (Live +0.3 Mult/rail-touch on banks, Kickback +$3/banked
  pot, Echo spawns a base-10 bonus ball), or +1 max spin. $2 re-roll.
  Income: pot payouts, $8 win bonus, interest ($1 per $5, cap $5).

## Where things live

| File | What |
|---|---|
| `src/config.ts` | Every tuning knob: targets, spin, break, zones, rails, physics feel |
| `src/data/balls.ts` | The 8-ball roster + the Echo bonus ball |
| `src/data/sharks.ts` | Shark roster + per-duel rotation |
| `src/data/pockets.ts` | Pocket personalities + per-duel dealing |
| `src/systems/scoring.ts` | Pure scoring rules — no Phaser imports |
| `src/systems/save.ts` | Run save / meta stats / settings (localStorage JSON) |
| `src/state/run.ts` | Money, duel, owned balls, locks, rails, spin |
| `src/scenes/MenuScene.ts` | The hall: neon, dust, settings, save slots |
| `src/scenes/DuelScene.ts` | Table, physics, break, spin, calls, zones, sharks |
| `src/scenes/ShopScene.ts` | The Back Room |
| `src/scenes/BootScene.ts` | Procedural textures (balls, portraits, backdrop) |
| `src/fx/sound.ts` | WebAudio synth: SFX + the generated lo-fi bar loop |

Rules calls the spec leaves open (tune freely):

- Scratches void the shot's score but keep money earned.
- Score/×Mult pockets trigger once per distinct pocket per shot; Money pays
  per ball. Charged-zone Mult is capped at 2 procs per shot; Live Rails at 6
  rail touches.
- All sharks share the pressure meter (+10%/turn); gimmicks stack on top.
- Blockers can be sunk to clear a lane — they score nothing.

## Roadmap

- **Phase 3:** ball evolution trees, curse pockets, 3-act/boss structure,
  meta-unlocks, Tauri wrapper + Steamworks.
