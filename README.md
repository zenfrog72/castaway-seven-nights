# Castaway: Seven Nights

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/zenfrog72/castaway-seven-nights/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/zenfrog72/castaway-seven-nights/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A survival game built for the make.fun bounty
[Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200).

Your boat is gone. You have seven nights on a small island: gather wood,
stone and fiber, craft tools and fire, and stay alive until the rescue
boat sees your signal.

## How to play

Open `game/index.html` in a desktop browser. No build step, no network.

- **WASD / Arrow keys** — move
- **E** — gather, drink, feed the fire, light the Signal Fire
- **Space / Click** — attack (spear thrust, axe swing)
- **1–8 or click** — craft and build (Stone Axe, Spear, Campfire, Torch,
  Thatch Shelter, Palisade Wall, Rain Collector, Signal Fire)
- **Q** — eat, **C** — cook meat at a fire, **Shift** — sprint, **M** — mute
- **P** — pause (Esc resumes), **X** — demolish the nearest structure
  (half its cost refunded; a misplaced Signal Fire can always be rebuilt)

Placement is validated: structures need dry island land within reach,
clear of the pond, the sea and anything already standing there. The
placement ghost rings green on a valid spot and red on a refused one.

## The island

Health, hunger, thirst and stamina all drain. Hunger starves you, thirst
winds you, and cold nights bite away from firelight. Rain fills your
collector but douses an unsheltered fire; storms add lightning and faster
cold. Two creatures hunt you, each with its own counter:

- **Wolves** circle in packs at night and lunge — but they fear firelight.
- **Bramble boars** telegraph, then charge in a straight line — palisade
  walls stop them, fire does not.

Rabbits are dinner. Cook the meat for more hunger. On Day 5, start
stockpiling: the Signal Fire takes 20 wood, 6 fiber and 4 stone. Light
it and survive to dawn — that is the rescue.

## Source layout

One job per file under `game/js/`: `world.js` (island and light),
`player.js` (the castaway and his stats), `creatures.js` (wolf, boar and
rabbit behaviour), `crafting.js` (recipes and structures), `hud.js`
(bars, clock, hotbar, danger markers), `fx.js` (particles and popups),
`audio.js` (synthesised sound), `art.js` (image asset loading with
code-drawn fallbacks), `shots.js` (screenshot staging), and `main.js`
(boot and the game loop).

Screenshots are genuine renders of the running game, staged with
`?shot=1..4`. All art is hand-drawn canvas code; `art.js` can load
painted sprite sheets from `game/assets/` when they are listed in its
manifest, and falls back to the canvas art for any slot without one.
