# hc14 One Peel — build notes

> **v1.0** (2026-12-23): 10 languages, level editor, press art, gameplay videos, Android app (`com.quarkade.onepeel`), store kit.

## Run and check

All commands from `Quarkade/` (see the root `CLAUDE.md`).

| What | Command |
|---|---|
| Dev server (preview entry `one-peel`) | `node node_modules/vite/bin/vite.js 01-hypercasual/hc14-one-peel --port 5216` |
| Type-check | `node node_modules/typescript/bin/tsc --noEmit -p 01-hypercasual/hc14-one-peel` |
| Self-test (110 checks, incl. 60/30/jittery fps) | `node 01-hypercasual/hc14-one-peel/tools/selftest.ts` |
| Level spread: fruit, band, spin, cap, D vs target, bot coverage | `node …/tools/curve.ts [from] [to] [step]` |
| Stall pacing vs star gates | `node …/tools/simulate.ts [levels]` |
| Translations check | `node forge/tools/check-i18n.mjs 01-hypercasual/hc14-one-peel` |
| Level editor | `/editor.html` on the dev server |
| Press art (12 PNGs) | `/?press=1` on the dev server; icon copied to `resources/icon.png` |
| Gameplay videos | `node forge/tools/record-video.ts 01-hypercasual/hc14-one-peel 5416 01-hypercasual/hc14-one-peel/tools/video-driver.js 18 "fresh=1&level=9&coins=400"` |
| Builds (8 platforms, + app) | `node forge/tools/build-all.ts 01-hypercasual/hc14-one-peel [app]` |
| Android sync | `cd 01-hypercasual/hc14-one-peel && node ../../node_modules/@capacitor/cli/bin/capacitor sync android` |

Builds: 0.70 MB initial, zip 0.26 MB (app 0.73 MB).

**Dev switches** (dev server only): `?fresh=1`, `?level=N`, `?coins=N`, `?def=<base64 LevelDef>`.
**Test hooks** `window.__peel`: `sim`, `def`, `view`, `lvl`, `market`, `startLevel(n)`, `press(s, dt)` (hold the knife at
blade position s for one frame; `press(null)` lets go), `update(dt)`, `finish()`, `power(id)`, `showMarket()`, `drain()`.
Synthetic pointer events need `HTMLElement.prototype.setPointerCapture` patched (the game catches it anyway).

## How it's built

- **`logic/fruits.ts`:** 6 stalls × 8 fruits; each fruit is a lathe shape (aspect, pointiness, bottom bias, stalk dimple),
  a skin look (two colours + pattern: plain, speckle, dimple, stripe, scale, fuzz, net), flesh colour, gloss, size.
  `profile()` resamples the side evenly by arc length into `ROWS` (96) rows.
