# hc10 · Catnap Shuffle — Build notes

> **v1.0** (2026-12-10): the game, 10 languages, a level editor, press art, the Capacitor Android project and the store kit. Store listing: `STORE.md`. Phone app: `APP.md`. Privacy policy template: `legal/privacy.html`.

## Run it
The preview entry is `catnap-shuffle` in `D:\personal-dev\.claude\launch.json` (port 5208). From `Quarkade/`:

```bash
node node_modules/vite/bin/vite.js 01-hypercasual/hc10-catnap-shuffle --port 5208
```

**Dev-only switches** (stripped from production builds):

| Switch | Effect |
|---|---|
| `?fresh=1` | Wipe the save (on every load, so progress doesn't stick while it's in the URL) |
| `?level=N`, `?coins=N` | Jump ahead |
| `?gen=1` | Build levels in the worker even where a pack exists |
| `?def=…` | Play a level passed in as encoded JSON |
| `?press=1` | Render the store and portal art into `press/` (`src/dev/press.ts`) |
| `/editor.html` | Level editor: edit a room as JSON or paint furniture and cushions, solve and rate it, watch the solution, play it, save it to `levels-edit/` |
| `window.__catnap` | Test hooks: `slide(cat, dist)`, `solve()` (plays the shortest plan that wakes no cat from here), `power(id)`, `tapCat(c)` (the Lullaby or Basket target), `undo()`, `startLevel(n)`, `showAlbum()`, `drain()` |

## Checks

```bash
node 01-hypercasual/hc10-catnap-shuffle/tools/selftest.ts
```

```bash
node 01-hypercasual/hc10-catnap-shuffle/tools/curve.ts 21 600 23
```

```bash
node 01-hypercasual/hc10-catnap-shuffle/tools/simulate.ts 400
```

```bash
node forge/tools/build-all.ts 01-hypercasual/hc10-catnap-shuffle
```

| Tool | What it does |
|---|---|
| `tools/selftest.ts` | Hand-made rooms check sliding, walls, the sleep limit (cats twice, kittens once), cushions, two mice, the vacuum, the Basket and the Cheese Lure. Then generated levels: the stored plan replays through the real rules, and the fast solver's shortest plan matches par |
| `tools/curve.ts` | Prints room size, cats, par, cats slid twice, traps, D (against the target) and twists for sampled levels |
| `tools/simulate.ts` | Coins, stars and album pages for three kinds of player over the real levels |
| `tools/build-packs.ts` | `tutorial` writes levels 1–20; `packs <count> <start>` writes 500-level packs (`parallel <threads> <packs>` does it on every core); `daily <from> <days>` writes `public/packs/daily.json`. Every level's plan is replayed with the real rules before it's written |

## Levels

| Levels | Source |
|---|---|
| 1–20 | `src/data/levels-tutorial.json`: levels 1 and 2 are hand-made, 3–20 generated and checked |
| 21–1020 | `public/packs/pack-0.json`, `pack-1.json` (`SHIPPED_PACKS = 2`) |
| 1021+ | Built in a worker on demand; the next level is built while the current one is played |
| Daily Nap | `public/packs/daily.json` when it has the day, otherwise built in the worker |

There are two workers: one only answers Whisker Hints (instant), the other builds levels (1–12 s each in the browser), so a hint never waits behind a level being built.

**Pack builds are slow:** about 10 s a level early on and 40+ s a level past level 1000 (three candidates each); one pack on one thread takes 4–6 hours. Build them on every core instead (about 8× faster here: both packs in under 2 hours on a 6-core / 12-thread laptop):

```bash
node 01-hypercasual/hc10-catnap-shuffle/tools/build-packs.ts parallel 11 2
```

The arguments are the thread count and the number of packs. Each level is saved to `.pack-cache/` as it's built, so a stopped run picks up where it left off; the packs are written, and the cache deleted, once every level is there. Levels are seeded by their number, so the packs are identical to a one-thread `packs` build. (A GPU wouldn't help: the solver is a branchy search with a visited-position table, which suits CPU cores, not graphics cards.)

## How it works

| Area | Files |
|---|---|
| Rules | `src/logic/rules.ts`: cats slide along their length any distance; each slide stirs the cat (wakes on its 3rd slide, a kitten's 2nd); cushions refill the meter; the vacuum steps after each slide; mice run as soon as their straight line to the wall is clear (any path with the Cheese Lure) |
| Solver | `src/logic/solver.ts`: a typed-array breadth-first search over cat offsets, sleep meters, the vacuum and the mice. It gives par, the Whisker Hint and the trap rate. `furthestArrangements` explores a room's arrangements ignoring sleep and returns those furthest from solved |
| Generator | `src/logic/generator.ts`: lay out mice, furniture and cushions; drop random cats (never lying along a mouse's line); take the furthest arrangements and keep the deepest one the sleep-aware solver can solve; repeat for several rooms and keep the best; add the vacuum; then check par, the replay and the intro twist |
| Room view | `src/view/room.ts`, `materials.ts` (wallpaper, floor with rug and skirting, the cat shader with 7 coat patterns), `draw.ts` (mouse with hats, mouse hole, furniture, cushion, vacuum, basket, album portraits) |
| Album | `src/data/breeds.ts` (6 pages × 8 breeds), `src/game/album.ts` (sightings, page order and star gates, the breeds each room may show) |
| Controller | `src/main.ts`: drag along the axis (with a tick per tile), tap for slides left, undo (cat and meter back, the slide still counts), the wake screen with the "calm it back to sleep" ad, power-ups, win and album flow, shop, Daily Nap, settings |

## Where the build differs from the design

- **Shorter pars.** The sleep rule caps how deep a room can go: generated pars are about 1–5 in the tutorial, 3–7 in levels 21–89, and 5–11 later (the design hoped for up to 20). Stars still use par + 2 and par + 6.
- **"Twice" is not required.** Requiring that some cat must move twice rejected almost every room, so the generator prefers rooms where it happens (it scores a cat moved twice) without demanding it.
- **Rooms stay 6 × 6 to 7 × 7** (no 7 × 8): bigger rooms took too long to search.
- **The House Cats always appear** in rooms (not only breeds already met), so the first levels aren't all one breed.
