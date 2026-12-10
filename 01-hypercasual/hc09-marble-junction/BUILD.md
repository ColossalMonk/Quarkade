# hc09 · Marble Junction — Build notes

## Run it
The preview entry is `marble-junction` in `D:\personal-dev\.claude\launch.json` (port 5206). From `Quarkade/`:

```bash
node node_modules/vite/bin/vite.js 01-hypercasual/hc09-marble-junction --port 5206
```

**Dev-only switches** (stripped from production builds):

| Switch | Effect |
|---|---|
| `?fresh=1` | Wipe the save (on every load, so progress doesn't stick while it's in the URL) |
| `?level=N`, `?coins=N` | Jump ahead |
| `?def=…` | Play a level passed in as encoded JSON |
| `?press=1` | Render the store and portal art into `press/` (`src/dev/press.ts`) |
| `/editor.html` | Level editor: edit a run as JSON, see it drawn, make it fair (pushes drops back and writes the tap plan), watch the plan play, play it in the game, save it to `levels-edit/` |
| `window.__marble` | Test hooks: `tap(node)`, `autoplay()` (plays the level's tap plan), `ff(seconds)` (runs the simulation without waiting for frames), `power(id)`, `startLevel(n)`, `showMachines()`, `drain()` |

## Checks

```bash
node 01-hypercasual/hc09-marble-junction/tools/selftest.ts
```

```bash
node 01-hypercasual/hc09-marble-junction/tools/curve.ts 1 600 23
```

```bash
node 01-hypercasual/hc09-marble-junction/tools/simulate.ts 400
```

```bash
node forge/tools/build-all.ts 01-hypercasual/hc09-marble-junction
```

| Tool | What it does |
|---|---|
| `selftest.ts` | The simulation on tiny runs (switches, flip-flops, turntables, paint gates, cups, Hold, Magnet, Catch Net), and the generator (tap plans sort every marble, every needed flip has the reaction window, intro levels bring their twist, the Daily, determinism) |
| `curve.ts` | Prints switches, cups, marbles, drop interval, speed, the window and the tightest gap, marbles rolling at once, taps, length, D and twists across a range |
| `simulate.ts` | Coins and machine pacing over the real levels for 3 player types |
| `build-packs.ts` | Tutorial (`tutorial`) |

## Levels
| Levels | Source |
|---|---|
| 1 | Hand-made in `tools/build-packs.ts`: one switch pointing the wrong way, two cups, three slow marbles |
| 2–20 | Generated with the tutorial band (2 → 4 cups, 3 → 14 marbles, a 2.6 → 1.8 s window), in `src/data/levels-tutorial.json` |
| 21+ | Generated in the Web Worker on demand (5–25 ms each, seeded by level number and generator `marble-v1`); the next level is prepared while one is played |
| Daily Run | `generateDaily(UTC date)` in the worker |

**How a level is made (`logic/generator.ts`):**
1. **Lay out the run:** a random tree of switches from the hopper down to a row of cups, drawn in order so chutes never cross. Adjacent leaves of one colour share a cup. Wide runs get taller rows so they fill a portrait screen.
2. **Twists:** flip-flops (a third of the switches), a second tree with its own hopper, a paint gate on the way into one cup (with clear marbles in the stream), three-way turntables, and a lift from the bottom-left back up to the hopper.
3. **Marbles:** the band's count, in runs of a colour or mixed, from the band's drop interval.
4. **Route** every marble: the quickest way from its hopper to a cup of its colour (clear marbles via the paint gate; lifts are never needed).
5. **Fairness:** for each switch, every change of way between two marbles must leave at least the band's reaction window (from just after the previous marble passes to just before the next arrives). One human-paced tap at a time (0.32 s apart, earliest deadline first) must fit every window. Where a gap is too short, that marble and every later one drop later, and the check runs again. The result is the level's tap plan.
6. **Replay** the tap plan with the real simulation; every marble must land right. Levels must also need at least one flip per three marbles.
7. **Rate:** D combines marbles, cups, switches per route, interval, speed, the tightest gap, marbles rolling at once and twists.

**Simulation** (`logic/sim.ts`): fixed-step (60 Hz) and deterministic. The game, the fairness replay, the dev autoplay and the selftest all step the same module.

## Status: v1.0 (built 2026-12-10)

**Done:**
- **Rules** (`logic/sim.ts`):
  - a track graph (hopper, switches, joins, lifts, cups) with straight chutes; marbles roll at the level's speed (lifts a little slower)
  - a switch sends a marble the way it points when the marble arrives; flip-flops turn by themselves after each marble; turntables have three ways
  - paint gates colour clear marbles; cups judge right or wrong
  - Hold (the drop clock stops), Magnet and Catch Net
- **Hearts:** 3 per level; a wrong cup costs one. Out of hearts: a rewarded "+1 heart and slow time" (once per level; the level then gives ★ only) or try again.
- **Stars** by hearts lost (★★★ none, ★★ one, ★ two).
- **Real-time loop:** the run steps only while the level is live; it stops under any modal, on the pause button (or Space), when the host pauses, and when the tab is hidden (which opens the pause screen). Levels 1–3 wait for the first tap.
- **Power-ups:**
  - 🐢 Slow-Mo: half speed for 10 s
  - ✋ Hold: the hopper stops for 6 s
  - 🧲 Magnet: tap a rolling marble; caps the level at ★★
  - 🪣 Catch Net: for 15 s, wrong marbles go back to the hopper; caps the level at ★★
  - Running effects show next to the marble count.
- **View** (`view/run.ts`, `view/materials.ts`):
  - a perspective camera looking at a pegboard wall from the front and a little above, with a wooden table under the cups
  - chutes as wooden planks with a rim and a soft shadow on the wall; switches as wooden hubs with a cream lever that snaps over (amber for flip-flops, blue for turntables); cups in their colour; a funnel with a glass tube showing the next 4 marbles; paint pots; a lift column with a moving cab
  - glossy marbles (physical material with clearcoat) that roll; the shop's marble sets change the pattern; colour-blind symbols on marbles and cups (a setting)
  - sparkles on a right cup, a wobble on a wrong one, confetti at the end
- **Input:** tap near a switch (the nearest within 64 px); desktop keys 1–9 (numbered on screen), Space pauses, Q/W/E/R use power-ups.
- **The marble machines:** 6 machines × 8 pieces (`data/machines.ts`), opened by stars (0 / 60 / 150 / 250 / 360 / 480). Every marble sorted powers the current machine; the win screen shows the machine's pieces; a finished machine gives its table theme and opens the next.
- **Shop:** table themes, marble sets (Glass, Cat's-Eye, Pearl, Galaxy) and track trims (Pine, Walnut, Painted, Rainbow). **Daily Run:** streak, calendar, share text.
- **Coach:** level tips, unlock cards, the hand on the switch in levels 1–3, and pointing at each twist on its intro level.
- **App hooks:** `game/app-extras.ts` (7 `marble_*` products and the reminder).
- **Translations:** 10 languages (`data/i18n/`: es, pt, fr, de, it, ru, tr, id, ja), every key and placeholder checked against English.
- **Level editor** (`/editor.html`, `dev/editor.ts`): checks nodes, ways out, colours, hoppers and speed; runs the generator's fairness check (pushing drops back where a flip has too little time) and writes the tap plan; replays it with the simulation; plays the plan in real time in the preview; plays the level in the game or saves it.
- **The machine screen** runs a marble through every built piece, each piece bouncing as it passes.
- **Press art** (`?press=1`): 12 images in `press/` (covers, portrait, square, landscape, the icon, and 3 store screenshots on the Playroom, Garden and Funfair tables), each at the busiest moment of a five-cup run, with marbles rolling and one just landing.
- **Phone app:** Capacitor project in `android/` (`com.quarkade.marblejunction`), icon in `resources/icon.png`. See `APP.md`.
- **Store kit:** `STORE.md` (listing text, name check, assets per platform, product IDs) and `legal/privacy.html` (a template with [bracketed] placeholders).

**Economy** (checked with `simulate.ts` over 400 levels): 21–30 coins a level and about 27 marbles a level. A machine takes about 9–10 levels; machines open around levels 28–47, 56–105, 92–167, 128–242 and 165–325, depending on stars.

**Builds:** all 8 web targets and the app are within budget: 0.71 MB initial (0.74 MB app), 0.26 MB zips (no level packs). No dev hooks in production.

**Checked in the browser** (390 × 760):
- Level 1: the run waits for the first tap, the lever snaps over, the red marble rolls into the red cup; leaving the switch for the blue marble costs a heart (❤️❤️🤍), and the win screen says "All sorted!".
- Level 45 (a paint gate): the plan sorts all 16 marbles, and the 4 clear marbles come out blue.
- Level 61 (a turntable): all 20 sorted.
- Level 91 (a lift): out of hearts with no taps; the ad gives 1 heart and 10 s of Slow-Mo (★ only). Pause freezes the run and Resume continues it.
- Level 150 (a Grand Run) mid-run: the tall layout fills the phone screen.
- The editor: level 45 made fair at a 1.7 s window (tightest gap 1.75 s), its plan played to 16 right, 0 wrong; a switch with a starting way that doesn't exist and a marble dropped from a switch both caught.
- The machine screen with 5 pieces built: the marble rolls through them.
- Japanese on the title screen, the HUD, a level tip and the power-up names (level 25, the two-hopper intro).

**Polish made while finishing v1.0:**
- Switch hubs sit behind the marble path, so a marble no longer disappears behind a switch as it passes (it rolls under the lever).
- The machines map draws unreached machines as solid discs, so the track no longer shows through them.

## Left after v1.0
- **A playtest of the speed and the windows** by real players, on real phones (frame rate with many marbles, and tap accuracy).
- **Portal videos** (CrazyGames asks for 15–20 s clips; this game shows best in motion) and **store screenshots with the real UI**, taken on a phone or emulator.
- **Compile the Android app** in Android Studio (this machine has no JDK or Android SDK).

## Differences from DESIGN.md
- **No level packs:** levels past the tutorial are generated in the worker on demand (a few milliseconds each, deterministic), which keeps the download at 0.66 MB.
- **Paint gates colour only clear marbles.** If they recoloured any marble, sending everything through a gate would make every marble right.
- **Lifts carry marbles back up to the hopper** for another go (a holding loop that buys time), instead of joining two separate parts of the run. No level needs them.
- **Cups have no quota:** the level is won when every marble has landed (with hearts left), so there are no fill rings.
- **No shadow maps:** chutes cast a soft painted shadow on the wall instead, which is cheaper on phones.
