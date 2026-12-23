# hc12 · Rinse Reveal — Build notes

**v1.0 built** (2026-12-15): everything in DESIGN.md, plus 10 languages, the level editor, press art, the Capacitor Android project and the store kit (`STORE.md`, `APP.md`, `legal/privacy.html`).

## Run it
The preview entry is `rinse-reveal` in `D:\personal-dev\.claude\launch.json` (port 5212). From `Quarkade/`:

```bash
node node_modules/vite/bin/vite.js 01-hypercasual/hc12-rinse-reveal --port 5212
```

**Dev-only switches** (stripped from production builds):

| Switch | Effect |
|---|---|
| `?fresh=1` | Wipe the save (on every load, so progress doesn't stick while it's in the URL) |
| `?level=N`, `?coins=N` | Jump ahead |
| `?def=…` | Play a level passed in as base64 JSON |
| `?press=1` | Render the store and portal art into `press/` (`src/dev/press.ts`): 12 images of the split dirty/clean view, including the app icon (also copied to `resources/icon.png`) |
| `/editor.html` | Level editor: edit a level as JSON or pick its object and pattern, click to place gum, stickers and sparkles, drag to try washing it with any nozzle, run the washing bot on both sides (it sets the tank and rates the level), preview the back, play it in the game, save it to `levels-edit/` |
| `window.__rinse` | Test hooks: `spray([[x, y], …], seconds)` (a held drag in grid cells, `seconds` per point), `selectNozzle(id)`, `clean()` (washes everything; the finish runs on the next `update`), `update(dt)`, `finish()`, `power(id)`, `startLevel(n)`, `showGallery()`, `drain()` (finishes running animations), plus `grid`, `def`, `lvl`, `gallery`, `view` |

**Testing tips:**
- Spraying happens per frame while the pointer is down, so with the preview pane hidden (no frames) a real drag washes nothing. Use `__rinse.spray`.
- Screenshots of a hidden pane can come back as zoomed crops: render the canvas yourself (`view.render(0)`, `toDataURL`) and POST it to `/__save?path=press/qa-<name>.png` (git-ignored), then open the file.

## Checks

```bash
node 01-hypercasual/hc12-rinse-reveal/tools/selftest.ts
```

```bash
node 01-hypercasual/hc12-rinse-reveal/tools/curve.ts 21 420 25
```

```bash
node 01-hypercasual/hc12-rinse-reveal/tools/curve.ts tutorial
```

```bash
node 01-hypercasual/hc12-rinse-reveal/tools/simulate.ts 300
```

```bash
node 01-hypercasual/hc12-rinse-reveal/tools/dcheck.ts
```

```bash
node forge/tools/build-all.ts 01-hypercasual/hc12-rinse-reveal
```

| Tool | What it does |
|---|---|
| `selftest.ts` | The washing rules on small levels (each nozzle against each grime, foam, gum, stickers, sparkles, drips, the clean counter, Rain Shower, Squeegee, stars); the tutorial and sampled generated levels washed by the bot (98% clean within 80% of the tank, no chipped sticker); determinism; specials at their intro levels; nozzles by level; the Daily; all 48 objects; gallery progress |
| `curve.ts` | Object, grime layers, specials, the tank, the bot's water and share left, its time, D against the target |
| `simulate.ts` | Coins, stars and gallery pacing for 3 player types (sharp, casual, struggling) with the real tags, coin formula, star gates and gallery rules |
| `dcheck.ts` | D against the target curve, band by band (mean and spread) |

## Levels
| Levels | Source |
|---|---|
| 1–20 | Hand-made in `logic/generator.ts` (`TUTORIAL`): one grime type each, the eight Garage objects washed along the way |
| 21+ | Generated in the Web Worker on demand (200–600 ms with the tank bot, seeded by level number, the gallery object asked for and generator `rinse-v1`); the next level is prepared while one is played. No level packs |
| Daily Wash | `generateDaily(UTC date)` in the worker: a level from 130–170 |

The worker makes the tutorial levels too, because sizing a tank runs the bot.

**Normal levels wash the gallery:** the game asks for the next unwashed object in the current set (not on Breathers, Big Washes, Grand Washes or intro levels).

**How a level is made (`logic/generator.ts`):**
1. **Object:** the gallery's next object, or one from the open sets (a new set opens to the generator every 40 levels).
2. **Grime:** 1–3 different types from the harder end of what's open (dust, mud; moss from 6; rust from 12; paint from 16), harder underneath. The top layer coats 62–100% of the object; the layers under it are patches (35–65%). Drip levels have mud or moss on top.
3. **Gum, stickers, sparkles:** placed well inside the object (stickers clear of gum and each other). Two-sided levels get a second side with its own pattern and grime.
4. **Budget:** if a tidy wash would take too long (more water than 24–38, by level and size), the grime is thinned.
5. **Pick:** four candidates, the one closest to `D_target(n) = 3 + 14·(1 − e^(−n/180))`.
6. **Tank:** the bot (`logic/bot.ts`) washes the chosen level on the real grid, and the tank is its water × slack: 2.0 at level 1 down to 1.6 (+0.2 on Breathers). So a tidy player has half the tank left early, and just makes ★★★ (35% left) late on.

