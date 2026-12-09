# hc08 · Untwine — Build notes

## Run it
The preview entry is `untwine` in `D:\personal-dev\.claude\launch.json` (port 5204). From `Quarkade/`:

```bash
node node_modules/vite/bin/vite.js 01-hypercasual/hc08-untwine --port 5204
```

**Dev-only switches** (stripped from production builds):

| Switch | Effect |
|---|---|
| `?fresh=1` | Wipe the save (on every load, so progress doesn't stick while it's in the URL) |
| `?level=N`, `?coins=N` | Jump ahead |
| `?gen=1` | Generate every level live |
| `?def=…` | Play a level passed in as encoded JSON |
| `?press=1` | Render the store and portal art into `press/` (`src/dev/press.ts`) |
| `/editor.html` | Level editor: edit a board as JSON, see it drawn, step through the stored plan, check and rate it, play it, save it to `levels-edit/` |
| `window.__untwine` | Test hooks: `move(m)`, `solve()`, `power(id)`, `cut(s)`, `undo()`, `startLevel(n)`, `showTown()`, `drain()` |

## Checks

```bash
node 01-hypercasual/hc08-untwine/tools/selftest.ts
```

```bash
node 01-hypercasual/hc08-untwine/tools/curve.ts 1 600 23
```

```bash
node 01-hypercasual/hc08-untwine/tools/simulate.ts 400
```

```bash
node forge/tools/build-all.ts 01-hypercasual/hc08-untwine
```

| Tool | What it does |
|---|---|
| `selftest.ts` | Rules on tiny boards (crossings, touches, shared hooks, lamp posts, cascades, nails, padlocks, Swap, Scissors, the move limit), the solver, and the generator (stored plans light every string within the limit, boards start fully tangled with clean crossings, intro levels bring their twist, the Daily, determinism) |
| `curve.ts` | Prints board size, strings, holes, empty holes, par, moves, traps, whether a greedy player fails, D and twists across a range |
| `simulate.ts` | Coins and festival pacing over the real levels for 3 player types |
| `build-packs.ts` | Tutorial (`tutorial`) and packs (`packs 1 <index>`; run the six as parallel jobs) |

## Levels
| Levels | Source |
|---|---|
| 1 | Hand-made in `tools/build-packs.ts`: two strings in an X and three empty holes |
| 2–20 | Generated with the tutorial band (2 → 5 strings on a 4 × 5 board, 4 → 3 spare moves) |
| 21–3020 | `public/packs/pack-0..5.json` (generator `untwine-v1`), every stored plan replayed before writing |
| 3021+ | Generated in the Web Worker |
| Daily Glow | `generateDaily(UTC date)` in the worker |

**How a level is made (built backwards, checked forwards; `logic/generator.ts`):**
1. **Start from the end:** an empty board of the band's size (lamp posts first).
2. **Step back in time** until the band's string count is reached. Each step:
   - adds the 1–3 strings that the step's move will light (or none, for a "setup" move), and
   - moves one hook back to where it came from,
   - so that, played forwards, that one move lights exactly the new strings and leaves every older string tangled.
   - New hooks prefer points that are already holes, which keeps empty holes scarce (1–3 at the start).
   - Every step is checked forwards with the real rules; boards before each move must have only clean crossings (no touching or overlapping strings).
3. **Twists that agree with the plan:** garlands are 3-hook strings; nails go on hooks the plan never moves; padlocks go on hooks first moved after a string of the padlock's colour has lit; shared hooks join a new string to an existing hook.
4. **Holes** are every point a hook stands in at some time, plus the band's decoy holes. The rest of the lattice has no hole.
5. **The move limit:** the beam solver's shortest plan (often shorter than the built one, which is then replaced) plus the band's slack (4 in the tutorial, 1–2 later, one less on Tricky levels).
6. **Replay** the stored plan from the start and reject the level if it doesn't light every string within the limit.
7. **Rate:** D combines strings, holes, empty holes, par, slack, twists and the traps: the share of 8 playthroughs by a player who picks one of the six best-looking moves at random that run out of moves.

