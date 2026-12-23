# hc11 · Shave & Shape — Build notes

**v1.0 built** (2026-12-11): everything in DESIGN.md, including Turn the bar, 10 languages, the level editor, press art, the Capacitor Android project and the store kit (`STORE.md`, `APP.md`, `legal/privacy.html`).

## Run it
The preview entry is `shave-and-shape` in `D:\personal-dev\.claude\launch.json` (port 5210). From `Quarkade/`:

```bash
node node_modules/vite/bin/vite.js 01-hypercasual/hc11-shave-and-shape --port 5210
```

**Dev-only switches** (stripped from production builds):

| Switch | Effect |
|---|---|
| `?fresh=1` | Wipe the save (on every load, so progress doesn't stick while it's in the URL) |
| `?level=N`, `?coins=N` | Jump ahead |
| `?def=…` | Play a level passed in as base64 JSON |
| `?press=1` | Render the store and portal art into `press/` (`src/dev/press.ts`): 12 images, including the app icon (also copied to `resources/icon.png`) |
| `/editor.html` | Level editor: edit a level as JSON or pick its shape and soap, click to place pumice and charms, drag to try carving it, make it fair and rate it, preview the side of a turned bar, play it in the game, save it to `levels-edit/` |
| `window.__shave` | Test hooks: `stroke([[x, y], …])` (a drag in grid cells), `carve(keep)` (removes the extra soap more than `keep` cells from the line), `finish()`, `power(id)`, `startLevel(n)`, `showShelves()`, `drain()` (finishes running animations; the hidden preview pane stops frames), plus `grid`, `def`, `lvl`, `shelf`, `view` |

**Testing tip:** with the preview pane hidden, frames stop, so screenshots can come back as zoomed crops. Render the canvas yourself (`view.render(0)`, then `toDataURL`) and POST it to `/__save?path=press/qa-<name>.png` (the `qa-*` images are git-ignored), then open the file.

## Checks

```bash
node 01-hypercasual/hc11-shave-and-shape/tools/selftest.ts
```

```bash
node 01-hypercasual/hc11-shave-and-shape/tools/curve.ts 21 400 20
```

```bash
node 01-hypercasual/hc11-shave-and-shape/tools/shape-check.ts 5 3
```

```bash
node 01-hypercasual/hc11-shave-and-shape/tools/simulate.ts 300
```

```bash
node 01-hypercasual/hc11-shave-and-shape/tools/turn-check.ts
```

```bash
node forge/tools/build-all.ts 01-hypercasual/hc11-shave-and-shape
```

| Tool | What it does |
|---|---|
| `selftest.ts` | The carving rules on small bars (shaving, nicks, cracks and the bounce, dropped chunks, pumice, charms, the mirror blade, Rough Cut, snapshots, the match score); all 72 shapes at three blade and band sizes, with and without holes; the tutorial; generated levels (fair, quick, deterministic, specials at their intro levels, every shelf soap can be asked for); the Daily; shelf progress |
| `curve.ts` | Shape, bar, fill, blade, band, specials, outline length, complexity, extra soap, unreachable slivers and D across a range (`tutorial` checks levels 1–20) |
| `shape-check.ts` | Lists shapes that are hard to carve at a blade and band size: unreachable soap over 4%, or a neck thinner than three bands |
| `simulate.ts` | Coins, stars and shelf pacing for 3 player types (sharp, casual, struggling) with the real tags, coin formula, star gates and shelf rules |
| `turn-check.ts` | Turn the bar levels: front and side sizes, the side outline, its area and blade |

## Levels
| Levels | Source |
|---|---|
| 1–20 | Hand-made in `logic/generator.ts` (`TUTORIAL`): a strip, a circle, a heart, a turned square (big corners to drop), then the eight Garden soaps between the extras |
| 21+ | Generated in the Web Worker on demand (100–400 ms each, seeded by level number, the shelf soap asked for and generator `shave-v1`); the next level is prepared while one is played. No level packs |
| Daily Bar | `generateDaily(UTC date)` in the worker: a level from 140–180 in a rare soap type |

**Normal levels carve the shelf:** the game asks the generator for the next empty soap on the current shelf (not on Breather, Showpiece, Grand Carve or intro levels, which pick their own shape). So a chapter of ten levels fills about eight spots.

