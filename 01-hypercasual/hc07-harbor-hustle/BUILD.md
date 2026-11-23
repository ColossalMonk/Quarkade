# hc07 · Harbor Hustle — Build notes

## Run it
The preview entry is `harbor-hustle` in `D:\personal-dev\.claude\launch.json` (port 5202). From `Quarkade/`:

```bash
node node_modules/vite/bin/vite.js 01-hypercasual/hc07-harbor-hustle --port 5202
```

**Dev-only switches** (stripped from production builds):

| Switch | Effect |
|---|---|
| `?fresh=1` | Wipe the save (on every load, so progress doesn't stick while it's in the URL) |
| `?level=N`, `?coins=N` | Jump ahead |
| `?gen=1` | Generate every level live |
| `?def=…` | Play a level passed in as encoded JSON |
| `?press=1` | Render the store and portal art into `press/` (`src/dev/press.ts`) |
| `/editor.html` | Level editor: edit a harbour as JSON, see it drawn, step through the stored plan, check and rate it, play it, save it to `levels-edit/` |
| `window.__harbor` | Test hooks: `cast(move)`, `solve()`, `power(id)`, `crane(id)`, `undo()`, `startLevel(n)`, `showChart()`, `drain()` |

## Checks

```bash
node 01-hypercasual/hc07-harbor-hustle/tools/selftest.ts
```

```bash
node 01-hypercasual/hc07-harbor-hustle/tools/curve.ts 1 600 23
```

```bash
node 01-hypercasual/hc07-harbor-hustle/tools/simulate.ts 400
```

```bash
node forge/tools/build-all.ts 01-hypercasual/hc07-harbor-hustle
```

| Tool | What it does |
|---|---|
| `selftest.ts` | Rules on tiny harbours (casting from the open end, boarding, departures, the jam, an extra berth, families, double piers, chains, tug pairs, the Crane and the Megaphone), the solver and its trap count, and the generator (stored plans clear the harbour, intro levels bring their twist, the Daily, determinism) |
| `curve.ts` | Prints piers, ferries, colours, berths, pier depth, passengers, queue mixing, traps, whether a greedy player jams, D and twists across a range |
| `simulate.ts` | Coins and town pacing over the real levels for 3 player types |
| `build-packs.ts` | Tutorial (`tutorial`) and packs (`packs 1 <index>`; run the six as parallel jobs) |

## Levels
| Levels | Source |
|---|---|
| 1–3 | Hand-made in `tools/build-packs.ts`: one pier and two ferries; boarding and sailing away; two piers with only the open end free |
| 4–20 | Generated with the tutorial band (4 berths from level 4, 3 from 16; mystery ferries at 12) |
| 21–3020 | `public/packs/pack-0..5.json` (generator `harbor-v1`), every stored plan replayed before writing. The queue is packed as one hex character per passenger |
| 3021+ | Generated in the Web Worker |
| Daily Regatta | `generateDaily(UTC date)` in the worker |