**The bot:** rows from the top down (so drips run onto dirt); in each row it foams what a Fan can't shift, sweeps the Fan, then the Jet over what's left. It slows down over hard grime and glides over clean parts, only sprays where there's work, and never puts the Jet within reach of a sticker.

## How it works

| Area | Files |
|---|---|
| Objects | `src/logic/objects.ts`: 6 sets × 8 objects built from primitives (`prims.ts`, shared with Shave & Shape) plus detail lines; 5 sticker shapes |
| Wash grid | `src/logic/wash.ts`: per cell, the thickness of each grime layer (top first), gum, drip streaks, foam and wetness. A layer comes off at `5 × max(0, strength − 0.4 × hardness)` per second (hardness halved where foamed); a stroke spreads its time over the cells it passes. Clean % from a running counter; drips run down and streak clean cells; Rain Shower and Squeegee |
| Nozzles | `src/logic/level.ts`: Fan (radius 10, strength 1, 1 water/s), Jet (5.5, 2.8, 1.2/s, from 12), Soap (8, foams, 0.5/s, from 25). Turbo triples the strength for 10 s at no extra water |
| View | `src/view/wash.ts`: an orthographic scene fitted to the object; the object quad reads a 3×-resolution mask (silhouette and detail lines) and the grid's textures; spray droplets, splashes, the wand, the aim ring, sparkles, the reveal shine and the flip |
| Shaders | `src/view/materials.ts`: 12 pattern families in 8 palettes, grime looks by type (with bolder textures for the colour-blind option), gum, streaks, foam, stickers, the wet sheen, the end-of-level pulse; the yard (sky, sun, clouds, paving) |
| Menus | `src/view/draw.ts`: objects in their patterns on a canvas, the gallery wall |
| Controller | `src/main.ts`: strokes (the aim 64 px above a finger), spraying and the tank per frame, combos, sparkles, sticker chips, the "too tough" hint, the empty tank and refill ad, power-ups, the finish and flip, gallery, shop, Daily Wash, settings |

## Where the build differs from the design
- **The tank is sized from a bot washing the level for real,** not from a per-cell estimate alone (the estimate was off by ±30% on moss, rust and gum). The slack runs 2.0 → 1.6 of the bot's water, not 2.0 → 1.25 of an estimate: the same ★★★ line for a tidy player.
- **Wash rate and nozzles** were tuned for 20–45 s washes: rate 5, Jet radius 5.5 and strength 2.8, foam lasting 15 s.
- **Lower grime layers are patches,** and a level's grime is thinned to fit a time budget.
- **The Squeegee** wipes the grimiest band by itself (no second gesture to aim it).
- **D formula:** `1.5·layers + 1.2·avg hardness + 2·avg coverage + 3·(2 − slack) + 0.5·size + 0.4·gum + 0.6·stickers + 1.5·drips + 2·two sides`.
- **Target curve:** `D_target(n) = 3 + 10·(1 − e^(−n/180))`, not the series' `3 + 14·(…)`. This game's levers top out (three layers, the slack floor, and the time budget that thins grime), so late levels plateau around D 12; `dcheck.ts` shows every band within about ±1 of this curve.
- **Sparkles** are worth 5 coins, not 10 (with about two a level, 10 made coins nearly twice the other games' rate; `simulate.ts`).

## Press art
The hero is the design's split view, on the kettle (its silhouette reads best at thumbnail size): muddy and mossy on the left, washed and wet on the right with a mandala showing, the wand spraying along the line. The two extra store screenshots are a sunburst rocket under old paint and rust at night, and a terrazzo kettle under moss on the garden patio. Cards show a gallery set in mixed patterns.

## Translations
Nine languages in `src/data/i18n/` (es, pt, fr, de, it, ru, tr, id, ja), 206 keys each in EN order (the 48 `obj_*` names written out); checked for missing, extra and empty keys and placeholders, and German and Russian checked on a 375-px phone screen (the level tag shrinks to fit long words like "Verschnaufpause"). Shared strings reuse Shave & Shape's wording. For a native speaker to check:
- **Squeegee:** ES "Rasqueta", RU "Скребок" (scraper), ID "Wiper".
- **One word, two meanings:** FR "mousse" is moss and foam (tip 6 says "mousse verte"); RU "грязь" is grime and mud.
- **Mailbox vs Post Box** in FR ("Boîte postale" can read as a PO box), and the **Yards** shop tab in every language (Patios, Quintais, Décors, Plätze, Cortili, Дворы, Avlular, Halaman, 背景).
- **Long labels on small screens:** FR "Terrasse au bord de l'eau", TR "Çim Biçme Makinesi", ID "Mesin Potong Rumput", RU "Космическая станция", the DE chipped-sticker toast, the RU refill button.
- **Wordplay** win lines (e.g. DE "Blitzsauber!", JA "ピカピカ！") and keeping Big Wash and Grand Wash distinct (IT "Lavaggio extra!" / "Grande lavaggio").

## Gameplay videos (2026-12-23)
`press/video-landscape.mp4` and `press/video-portrait.mp4` (18 s, no sound), recorded with
`node forge/tools/record-video.ts 01-hypercasual/hc12-rinse-reveal 5412 01-hypercasual/hc12-rinse-reveal/tools/video-driver.js 18 "fresh=1&level=3&coins=400"`.
The driver plays with real pointer drags through the dev hooks.

