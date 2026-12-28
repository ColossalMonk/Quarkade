# hc16 Crane Day — build notes

> **v1.0** (2026-12-28): complete. Six districts, 48 buildings and residents, 10 languages, editor, art, videos, Android project and store kit. Not yet played by a person.

## Run and check

All commands from `Quarkade/` (see the root `CLAUDE.md`).

| What | Command |
|---|---|
| Dev server (preview entry `crane-day`) | `node node_modules/vite/bin/vite.js 01-hypercasual/hc16-crane-day --port 5220` |
| Type-check | `node node_modules/typescript/bin/tsc --noEmit -p 01-hypercasual/hc16-crane-day` |
| Self-test (201 checks, on 6 worker threads) | `node 01-hypercasual/hc16-crane-day/tools/selftest.ts` |
| Level spread: middle-dropper, shaky bots, D vs target, making time | `node …/tools/curve.ts [from] [to] [step]` |
| District pacing for three player types | `node …/tools/simulate.ts [levels]` |
| Builds (8 platforms, + app) | `node forge/tools/build-all.ts 01-hypercasual/hc16-crane-day [app]` |

Builds: 0.32 MB initial, zip 0.17 MB (app 0.35 MB). 2D canvas, no three.js, no physics library.

**Dev switches** (dev server only): `?fresh=1`, `?level=N`, `?coins=N`, `?def=<base64 LevelDef>`.
**Test hooks** `window.__crane`: `def`, `view`, `lvl`, `skyline`, `startLevel(n)`, `drop()`, `tick(dt)`, `rewind()`, `power(id)`,
`showSkyline(district)`, `landing()` (where the load would land now), `drain()`, and `place(miss)`, which drops the hanging load `miss` units from its sweet spot and runs until it
rests. With the pane hidden, call `tick(1/60)` and `view.render(1/60)` in a loop.

## How it's built

- **`logic/physics.ts`:** our own small 2D engine: convex parts, soft contacts, warm starting, 4 sub-steps at a fixed 60 Hz. The game,
  the bot and the tests all run it, so the same drops always give the same tower.
- **`logic/tower.ts`:** drops, settling, hats, topples, balance (the joint closest to tipping), perfect locks, glue, ropes, balloons,
  live loads and the rocking barge. `sweetSearch()` tries landing spots on copies of the tower; it's a generator, so the game spends
  about 4 ms a frame on it and finishes it at once if you tap early.
- **`logic/generator.ts`:** queues are kept only if a player who always drops in the middle loses hats (past level 20, not Breathers),
  an exact bot loses none, and two bots with 45 ms timing error don't topple and lose at most one hat each. Usually 0.3–1.5 s a level
  in Node on this PC, 4 s at worst seen, in a worker, with the next level made while you play.
- **`view/`:** `loads.ts` and `loads-more.ts` (44 loads in world units, y up), `city.ts` and `residents.ts` (building and resident kits), `crane.ts` (the site).
- **Controller** `main.ts`: one tap or Space drops. Each drop saves a copy of the tower for Rewind.

## Go / no-go results (step 1)

Five to six towers of 10 random loads: exact play lost 0–1 hat a tower; 0.3 units off lost about 2.3; always the middle lost 0.8–1.8.
In the self-test a tower creeps under 0.03 units in 10 s. Same drops, same tower: yes. Verdict: go.

## Differences from DESIGN.md

- **The swing is slower:** 5.4 s → about 3.5 s a turn, not 2.6 → 1.5 s. The design's speed left a perfect window of only about 40 ms each way.
- **Fewer loads:** 4 → about 10, and 12 on Skyscrapers (not 13 and 16). Longer towers rarely passed the bot.
- **Level 2 teaches counterbalance with the piano,** not a plank hanging half off (a plank dropped that way just falls).
- **D is a formula** over the bots' lost hats, swing, loads and specials, not the largest error tolerated. Target `3.4 + 5·(1 − e^(−n/130))`.
- **A missed sweet spot shows a green arrow** for a second where the load should have gone, so aiming can be learnt without the Laser Guide.
- **Level 1 can't be lost;** hats stay at one or more.
- **Two shaky runs, not four,** when checking a level, to keep it quick.
- **A topple can also use up the hats** on the counter; it ends the level either way, and Rewind restores both.

## v1.0

- **Four more districts:** Snowtown, Jungle, Candy Town, Moon Base: 18 loads (`view/loads-more.ts`; 44 in all with toppers and specials),
  32 buildings with 7 new roof kinds, and 32 residents. Each has its own live load (penguin, tortoise, gummy bear, robot dog).
- **Star gates 0 / 20 / 40 / 60 / 80 / 100** hold in `tools/simulate.ts`: a district takes 8–9 levels for a good player, 9–13 for an
  average one and up to 24 for a weak one, and nobody meets an Encore round before all six are done.
- **Editor** `/editor.html`: JSON, queue as buttons (click mirrors, right-click removes), solve and rate with the bots, replay the plan,
  drop by hand, play in game, save to `levels-edit/`.
- **Press art** `?press=1` (12 images; the icon is copied to `resources/icon.png`).
- **Videos:** `tools/video-driver.js`, port 5420, level 5, recorded with `STEP=1` (see the root `CLAUDE.md`).
- **Android** project made from hc15's, synced, never compiled here (no JDK). `STORE.md`, `APP.md`, `legal/privacy.html`.

- **Level label:** shrinks to fit, measured to a fraction of a pixel ("Level 63" used to turn into "Level …"),
  with a tighter top bar under 340 px. Check it with `node forge/tools/check-labels.ts 320 hc16`.

### Translations (9 languages, by agent, not checked by native speakers)

`node forge/tools/check-i18n.mjs 01-hypercasual/hc16-crane-day` is clean (236 keys each). The HUD, skyline, shop, settings, daily, buy,
lost and win cards were scanned for overflow at 375×667 in all nine. Worth a native look:
- **es:** `b_lollymill` ("paletas"), `res_juicer`, `pu_ropes`. **pt:** `crane_candy` ("Bala" also means bullet), `b_watertower`.
- **fr:** `res_sailmaker`, `res_juicer`, `pu_slow`. **it:** `res_sledder`, `res_sailmaker`, `d_candy`.
- **de:** `b_fruitbar` ("Fruchtbar" also means fertile), `res_kiteflyer` (also hang-glider), `b_ziptower`, `pu_slow`.
- **ru:** `res_sailmaker`, `res_toymaker`, `res_lollymaker` (jokey "… дел мастер"), `pu_slow`, `b_macaron`.
- **tr:** `d_jungle` ("Orman" is closer to forest), `pu_laser`, `res_juicer`. **id:** `res_sloth`, `b_ziptower`, `crane_coins_large`.
- **ja:** `tip_2`, `needTwo`, `b_caravaninn`.

## Look at first in a playtest

- Is half the drops perfect (★★★) fair without the Laser Guide?
- Level 5 has a cow, but live loads are only introduced properly at 45.
- Frame rate on a low-end phone while the sweet spot is being worked out.
