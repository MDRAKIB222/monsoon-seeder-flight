# MONSOON SEEDER — Haor to Hills

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/MDRAKIB222/monsoon-seeder-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/MDRAKIB222/monsoon-seeder-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

The rains are coming. Fly a crop-duster through 12 gates and drop seed pods
on glowing fields across four legs — haor wetlands, terraced tea hills, an
alpine lake under snow peaks, and a coastal strip landing. Real-time WebGL
heightfield terrain, villages, boats, pine forest and a lighthouse, all
procedural, no network, no assets.

## Run

```sh
node serve.ts   # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the hand-in bundle
```

## Controls

- **◀ ▶ / A D** steer (bank) · **▲ ▼** climb / dive · mouse also steers
- **W / S** throttle · **SPACE** drop seed pod · **Shift** spray
- **R** checkpoint · **P** pause · **M** mute

Each gate adds 8 seconds. Seeding a field scores 600. Land on the strip
after gate 12 for a grade (S/A/B/C); best score is saved locally.
