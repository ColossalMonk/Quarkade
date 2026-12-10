# hc09 · Marble Junction — Design

> Status: **Approved** (2026-12-10). **v1.0 built** (2026-12-10): see `BUILD.md`. Build order: **9th**. Effort: **M** (the first real-time game in Quarkade, and the first with a 3D track). Name: **Marble Junction** (catalog title, kept; see Decisions made).
>
> Route: **Open**. CrazyGames first, then Playgama, GameDistribution, GamePix, GameMonetize and YouTube Playables.

**Sources for this design:** a 2026-12-10 search of the track-switch and marble genres:
- **Real-time track switching is a proven loop on trains:** Conduct THIS!, Railway Panic, Choozy: Train Track Switcher (tap junctions to send coloured trains to matching towns; three wrong towns close the railway) and Railsort.
- **Marble colour-sort games are busy in 2026** (Marble Match: Color Sort, Marble Rush!, Marble Jam, Marble Sort Run), but they sort marbles on trays and conveyors, with no switches.
- **Marble-run "ASMR" videos and apps** (Marble Run Ultimate Race ASMR, Marble Run: Race builder) show the appeal of the look and sound.
- **Name:** no game called "Marble Junction" turned up. Close: "Marble Switch" (VIVID Games: rotate a turntable so marbles don't collide), "Marble on Rails", and the many "Marble Run / Rush / Sort" titles.

---

## 1. Concept

**The game in one line:** Glass marbles drop from a hopper and roll down a wooden marble run. Tap the switches as they roll, so every marble lands in the cup of its colour.

**Thumbnail idea:**
- A warm wooden marble run on a playroom table, seen from the front: zig-zag chutes, two wooden switch levers, a row of coloured cups at the bottom.
- Five glossy marbles (red, blue, yellow, green, purple) mid-roll, one dropping into its matching cup with a little sparkle.
- A finger tapping a switch; no text.

**What it should feel like:**
1. **"Clack, clack… plink!"** Marbles click along the wood, switches snap over, and every marble drops into the right cup with a bright note.
2. **Juggling the flow.** Several marbles are on the run at once. Flip a switch for the next one just after the last one passes, and plan a step ahead when colours alternate.
3. **A machine that grows.** Every marble sorted powers up the next piece of a giant marble machine, which you can watch run.

**Trend it rides:**
- **Train track-switch games** (Conduct THIS!, Choozy, Railsort), moved to marbles.
- **Marble-run ASMR** and the 2026 wave of marble colour-sort games.

**How it differs from what already exists:**
- **Marbles, not trains:** a cosy wooden-toy look with satisfying sounds, instead of railways.
- **Real time, but fair:** every level is checked so that a player who flips each switch as soon as the previous marble has passed always has time to react.
- **Track twists:** flip-flop switches, two hoppers, paint gates, three-way turntables and lifts.
- **A meta you can watch:** the giant marble machine runs on its own screen with your marbles.

**Length:** a level takes 40–90 s (6–40 marbles). A session is 6–10 levels (5–10 min). A machine takes about 10 levels.

---

## 2. Art assets

**Visual approach:** a three.js scene with a **perspective camera** looking at the run from the front and slightly above, so the track reads as a flat vertical layout on a phone but has real depth, shadows and shine. Pieces are built from simple meshes (boxes, cylinders, tubes) with procedural wood shaders; no textures beyond small canvas sprites.

| Element | How it's made |
|---|---|
| **Track** | Wooden chutes as extruded U-profiles along each edge's path (tube geometry), with a wood-grain shader and darker rails |
| **Switches** | A round wooden hub with a lever that swings between outlets (a quick spring animation), and a little arrow showing where it points. Flip-flops are painted amber; three-way turntables have three slots |
| **Marbles** | Spheres with a glass shader: colour, inner swirl, a bright specular highlight and a soft shadow on the track. Each colour also has a pattern for colour-blind play |
| **Hopper** | A wooden funnel at the top with the next few marbles waiting in a clear tube (the queue preview) |
| **Cups** | Wooden cups at the bottom, painted in their colour, with a fill ring showing how many more they need |
| **Twists** | Paint gates (a pot of paint over the track), lifts (a little wooden elevator), a second hopper |
| **Backdrop** | A playroom tabletop with a soft blurred wall behind (shader gradient and bokeh), tinted per machine |
| **Particles** | Sparkles and a bounce when a marble lands, a puff and a wobble on a wrong cup, confetti when the level ends |
| **The machine** | Drawn on a canvas (2D, side view) with its pieces animated: a marble rolls through every built piece |

### Asset list
| Asset | Source | Size |
|---|---|---|
| Track, marble, wood, cup and table shaders | Written in GLSL | Code |
| 8 marble colours with colour-blind patterns | `colors.ts` (code) | Code |
| 6 machines × 8 pieces: names, icons, marbles needed | `machines.ts` (text data) | ~4 KB |
| UI kit and icons | forge UI plus Kenney (CC0), recoloured in warm wood, cream and toy red | ~150 KB |
| Font | Baloo 2 (OFL), already in the repo | ~40 KB |
| Sound and music | WebAudio (forge `Synth`, plus a "playroom" `SongSpec` for `Music`) | Code |

**Sound:**
- a soft rolling rumble that follows each marble, and a "clack" at every joint
- a wooden "snap" when a switch flips
- a bright note per marble that lands right (rising with streaks), a dull "bonk" and a buzz for a wrong cup
- a little xylophone run when a cup is full
- a gentle heartbeat when one heart is left

**Music:** forge `Music` with a light playroom song (marimba lead, plucked bass, soft shaker).

**Thumbnails and store art:** `?press=1` renders the hero shot at every portal size.

**Size budget:** about 0.8 MB initial download.

---

## 3. How ads will work

The same forge policy as the other games (`AdBudget`, `interstitialDue`, `buyCard`).

**Interstitial ads:**
- **Shown:** on the level-complete "Next" button.
- **Never shown:**
  - in levels 1–5
  - in the middle of a level (the run is paused under any modal anyway)
  - after a machine is finished
  - right after a rewarded ad
- **How often:** every 3+ levels, at least 90 s apart.
- **App "Remove ads":** turns interstitials off.

**Power-ups (coins or one rewarded ad):**

| Item | Coins | One ad gives | Ad limit |
|---|---|---|---|
| 🐢 Slow-Mo | 100 | 1 | 1 / level |
| ✋ Hold | 150 | 1 | 1 / level |
| 🧲 Magnet | 200 | 1 | 1 / level |
| 🪣 Catch Net | 250 | 1 | 1 / level, 5 / day |

**Other rewarded ads:**

| Placement | What the player gets |
|---|---|
| Out of hearts | +1 heart, and play on (once per level; the level then gives ★ only) |
| Slow time (the catalog's ad) | Offered on the out-of-hearts screen too: play on with +1 heart **and** 10 s of Slow-Mo |
| Pre-level boost | Start a Tricky or Grand Run level with a free Slow-Mo |
| Double coins | 2× the coins on the win screen |
| Daily retry | Once per day |

**Rules and caps:**
- At most 3 rewarded ads per level and 20 per day.
- Rewarded buttons use 🎬, aren't green, and always sit next to a plain button.

**Free allowance:**
- 3 free uses of each power-up when it unlocks.
- 1 random power-up for each finished machine.
- A Catch Net for every 7-day streak.

**Portal SDK events:** gameplay start and stop around each level, each modal and the pause screen. A "happy time" on a no-hearts-lost level, on a streak of 10 right cups, and when a machine is finished. Mute and pause follow the host; **the run always pauses** when the host pauses or the tab is hidden.

---

## 4. Gameplay and progression

### Controls
- **Tap a switch** to flip it. The tap target is a generous circle round each switch (at least 56 px on a phone); a tap goes to the nearest switch.
- **Pause** button in the HUD (the run also pauses under any modal or when the tab is hidden).
- **Desktop:** the mouse works the same way. Number keys 1–9 flip switches 1–9 (numbered on screen on desktop), Space pauses, and Q/W/E/R use power-ups.

### The rules
1. **The run:** a wooden track goes from the **hopper** at the top down to a row of **cups** at the bottom. Chutes split at **switches** and can join again further down.
2. **Marbles** drop from the hopper one after another, in a set order and rhythm, and roll at a steady speed. The next few are shown waiting in the hopper's tube.
3. **A switch sends every marble along the way it points when the marble reaches it.** Tapping flips it; a marble already past the switch isn't affected. Switches can be flipped at any time, also while a marble is on them (it keeps the way it was sent).
4. **Cups** each have a colour and a number of marbles they need. A marble in its colour's cup counts; a full cup still takes more of its colour.
5. **A wrong cup costs a heart** (3 per level). The marble bounces out and is lost.
6. **The level is won** when every marble has been sorted and every cup is full. **Out of hearts:** the level is lost: retry, or watch an ad for +1 heart (once per level).
7. **Every level is fair:** the generator checks that a player who flips each switch any time between the previous marble passing it and the next marble arriving always has at least the band's reaction window (2.5 s at first, down to about 0.9 s).

### Specials (each introduced alone, with a tip and the coach's pointing hand)
| Level | Special | What it does |
|---|---|---|
| 12 | **Flip-flop switches** | Amber switches that flip by themselves after each marble passes. You can still tap them; plan around the automatic flip |
| 25 | **Two hoppers** | Marbles drop from two places, so two streams meet on the run |
| 45 | **Paint gates** | A pot of paint over a chute: any marble rolling through comes out in the paint's colour |
| 61 | **Turntables** | Three-way switches: each tap turns to the next of three ways |
| 91 | **Lifts** | A little wooden elevator carries marbles from a low chute back up to a higher one, so routes can loop round |

### Power-ups
| Power-up | Unlocks | What it does | Problem it solves | Stars |
|---|---|---|---|---|
| 🐢 **Slow-Mo** | Level 8 | Everything rolls at half speed for 10 s | Too much happening at once | None |
| ✋ **Hold** | Level 15 | The hopper stops dropping for 6 s (marbles already rolling keep going) | Marbles bunching up | None |
| 🧲 **Magnet** | Level 25 | Tap any rolling marble: it is lifted straight into its cup | One marble about to go wrong | Caps the level at ★★ |
| 🪣 **Catch Net** | Level 40 | For 15 s, marbles heading into a wrong cup are caught and go back to the hopper instead of costing a heart | A tricky stretch | Caps the level at ★★ |

### Win, stars, coins
- **Stars by hearts:** ★★★ with no heart lost, ★★ with one lost, ★ with two lost.
- The Magnet and the Catch Net cap the level at ★★. Playing on with an ad heart gives ★ only.
- **Coins:** the shared formula (base 6, +3 per star, a difficulty bonus, +25% first try, ×2 Tricky, +100 Grand Run), plus **+1 per 10 marbles in a row** sorted right.

### Progression
- **The giant marble machines (the main goal):**
  - **Six machines**, built one after another: **Playroom Racer, Kitchen Contraption, Garden Gizmo, Clocktower Cascade, Funfair Coaster and Starship Spiral**.
  - Each machine has **8 pieces** (for the Playroom Racer: a block tower lift, a domino ramp, a spiral, a xylophone staircase, a bell, a seesaw, a loop-the-loop and a finish flag).
  - **Every marble sorted powers the current machine.** Each piece needs a number of marbles; the next one starts as soon as one is built, so a machine takes about 10 levels.
  - A finished machine gives a **table theme** and a **marble set**, and opens the next machine. Machines are also gated by total stars (0 / 60 / 150 / 250 / 360 / 480). After all six, **Encore** runs follow (special challenges on finished machines).
  - **The machine screen** shows the machine running: a marble rolls through every built piece, with each piece's sound.
- **Shop** (after level 20):
  - Table themes: from the machines, plus Night Light and Snow Globe for coins
  - Marble sets: Glass, Cat's-Eye, Pearl, Galaxy (colours stay the same; only the pattern changes)
  - Track trims: Pine, Walnut, Painted, Rainbow
- **Daily Run** (after level 20):
  - The same run for everyone each UTC day. Only Slow-Mo, no other power-ups.
  - Streak, a calendar of tiny marbles, share text ("🔮 Daily Run · ★★★ · 🔥 12"), one rewarded retry a day.

### Tutorial (levels 1–20, hand-made)
Teaching uses forge's coach (tips, the hand on the first move, unlock cards). The first levels are slow, and the run waits for the first tap.

| Level | Teaches |
|---|---|
| 1 | One switch, two cups, three slow marbles: "Tap the switch to send each marble to its colour" (the hand shows the tap) |
| 2 | Flip after a marble passes: the next one is a different colour |
| 3 | Hearts: a wrong cup costs one |
| 4 | Two switches, three cups |
| 5 | The hopper's tube shows which marbles come next |
| 6 | Stars: "no hearts lost for ★★★" |
| 7 | The machine: "every marble sorted powers your machine" (top right) |
| 8 | Slow-Mo unlocks |
| 9–11 | Faster marbles, a join where two chutes meet |
| 12 | Flip-flop switches |
| 13–14 | Practice |
| 15 | Hold unlocks |
| 16–19 | Practice, four cups |
| 20 | First machine piece; shop and Daily open |

---

## 5. Infinite levels and level progression

### What makes up a level
```
Level = {
  track:   nodes (hopper, switch 2-way / flip-flop / turntable, join, paint gate, lift, cup)
           and edges with their path and length
  cups:    colour and marbles needed
  marbles: per hopper, the colour and drop time of each marble
  speed:   rolling speed (track units per second)
  window:  the reaction window the level was checked against
  D, tag
}
```

### Generator (fair by construction)
1. **Lay out the track** on a lattice of lanes (columns) and rows: a tree of switches from the hopper down to the cups, plus the band's joins (two chutes meeting), so it stays planar and readable on a portrait screen. Twists are placed on chosen edges (paint gates, lifts) or switches (flip-flops, turntables).
2. **Route every cup:** compute, for each cup, the switch settings that lead to it (with paint gates, the colour a marble has on arrival).
3. **Write the marble sequence** for the band's count, colours and rhythm (runs of a colour, alternations, mixes), and drop times from the band's interval.
4. **Check fairness with the real simulation:** for every switch, list the marbles that will pass it, in order, with their arrival times and the setting each needs. Between two marbles that need different settings, the gap must be at least the band's reaction window (flip-flops and turntables count their automatic flips and extra taps). If a gap is too short, push the later drop back (or swap marbles) and check again.
5. **Replay** with an "ideal player" who flips each switch the moment the previous marble has passed, and reject the level unless every marble lands right.
6. **Rate:** D combines marbles, cups, switch depth, interval, speed, the tightest reaction gaps, how many marbles are on the run at once, and twists.

**Simulation:** fixed-step (60 Hz) and deterministic: every marble moves a fixed distance per step along its edge, so the game, the generator and the checks agree exactly. The same simulation runs the replay of the "ideal player" and powers the selftest.

### How difficulty increases over time
**Seven levers:**

| # | Lever | Range | What the player feels |
|---|---|---|---|
| 1 | Marbles | 6 → 40 | A longer run |
| 2 | Cups / colours | 2 → 6 | More routes to remember |
| 3 | Switch depth | 1 → 4 switches on the way to a cup | More taps per marble |
| 4 | Drop interval | 3.5 s → 1.1 s | Marbles closer together |
| 5 | Speed | slow → brisk | Less time per switch |
| 6 | **Reaction window** | 2.5 s → 0.9 s | Quicker decisions |
| 7 | Specials | Flip-flops, two hoppers, paint gates, turntables, lifts | Variety and planning |

**Difficulty score:**
```
D = 0.15·marbles + 0.8·cups + 1.2·depth + 2·(3.5 − interval) + 1.5·speed + 3·(2.5 − window) + 0.4·onTrack + 1.0·specials
```

**Target curve:** `D_target(n) = 3 + 14·(1 − e^(−n/180))`. It rises fast early and flattens around level 400. The generator picks a percentile of rated candidates.

**Rhythms:**
- **Machine chapters** of about 10 levels: easy to start, ending on a "Grand Opening" Tricky.
- Every 5th level is a Breather, every 10th a Tricky (×2 coins), and every 50th after 150 a **Grand Run** (a tall run with many cups).

**Timeline:**

| Levels | Marbles | Cups | Interval | Window | New |
|---|---|---|---|---|---|
| 1–20 | 3–14 | 2–4 | 3.5 → 2.4 s | 2.5 → 1.8 s | Slow-Mo (8), flip-flops (12), Hold (15) |
| 21–44 | 12–20 | 3–4 | 2.4 → 2.0 s | 1.8 → 1.5 s | two hoppers (25), Magnet (25), Catch Net (40) |
| 45–89 | 16–26 | 4–5 | 2.0 → 1.7 s | 1.5 → 1.3 s | paint gates (45), turntables (61) |
| 90–200 | 20–32 | 4–6 | 1.7 → 1.4 s | 1.3 → 1.1 s | lifts (91), Grand Runs (150) |
| 201–400 | 24–40 | 5–6 | 1.4 → 1.1 s | 1.1 → 0.9 s | everything mixed |
| 400+ | 20–40 | 4–6 | 1.6 → 1.1 s | 1.2 → 0.9 s | **plateau:** variety, not extra difficulty |

**Adjusting difficulty when a player struggles** (as in the other games):
- A free Slow-Mo after 2 restarts (after 1 for struggling players).
- An easier version after 3: the same run at 80% speed (★ only).
- The pre-level boost before Tricky levels.

**Daily seed:** `generateDaily(UTC date)`: a mid-curve run (about D 10) with one twist, the same for everyone.

---

## 6. As a mobile app

The same Capacitor shell as the other games (forge `app` driver and `app-extras`).

| Area | Plan |
|---|---|
| **Wrapper** | Capacitor 8 with AdMob, Google's consent form, Apple's tracking prompt, Preferences saves (tamper-checked) and Haptics |
| **Orientation** | Portrait. The hopper at the top, the cups at the bottom, the run filling the screen in between |
| **Touch** | Large tap circles round switches; a tap goes to the nearest switch; no drag needed. The run pauses when the app goes to the background |
| **Haptics** | A crisp tick on each flip, a light tap per right cup, a double pulse when a cup fills, and a heavy bump on a wrong cup |
| **Performance** | Instanced track pieces and marbles (at most ~12 rolling at once), one shadow pass. 60 fps on a 2021 mid-range Android; a lower-detail mode drops shadows if the frame rate falls |
| **In-app purchases** | Remove ads, coin packs, power-up bundle, starter pack, all cosmetics (`marble_*` IDs) |
| **Notifications** | Opt-in Daily Run reminder |
| **Store listing** | Keywords: marble run, marble, switch, track, color sort, train switch, puzzle, relaxing, satisfying. Screenshots: a busy run, a marble landing, a giant machine, the cups filling |
| **Compliance** | Rated Everyone, target audience 13+, privacy policy from the template |

---

## Build notes

### Reuse
- **forge:** everything the first eight games used: drivers, the tamper-checked `SaveSlot`, Synth/Music, i18n, tweens, the UI shell, `AdBudget`, buy card, shop, Daily, settings, coach, app extras and `build-all`.
- **From the earlier games:**
  - Koi Out's hearts and out-of-hearts flow
  - Aisle Nine's perspective 3D camera and lighting set-up
  - Untwine's and Harbor Hustle's progress meta (places and towns → machines and pieces), editor, press and store-kit shells
  - the pack loader, worker and press composer
- **New for this game:**
  - a fixed-step real-time simulation, pausing, and a game loop that keeps running between taps
  - the track graph, its lattice layout and the fairness checker
  - extruded wooden track meshes, glass marbles and the machine screen

### Key implementation decisions
- **The simulation is pure data and deterministic:** marbles hold an edge and a distance; each 1/60 s step moves them along, resolves switches, joins, paint gates and lifts, and returns events (flip, pass, land, wrong). The view interpolates between steps for smooth drawing, and the generator, the "ideal player" replay and the selftest all use the same module.
- **Fairness is measured, not guessed:** reaction gaps come from the simulation's own arrival times, so changing speed or layout can never make a level unfair without the checker noticing.
- **Every marble colour has a pattern** (stripe, dots, ring, star…) for colour-blind play, switchable in settings, and the cups show the same pattern.
- **Undo doesn't exist** in a real-time game; Restart is always one tap away, and the first levels wait for the first tap before marbles start rolling.

### Decisions made (2026-12-10)
- **Core mode: real-time rolling,** marbles drop in a steady stream and keep rolling (not plan-then-release, and not turn-based drops).
- **Fail rule: hearts.** 3 per level; a wrong cup costs one; out of hearts loses the level, with a rewarded +1 heart (once per level). Stars by hearts.
- **Look: a wooden toy marble run** with glass marbles, in low-poly 3D seen from the front.
- **Meta: build giant marble machines,** 6 machines × 8 pieces powered by the marbles you sort (§4 Progression).
- **Name: Marble Junction** (kept from the catalog).
  - **Name check (2026-12-10):** no game called "Marble Junction" turned up.
  - **Close:** "Marble Switch" (VIVID Games), "Marble on Rails", and many "Marble Run / Rush / Sort" titles.
  - On app stores, use a subtitle such as "Marble Junction: Track Switch Puzzle".
  - Check again before release.

### Open questions
- **Restart vs. undo in real time:** v0.1 has no undo (Restart only). If playtests show frustration late in long levels, a "rewind 5 seconds" power-up could replace Hold.