- **`logic/peel.ts`, the peel model:** a 256 × 96 grid (angle × row). While held, the fruit turns at a steady *surface*
  speed (wide parts turn slower), the knife follows the finger with 60 ms lag, and cuts the band of rows under it as the
  columns pass (half-open sweep, so no column is cut twice by one turn). An edge **sliver** row each side takes leftover
  skin without counting overlap (hairline gaps from a slight wobble don't punish). **Strain** = speed over 2.2× the
  ideal pace + jerky changes + bruised cells (more when moving fast) − cooling; at the cap the peel snaps. Letting go
  stops the fruit and cools the strip. Finishing takes the spiral's start and end wedges (the cap and base come away).
  **Coverage** = cut − ½ overlap over the skin to peel. The finger is interpolated between frames (the hc13 lesson).
- **`logic/generator.ts`:** the stall's next fruit; band, spin, bruises, waxy slip, wobble by the curve and specials
  (12 shapes, 25 bruises, 45 waxy, 61 wobble, 91 giant). A **bot** steers a band-per-turn spiral (paced by the actual
  spin) with a smooth human-like wobble; the strain cap = max(base, the bot's steering peak × slack) + what bruises add
  at the bot's pace; two noisy bot runs must reach ★★★ without snapping, else the level simplifies. ~15 ms a level.
- **View** (`view/peel.ts`, `materials.ts`): perspective camera on a wooden board and tiled wall; the fruit is a
  `LatheGeometry` whose shader reads the peel grid (skin pattern, bruises, glossy flesh, pith edge, Guide Line spiral,
  finish gleam); a knife at the cut; the peel is a ribbon mesh hanging off the knife and coiling on the board in front,
  reddening and thinning with strain; a burst of bits on a snap.
- **Meta:** `game/market.ts` (a fruit at ★★+ joins its stall, its peel kept as a sculpture; the best peel stays; 8
  finish a stall → its knife; gates 0/25/50/80/105/130; Encore), `view/draw.ts` (fruit silhouettes, coiled-peel
  sculptures on plinths, the stall page).
- **Controller** `main.ts`: hold anywhere and drag up/down (relative to the press, scaled to ~1.8× the fruit's height
  on screen); creak + toast near the cap; snap → glue ad (once, ★★ max) or retry; Guide Line, Steady Spin, Sharp Blade,
  Patch Up; easier version after 3 restarts.

## Differences from DESIGN.md

- **Stars at 75 / 88 / 95 %** (not 80/90/97): a careful steady peel lands about 96%.
- **Level 45 is waxy skin** (the design's fallback), not pith depth: it keeps the control one-axis.
- **Odd shapes** work through the steady surface speed: narrow parts spin faster, so the downward pace changes.
- The peel coils **in front of** the fruit (not to its right) so the fruit can fill a portrait screen.

## v1.0 changes

- **Editor** (`editor.html`, `src/dev/editor.ts`): edit a spec (fruit, band, spin, wobble, slip, bruises, cap base,
  slack), build it (cap from the bot), check with four wobbly bot peels, replay the bot, peel by hand, play, save.
- **Press art** (`src/dev/press.ts`): a fruit part-peeled on its stall's board with the peel coiling in front, plus a
  card with the kept peel sculpture; hero red apple, screenshots of an orange on marble and a dragon fruit, icon an
  apple close-up. **Videos:** `tools/video-driver.js` peels with a real pointer hold at a steady pace (game clock).
- **Tuning:** pears and figs get a waist; late levers stronger (band to 0.06, spin to 1.5×, cap base to 0.55); the
  target curve refitted to `2 + 8·(1 − e^(−n/180))`. Stall gates 0/25/50/80/105/130 (`simulate.ts`: 8–11 levels a
  stall). Board grain scaled down (it aliased); citrus flesh shows pale pith with segment lines.
- **Android:** `android/` generated and synced (portrait, AdMob test App ID, notifications, billing). Not compiled here.

## Translations

Nine languages (es pt fr de it ru tr id ja), 188 keys each, ALL CLEAN; German and Russian checked on a 375 px phone
screen (title, HUD, settings, shop, market, Daily, snap and win screens: nothing overflows). Shared UI wording reuses
hc13. For a native speaker to check:
- **"Berry & Stone"** has no natural equivalent (es "Bayas y carozos", pt "Bagas e caroços", tr "Yemiş ve Çekirdek", ja "ベリー＆核果").
- **RU "better peel"** line uses a colon form to dodge the genitive; RU short knife names drop the noun ("Яблочный").
- **Regional fruit names:** es Albaricoque / Toronja / Durazno / Chicozapote; pt Limão-siciliano vs Limão; id Jeruk Bali
  Merah, Blewah (cantaloupe, not exact), Kenitu, Kuins; ja 和ナシ, ザボン, ヒメリンゴ.
- **Long labels:** ja トロピカルティール / シトラスオレンジ, tr "El arabası dolusu altın", id "Merah Muda Naga", it "Finestra sul giardino".
- **Free renderings:** the colour-blind setting, Patch Up's "caps at 2 stars" wording (de, ru), the win lines.

## Open items (need the user or a real device)

- Real-device feel: the drag scale (1.8× the fruit height), strain warning, frame rate on a giant melon.
- Native-speaker checks above, the trademark search, portal and AdMob IDs.
- The knife is small and the coil reads a little cone-like; worth a polish pass.