**Solver** (`logic/solver.ts`): a beam search over moves (hook × empty hole), scored by strings lit and crossings left. It powers the Spark (which follows the level's stored plan while the player is still on it) and the move limit.

## Status: v1.0 (built 2026-12-09)

**Done:**
- **Rules** (`logic/rules.ts`):
  - hooks on lattice points, straight strings between them, exact integer crossing tests (crossing, touching, overlapping, passing over a hook)
  - strings meeting at a shared hook don't count, unless they run along the same line
  - after every move, clear strings light round by round (cascades), and their hooks leave the board
  - the move limit; nails, padlocks, lamp posts, garlands and shared hooks
  - Swap and Scissors
- **Out of moves:** the screen offers a rewarded +5 moves (once per level, outside the normal ad cap; caps the level at ★★), undo of the last move, or try again.
- **Undo** gives the move back (and keeps moves bought since). **Stars** by undos (★★★ none, ★★ up to 3).
- **Power-ups:**
  - ✨ Spark: the next move as a glowing trail from hook to hole
  - ➕ Extra Moves: +3 moves
  - ✂️ Scissors: tap a string to light it; caps the level at ★★
  - 🔁 Swap: tap two hooks to swap them in one move; caps the level at ★★
  - Bought with coins or a rewarded ad.
- **View** (`view/board.ts`, `view/materials.ts`):
  - a night sky with twinkling stars and festival bokeh, tinted per place
  - a dark wooden board with holes, brass hooks (nails grey, shared hooks bigger), padlock badges and lamp posts
  - light strings as a shader: a tinted cord with bulbs, dim while tangled; red sparks mark every crossing
  - while dragging: the hook follows the finger (lifted above it on touch), the target hole glows, sparks show the crossings at the drop point, and strings that would light glow warmly
  - lighting: bulbs switch on in a sweep along the string, then it floats up with its hooks and a trail (fireflies, or the shop's trail)
- **Input:** drag a hook to an empty hole, or tap a hook and then a hole. Z undoes and Q/W/E/R use power-ups.
- **The festival town:**
  - 6 places × 8 decorations (`data/places.ts`), opened by stars (0 / 60 / 150 / 250 / 360 / 480).
  - Every string lit goes up in the current place; the win screen shows the place's night skyline lighting up.
  - A finished place gives its night theme and opens the next one; then Encore nights.
- **Shop:** night themes, bulb styles (Classic, Stars, Lanterns, Hearts) and trails. **Daily Glow:** streak, calendar, share text.
- **Coach:** level tips, unlock cards, the level-1 trail and hand, and pointing at each twist on its intro level. How to play is in Settings and on the title screen.
- **App hooks:** `game/app-extras.ts` (7 `untwine_*` products and the reminder).
- **Translations:** 10 languages (`data/i18n/`: es, pt, fr, de, it, ru, tr, id, ja), every key and placeholder checked against English.
- **Level editor** (`/editor.html`, `dev/editor.ts`): checks holes, hooks, strings, colours, padlocks and lamp posts; reports strings clear at the start and touching contacts; replays the stored plan; runs the solver, the trap count and a greedy player; plays the level in the game or saves it.
- **Press art** (`?press=1`): 12 images in `press/` (covers, portrait, square, landscape, the icon, and 3 store screenshots in the Lantern Lane, Canal Bridge and Hilltop Fair themes), each with two strings lighting up and floating away from a tangled board.
- **Phone app:** Capacitor project in `android/` (`com.quarkade.untwine`), icon in `resources/icon.png`. See `APP.md`.
- **Store kit:** `STORE.md` (listing text, name check, assets per platform, product IDs) and `legal/privacy.html` (a template with [bracketed] placeholders).

**Economy** (checked with `simulate.ts` over 400 levels): 23–30 coins a level and about 9 strings a level. A place takes about 10 levels; places open around levels 26–36, 50–96, 88–156, 122–220 and 171–291, depending on stars.

**Builds:** all 8 web targets and the app are within budget: 0.70 MB initial (0.73 MB app), 0.46 MB zips (six packs of about 165 KB, loaded one at a time). No dev hooks in production.

**Checked in the browser** (390 × 760):
- Level 1 played by dragging a hook: both strings lit, floated away, and the win screen showed the town.
- Levels 2–6 played through their plans.
- Level 45 (a lamp post): the drag preview, the Spark, running out of moves, the out-of-moves screen, its +5 moves ad (★★ cap), Undo giving the move back, Scissors, tap-to-move and Swap.
- Level 91 (a padlock): a padlocked hook refuses to move without using a move, and the plan wins.
- The festival town screen, and the wide desktop layout.
- Level 300 (a Grand Illumination: 6 × 8, 14 strings, 9 moves) loads from the shipped pack and plays to the win.
- The editor: level 45 checked (stored plan lights every string in 3 moves, clean crossings), stepped through its plan to ALL LIT, and a hook on a point without a hole caught.
- Russian on the title screen, the HUD and a level tip.

**Polish made while finishing v1.0:**
- The level label shrinks to fit, so long words ("Уровень 45") no longer hide the level number behind an ellipsis.
- Press art builds its board directly with the generator (no lamp posts or padlocks) and lets the light-up animation advance between frames.

## Left after v1.0
- **A playtest of the difficulty and the economy** by real players. The computer players (greedy, and the six-best random player) rarely run out of moves, so the difficulty rests on board size, scarce empty holes and 1–2 spare moves; real players will show whether that is enough.
- **Portal videos** (CrazyGames asks for 15–20 s clips) and **store screenshots with the real UI**, taken on a phone or emulator.
- **Compile the Android app** in Android Studio (this machine has no JDK or Android SDK).

## Differences from DESIGN.md
- **Holes are a subset of the grid,** not a full pegboard: only the points the level uses (plus a few decoys) have a hole. A full grid left 4–8 empty holes, which made every board easy.
- **The move limit uses the solver's shortest plan,** which is often shorter than the built plan, so the stored plan is replaced by it.
- **Traps** are measured with a "six best-looking moves at random" player, because no move in this game can make things worse except by spending a move.
- **Tutorial levels 2–20 often need only 1–3 moves.**