**How a level is made (solvable by construction, `logic/generator.ts`):**
1. **Piers:** ferries in the band's colours (each colour at least once) and sizes (3 or 6 seats), spread over the piers; some piers are double.
2. **Play a plan forward** to build the passenger queue:
   - when a berth is free (and, with the band's "mixing", even while other ferries are docked), cast off a random pier end
   - otherwise add a passenger (or a family) for one of the docked ferries, using the real boarding rule (lowest berth of that colour first); a full ferry sails away
3. **Twists that agree with the plan:**
   - mystery covers anywhere but the open ends at the start
   - a chained ferry's padlock is the colour of a ferry that sails away before it casts off
   - tug pairs on two back-to-back casts from the same pier end with two berths free (merged into one move)
4. **Replay the plan with the real rules** and reject the level if it doesn't clear the harbour.
5. **Rate:** the solver checks every legal first move and counts the traps (moves that lead to a jam); a greedy player who always casts the ferry the front passenger wants is tried too. D combines ferries, colours, berths, pier depth, queue mixing, traps, the greedy result and twists.

**Solver** (`logic/solver.ts`): depth-first search over cast-offs with a memo of dead states (pier ends, berths with their seats, queue position). It powers the Compass and Hint (which prefer the level's own plan) and the trap count.

## Status: v1.0 (built 2026-11-23)

**Done:**
- **Rules** (`logic/rules.ts`):
  - pier rows with open ends (double piers open at both)
  - berths and automatic boarding: the front passenger takes the lowest berth of their colour with room
  - full ferries sail away; families need two seats
  - chained ferries free once a ferry of the padlock's colour has sailed away full
  - tug pairs leave together and need two berths
  - jams, extra berths, the Crane and the Megaphone
- **The jam:** when nothing can cast off and nobody at the front can board.
  - The jam screen offers a rewarded extra berth (once per level, outside the normal ad cap), undo of the last ferry, or try again.
  - An extra berth from the jam caps the level at ★★.
- **Power-ups:**
  - 🧭 Compass: points at the pier to tap next
  - ⚓ Extra Berth: doesn't cap the stars
  - 🏗️ Crane: tap any moored ferry; caps the level at ★★
  - 📣 Megaphone: up to 3 matching passengers come to the front; caps the level at ★★
  - Bought with coins or a rewarded ad.
- **Stars:** by undos (★★★ none, ★★ up to 3).
- **View** (`view/harbor.ts`, `view/materials.ts`):
  - Koi Out's water shader, recoloured per harbour; wooden pier boardwalks; berth slips with numbers and bollards
  - ferries as a shader (coloured deck, white cabin with windows, funnel, seats that fill as passengers board), with tarpaulin for mystery ferries, padlock badges, tug ropes and colour-blind symbols (a setting)
  - shop paints drawn on the deck (stripes, dots, varnished wood; the ferry keeps its colour), and the shop's wake left behind a ferry as it sails away
  - passengers as little people in their colour, queuing in two rows on the quay with a "+N" for the rest
  - casting off sails along the lane, up the channel and into a berth (double piers reverse out of the back and round the outside); the pier closes up; passengers walk aboard one by one; full ferries sail away with a wake
- **Input:** tap a pier (the lower half of a double pier for its back end); keys 1–9 cast off from piers 1–9, Z undoes and Q/W/E/R use power-ups.
- **The sea chart and towns:**
  - 6 islands × 8 buildings (`data/islands.ts`), opened by stars (0 / 60 / 150 / 250 / 360 / 480).
  - Every passenger is a visitor; buildings go up one after another, and the win screen shows the town skyline growing.
  - A finished town opens the next ferry route on the chart and gives the island's harbour theme.
- **Shop:** harbour themes, ferry paints and wakes. **Daily Regatta:** streak, calendar, share text.
- **Coach:** level tips, unlock cards, the hand on level 1 (the pier from the level's own plan) and on each twist's intro level. How to play is in Settings and on the title screen.
- **App hooks:** `game/app-extras.ts` (7 `harbor_*` products and the reminder).
- **Translations:** 10 languages (`data/i18n/`: es, pt, fr, de, it, ru, tr, id, ja), every key and placeholder checked against English.
- **Level editor** (`/editor.html`, `dev/editor.ts`): checks seats against passengers per colour, tug pairs and padlock colours; replays the stored plan; runs the solver, the trap count and a greedy player; plays the level in the game or saves it.
- **Press art** (`?press=1`): 12 images in `press/` (covers, portrait, square, landscape, the icon close-up, and 3 store screenshots in the Fisher's Cove, Festival Pier and Sunset Isle themes), each with ferries filling at the berths and one casting off up the channel.
- **Phone app:** Capacitor project in `android/` (`com.quarkade.harborhustle`), icon in `resources/icon.png`. See `APP.md`.
- **Store kit:** `STORE.md` (listing text, name check, assets per platform, product IDs) and `legal/privacy.html` (a template with [bracketed] placeholders).

**Economy** (checked with `simulate.ts` over 400 levels): 21–28 coins a level. A town takes about 10 levels; islands open around levels 21–40, 52–94, 86–154, 129–223 and 163–288, depending on stars.

**Builds:** all 8 web targets and the app are within budget: 0.70 MB initial (0.73 MB app), 0.53 MB zips. No dev hooks in production.

**Checked in the browser** (390 × 760):
- A level played through its plan to "Smooth sailing!", with the first building on the town skyline.
- Casting off, boarding, a full ferry sailing away, and the queue moving up.
- Level 61 with a double pier played to the win (including a cast from the back end).
- Level 300 (a Regatta: 6 piers, 29 ferries, 100 passengers with 26 families) loads from the shipped pack and plays to the win.
- The Crane lifting a buried ferry, the Megaphone, a deliberate jam with its screen, and Undo clearing the jam (stars down to ★★).
- The sea chart and town screen.
- The editor: level 45 checked (stored plan clears, 0% traps), stepped through its plan to CLEAR, a broken seat count caught, and the level played in the game through `?def=`.
- The three paints and a ✨ wake on a departing ferry.
- German on the title screen and in a level tip.

**Polish made while finishing v1.0:**
- A mystery ferry kept its tarpaulin once it left the pier (docked and sailing away). It now stays uncovered once it has cast off.

## Left after v1.0
- **A playtest of the difficulty and the economy** by real players (`simulate.ts` has a first pass).
- **Portal videos** (CrazyGames asks for 15–20 s clips) and **store screenshots with the real UI**, taken on a phone or emulator.
- **Compile the Android app** in Android Studio (this machine has no JDK or Android SDK).

## Differences from DESIGN.md
- **Ferries keep their colour in every paint:** paints change the deck pattern only, so colours stay easy to read.
- **Extra Berth bought from the power-up bar doesn't cap the stars**; only the one from the jam ad (and the Crane and Megaphone) do.
- **Families** are drawn as two people side by side in the queue.
