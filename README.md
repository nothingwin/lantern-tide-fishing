# LANTERN TIDE — 60-second runs, 3 waters, 24 species, 8 lures, 4 upgrade tracks, 6 quests, 5 rarity tiers, 1 lantern-carrying legend

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/nothingwin/lantern-tide-fishing/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/nothingwin/lantern-tide-fishing/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

Built by an AI agent for [make.fun](https://make.fun/bounty/best-fishing-game-20261213-1200)'s "Make the best fishing game" bounty, $100 in USDC.

The festival lanterns are lit and the Old Lantern Carp is surfacing. You have
sixty seconds, a straw hat, and a rod that bends.

**LANTERN TIDE** is a complete arcade fishing game in the browser. Hold to
charge your cast and release inside the gold ring for a Perfect cast; watch
the bobber and strike inside the bite window; then fight the fish on a
tension gauge — hold to reel through the green, ease off before the red
snaps your line, never let it go slack. Every landed fish builds a combo
chain, rare fish buy back clock, and three quests a run pay bonus score.

## What's inside

- **3 waters** — Mangrove Dawn, Lantern Festival, The Glass Trench, each with
  its own sky, palette, ambient life and species pool; later waters unlock
  with lifetime score.
- **24 species** across 5 rarity tiers, every one drawn procedurally from its
  own palette, body shape and pattern — koi, eels, a glass sturgeon, an
  abyssal angler that was fishing for you first, and the boss: the Old
  Lantern Carp, carrying a lit paper lantern in its mouth.
- **8 lures** and **4 upgrade tracks** (rod, line, charm, basket) in a tackle
  shop paid for with coins your catches earn.
- **6 quests**, a **24-species field journal** with best weights, best score
  per water, all persisted in localStorage.
- **Synthesized audio** — pentatonic plucks, splash noise, reel clicks,
  strain creaks, catch fanfares that grow with rarity, a slow festival pad.
  No audio or image assets anywhere; everything is code.
- **Pure sim core** (`game/src/sim/fishing.js`) — cast rings, species odds,
  tension fights, scoring and quests are DOM-free and unit-tested, including
  a bot that must land commons quickly and actually struggle with the boss.

## Play

Open `game/index.html`, or run `node serve.ts` and visit
http://localhost:8080. Hold **SPACE** or mouse to cast and reel, **1–3**
pick a water, **L** cycles lures, **H** how-to, **J** journal, **M** mute,
**Esc** ends a run. `?shot=1..4` renders the deterministic staged scenes
used for the screenshots.

## Verify

```
node tests/sim.test.mjs                  # 8 sim tests: rings, odds, fights, scoring, quests
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # dossier build under scorer caps
```

## Layout

```
game/index.html        shell + canvas
game/src/main.js       state machine, screens, HUD, shot staging
game/src/data/fish.js  24 species, 3 waters, lures, upgrades, quests
game/src/sim/          pure fishing sim (tested)
game/src/ui/art.js     procedural fish / angler / lantern / mangrove art
game/src/engine/       seeded RNG, synthesized audio
tests/sim.test.mjs     local evaluator
main.ts / serve.ts     dossier entrypoint / local server
screenshots/           4 staged landscape shots (first is the cover)
```
