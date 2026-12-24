# hc15 Thaw Out — build notes

> **v1.0** (2026-12-24): complete. Six halls, 48 items, 10 languages, editor, art, videos, Android project and store kit. Not yet played by a person.

## Run and check

All commands from `Quarkade/` (see the root `CLAUDE.md`).

| What | Command |
|---|---|
| Dev server (preview entry `thaw-out`) | `node node_modules/vite/bin/vite.js 01-hypercasual/hc15-thaw-out --port 5218` |
| Type-check | `node node_modules/typescript/bin/tsc --noEmit -p 01-hypercasual/hc15-thaw-out` |
| Self-test (225 checks) | `node 01-hypercasual/hc15-thaw-out/tools/selftest.ts` |
| Level spread: par, careless strikes, specials, D vs target | `node …/tools/curve.ts [from] [to] [step]` |
| Hall pacing for three player types | `node …/tools/simulate.ts [levels]` |
| Rules prototype: sizes × forces | `node …/tools/proto.ts [samples] [cells,cells]` |
| Builds (8 platforms, + app) | `node forge/tools/build-all.ts 01-hypercasual/hc15-thaw-out [app]` |

Builds: 0.27 MB initial, zip 0.15 MB (app 0.30 MB). No three.js: the game is drawn on a 2D canvas.

**Dev switches** (dev server only): `?fresh=1`, `?level=N`, `?coins=N`, `?def=<base64 LevelDef>`.
**Test hooks** `window.__thaw`: `ice`, `def`, `view`, `lvl`, `museum`, `startLevel(n)`, `strike(joint)`, `undo()`, `finish()`,
`power(id)`, `showMuseum(hall)`, `drain()` (ends a running strike when the pane is hidden). `def.plan` is a winning list of joints;
`view.jointToClient(j)` gives its screen point for pointer events.

## How it's built

- **`logic/ice.ts`, the rules:** a relaxed Voronoi grain; corners closer than 0.14 units (24 px on a 375 px phone) become one
  joint, block corners and edges first, each corner decided once so cells always tile exactly. `strike()` works on a copy of the
  state and returns the cracks (with their step), fallen pieces, hits, bursts and healed lines, so preview, solver and play share
  one function. `solve()` is a beam search that never takes a hit; `greedy()` is the careless player; `bestStrike()` is X-ray.
- **`logic/generator.ts`:** up to 6 solvable candidates a level (14 in the tutorial), keeping the par nearest the curve and
  preferring blocks where careless play costs strikes. Up to about 1.6 s a level in Node on this PC (usually under 1 s), in a worker,
  with the next level made while you play.
- **`view/ice.ts`:** backdrop and block cached on two canvases, redrawn only when something changes; cells drawn as lit facets;
  the item sharp where ice has gone, hazy in its own space, blurred under ice (one blurred copy a level). `view/items.ts` and `items-more.ts`: 48
  items in a unit box, animals asleep and awake. `view/museum.ts`: finds on plinths, animals wandering and napping.
- **Controller** `main.ts`: press shows the preview (loupe above the finger on touch), slide to compare, let go to strike, slide
  off to cancel. Undo restores the ice, hearts, padding, hammer and lamp.

## Differences from DESIGN.md

- **Strikes have force 2, not 3, and a crack that ends exactly at the item is harmless**; only a crack with force left hits it.
  With the design's rule the prototype solved **0 of 120** blocks; with this one, 42- and 56-cell blocks solved 8 of 8 (par about 4–5).
- **The rest shatters at a share set per level** (87% left at level 1, about 60% at level 2, down to about 10% late), not always a fifth.
- **Par runs from 1 to about 7**, not 10; blocks have 16–48 cells (54 on Glaciers). Target curve refitted to `3 + 4·(1 − e^(−n/150))`.
- **Joints are at least 24 px apart**, not 34; nearest-joint picking and the loupe cover the rest.
- **Frost also hides the preview** under it (a "?" shows instead); otherwise the preview would give it away.
- **Easier version:** one more heart and the ice shatters 14 points sooner (not force 4, which only causes more hits). ★ only.
- **No undo after the last heart goes:** the level is lost unless a heart is repaired, so hearts still matter.
- **Shop has three kinds** (picks, ice, benches); the bench sets the light. **No pause button:** nothing runs in real time, so Undo has its place.
- **2D canvas facets**, not a shader over a mesh.

## v1.0

- **All 48 items and six halls.** `view/items.ts` draws Arctic Camp and Fossil Hall, `view/items-more.ts` the other four; helpers in `view/kit.ts`.
- **Star gates 0 / 20 / 40 / 60 / 80 / 100**, tuned with `tools/simulate.ts`: a hall takes about 9 levels for a good player and
  9–13 for an average one, with no Encore round before all six are open. A weak player needs up to 24.
- **Editor** `/editor.html`: JSON, solve and rate, new grain, replay, strike by hand, click specials on, play in game, save to `levels-edit/`.
- **Press art** `?press=1` (12 images; the icon is copied to `resources/icon.png`). **Videos:** `tools/video-driver.js`, port 5418, level 33.
- **Short windows:** win and hall cards shrink under 620 px and again under 500 px height, so Next never scrolls out of sight (checked at 640×480 and 960×540).
- **Long labels:** the line under the level number wraps to two lines when it doesn't fit.

### Translations (9 languages, by agent, not checked by native speakers)

`node forge/tools/check-i18n.mjs 01-hypercasual/hc15-thaw-out` is clean (188 keys each). Every main screen was scanned for overflow at 375 px in all nine.
Worth a native look:
- **All:** Padding is called a scarf (matches the 🧣 icon). Daily Dig is mostly "block of the day".
- **de:** "Harter Brocken!" (Tricky block), "Vorschlaghammer", "Letzter im Saal".
- **ru:** "Тёплый свет" (Warm Lamp), "Глыба дня", `tip_9` "Не то?".
- **fr:** "regeler", "Obtenir Écharpe". **it:** "Blocco tosto!", "piccone". **es:** "Pico".
- **tr:** "Dürbün" (Spyglass; usually binoculars), "kesişim" (joint). **id:** "Segletser koin", "Bunga es". **ja:** "透視" (X-ray), "ベスト".

## Open items (need a player or a real device)

- **Feel and difficulty have not been playtested by a person.** Par stays at 4–6 for most levels past 40, so late levels get
  harder mainly through specials. Watch whether that feels samey.
- Joint tapping, the loupe, haptics and frame rate on a real phone; level-making time on a slow one.