**How a level is made (`logic/generator.ts`):**
1. **Shape:** the requested shelf soap, or one from the pool (extras for Breathers, later shelves' ornate soaps for Showpieces, everything else otherwise), or (15% after level 30) a **made shape**: a union of rounded primitives, a superformula blob or a mirrored doodle.
2. **Sizes from the curve:** bar 116 → 148 cells wide (portrait), shape fill 0.84 → 0.64 of the bar, blade radius 6.5 → 4.5 cells, safe band 4.5 → 2 cells.
3. **Specials:** holes (30% if the shape has them), charms, pumice pebbles (placed in the extra soap at least two blade widths from the line, so a channel fits round them) and the mirror blade (symmetric shapes only). Intro levels bring their special alone.
4. **Fair check (`validate`):** if more than 4% of the extra soap is out of the blade's reach, the blade shrinks (down to 3.5 cells); if the shape has a neck thinner than three safe bands, the band narrows (down to 1.5); past those limits the shape grows in the bar. Unreachable slivers never count against the player and are polished away at the end.
5. **Rate and pick:** five candidates, the one closest to `D_target(n) = 3 + 14·(1 − e^(−n/180))` (×0.7 Breather, ×1.2 Showpiece, ×1.3 Grand Carve).

## How it works

| Area | Files |
|---|---|
| Shapes | `src/logic/shapes.ts`: 48 shelf soaps and 24 extras as lists of primitives (circle, ellipse, rounded box, polygon, capsule) with union, smooth union, subtract and intersect; optional holes; made shapes from a seed |
| Carving grid | `src/logic/grid.ts`: a byte grid (soap, pumice, charm). The target, the safe band, the blade's reach and both distance fields come from exact distance transforms. `stamp()` cuts a capsule; band cells are nicks, deeper ones chip the shape (a crack), after which the stroke is guarded. `dropLoose()` labels pieces and drops every one not holding the most of the shape. `roughCut()`, snapshots for the Sponge and the mend |
| Score | `match = 1 − leftover ÷ extra soap at the start − 2.5 × shape cut away ÷ shape area`. Soap within 1.5 cells outside the line counts as shaved |
| Soap view | `src/view/soap.ts`: the top face is a plane whose shader reads the grid as a texture (blurred for a soft bevel); walls are rebuilt with marching squares whenever the grid changes (about 2 ms); dropped pieces get their own small meshes and hop off; curls are instanced; the knife and a ring show the blade |
| Soap shader | `src/view/materials.ts`: 12 patterns as functions of the bar-local 3D position, so every cut shows the inside: plain, layers, swirl, confetti, ombre, citrus, petals, charcoal core, rainbow, honeycomb, galaxy glitter, glycerin. The dashed outline (green where the soap outside is gone, with a light halo), Guide Lines, the mirror axis, cracks and the polish shine |
| Menus | `src/view/draw.ts`: soap silhouettes rasterised from the shapes, wrapped soaps, the shelf |
| Controller | `src/main.ts`: strokes (pointer samples joined, the cut point 64 px above a finger), cracks and the break flow, chunks and charms, power-ups, finish (score, the last scraps drop, polish, wrap), shelves, shop, Daily Bar, settings |

## Where the build differs from the design
- **Match %** is measured against the extra soap at the start, not against the shape's area (with little extra soap, the design's formula started near 75%). Cutting into the shape costs 2.5× its share of the shape's area.
- **Close enough:** soap within 1.5 cells outside the line isn't scored, so a careful finger can reach 100%.
- **Fairness** shrinks the blade, narrows the band or enlarges the shape rather than throwing a shape away, so every shelf soap can always be carved.
- **Shelf star gates** are 0 / 25 / 40 / 55 / 70 / 85 (the design's 60 / 150 / … would make most players repeat shelves as Encores, since a shelf takes about ten levels; `simulate.ts` checks a struggling player at about 1.5 ★ a level gets every shelf in turn).
- **Turn the bar** keeps the side outline simple (eight wide profiles) and draws the side as a height field instead of raymarching the meeting of two extrusions; the finished soap is the same 3D shape.
- **D formula:** `1.2·complexity + 0.035·outline length ÷ blade + 6 ÷ band + 0.9·extra soap ÷ shape area + holes + 0.6·(pumice + charms) + 1.5·mirror`, calibrated with `curve.ts`.

## Turn the bar (from level 91)
- **When:** its intro at 91, every Grand Carve, and 12% of normal levels after that. Turned bars have no other specials.
- **Front:** a tall bar (its depth is 72–88% of its width) carved as usual.
- **The turn:** when the front is done, its score is kept, the last scraps drop, and the bar tips a quarter turn towards the camera about its near bottom edge (`SoapView.turnOver`).
- **Side:** a second grid over the bar's width × depth. Only columns where the carved front has soap hold any (`Grid` `columns`), and the side outline (`SIDE_SHAPES`: dome, pillow, lozenge, wedge, wave, arch, boat, steps) is fitted across the front shape's width (`LevelDef.box`). The top follows the front's profile: a height per column, so the top face is a height field and the walls rise to it. The shaders map the turned bar back to the original bar's coordinates, so its stripes and swirls carry on through the turn.
- **Score:** the level's match is the front's and the side's averaged; cracks carry over; the Sponge and the mend only reach back within the side.
- **Grids line up:** every grid uses the same 10-cell pad, so the front's columns index the side's directly.

## Translations
Nine languages in `src/data/i18n/` (es, pt, fr, de, it, ru, tr, id, ja), 226 keys each, same order as EN (the 72 `shape_*` names written out). Checked for missing, extra and empty keys and placeholders. Notes for a native speaker:
- "Showpiece" (DE "Prunkstück!", ID "Karya Unggulan!") and some soap names (Charcoal Core, Rainbow Loaf, Ocean Ombre, Wire Loop) are a bit literal.
- Long button labels to check on a small phone: `boostYes` (ES, ID), `easierVersion` (all), `mendBar`, `dailyRetry` (TR, ID), `pu_guide` (TR).
- `crackLeft` in TR reads "{n} tries left".
- ES, FR and IT use Sí/No (Oui/Non) for the settings toggles.

## Gameplay videos (2026-12-23)
`press/video-landscape.mp4` and `press/video-portrait.mp4` (18 s, no sound), recorded with
`node forge/tools/record-video.ts 01-hypercasual/hc11-shave-and-shape 5410 01-hypercasual/hc11-shave-and-shape/tools/video-driver.js 18 "fresh=1&level=14&coins=400"`.
The driver plays with real pointer drags through the dev hooks.

