# hc08 · Untwine — Design

> Status: **Approved** (2026-12-09). **v1.0 built** (2026-12-09): see `BUILD.md`. Build order: **8th**. Effort: **M** (the catalog said S; the hole board, the backwards generator and the light-string shader make it M). Name: **Untwine** (catalog title, kept; see Decisions made).
>
> Route: **Open**. CrazyGames first, then Playgama, GameDistribution, GamePix, GameMonetize and YouTube Playables.

**Sources for this design:** a 2026-12-09 search of the untangle genre:
- **Two families of untangle games:**
  - **Free drag ("planarity"):** John Tantalo's Planarity and Simon Tatham's Untangle. You drag points anywhere until no lines cross.
  - **Pegboard ropes:** Tangle Master 3D, Twisted Tangle (Rollic, on CrazyGames since April 2025), Tangle Rope 3D and Tangled Line 3D. Rope ends sit on pins in holes, and moves are limited.
- **The rope genre is still growing:** Rope Escape Master launched on 11 December 2025 and passed 2 million downloads that month (Global Games Forum's December 2025 report).
- **Light-string versions are rare:** only a Christmas code template ("Untangle: Christmas Lights" on CodeCanyon) and Twisted Lights (match wires to sockets) turned up.
- **Name:** no game called "Untwine" turned up. Close: "UnTwist" (a small itch.io prototype), "Untangle", "Tangled".

---

## 1. Concept

**The game in one line:** Strings of festival lights hang tangled between brass hooks on a board of holes. Move the hooks, one hole at a time, until a string crosses nothing. Then it lights up and floats into the night sky.

**Thumbnail idea:**
- A deep blue night. A wooden trellis board full of little brass hooks, with five or six light strings (red, gold, teal, pink, violet) criss-crossing in a knot.
- One gold string at the top is lit up bright, glowing and drifting upwards with sparkles.
- A finger drags a hook towards an empty hole; no text.

**What it should feel like:**
1. **"Click… and it lights up!"** A string comes free, every bulb switches on in a ripple, it hums, and it floats away. Freeing one often frees the next ones in a little cascade.
2. **Seeing the knot.** Few empty holes and a move limit mean each move should count: work out which hook to move so the most strings come free.
3. **A festival town lighting up.** Every string you free goes up on the town's streets, squares and bridges for the festival, until the whole place glows.

**Trend it rides:**
- **Rope and tangle puzzles** (Tangle Master 3D, Twisted Tangle, Rope Escape Master).
- **Cosy decorating metas,** and glowing "night lights" looks that make strong thumbnails.

**How it differs from what already exists:**
- **A flat, readable board** instead of 3D ropes: crossings are clear at a glance on a phone, and the rule is exact (straight strings between hooks).
- **Strings leave as soon as they're clear,** which frees their holes. Every level is a chain of small wins, with cascades.
- **Festival lights, not ropes:** the payoff is light, colour and a town that glows.
- **Twists:** garlands with a middle hook, nailed hooks, lamp posts, shared hooks and padlocked hooks.

**Length:** a level takes 30–90 s (3–14 strings, 2–14 moves). A session is 6–10 levels (5–10 min). A place in the town takes about 10 levels.

---

## 2. Art assets

**Visual approach:** a 2D orthographic three.js scene seen from the front, as in the other Quarkade games. Everything is drawn with shaders on quads; no textures except small canvas-drawn sprites.

| Element | How it's made |
|---|---|
| **Board** | A dark painted wooden trellis (shader: planks, grain, a soft vignette) with a grid of holes: small dark rings, a little brighter when empty and a drag is in progress |
| **Hooks** | Brass hooks drawn as sprites with a highlight. Nailed hooks have a nail head; padlocked hooks have a little coloured padlock; shared hooks are a bigger ring |
| **Light strings** | One quad per segment: a dark cord with coloured glass bulbs spaced along it. Tangled strings glow dimly; a cleared string switches on bulb by bulb (additive glow), then floats up and fades |
| **Crossings** | Each crossing point shows a small soft red spark, so the player sees exactly what is still tangled |
| **Lamp posts** | An old street lamp seen from the front, standing in a hole; any string touching its lamp is tangled |
| **Backdrop** | A night-sky gradient with blurred bokeh lights and stars (shader), tinted per place |
| **Particles** | Sparkles when a string lights up, a firefly trail as it floats away, confetti when the board is clear |
| **Town scenes** | Drawn on a canvas, as Harbor Hustle's towns: each place as a night skyline with its 8 decorations lit or dark |

### Asset list
| Asset | Source | Size |
|---|---|---|
| Board, string, glow and sky shaders | Written in GLSL | Code |
| 8 string colours with colour-blind symbols | `colors.ts` (code) | Code |
| 6 places × 8 decorations: names, icons, strings needed | `places.ts` (text data) | ~4 KB |
| UI kit and icons | forge UI plus Kenney (CC0), recoloured in night blue, warm gold and berry | ~150 KB |
| Font | Baloo 2 (OFL), already in the repo | ~40 KB |
| Sound and music | WebAudio (forge `Synth`, plus a "festival night" `SongSpec` for `Music`) | Code |

**Sound:**
- a soft wooden "tock" when a hook drops into a hole, a light click when a drag starts
- a bright glassy chime run as a string lights up (pitch rising through a cascade)
- a gentle whoosh as it floats away
- a muffled "thup" when the moves run out
- crickets and distant festival murmur in the background

**Music:** forge `Music` with a warm festival-night song (music-box lead, soft pads, brushed shaker).

**Thumbnails and store art:** `?press=1` renders the hero shot at every portal size.

**Size budget:** about 0.7 MB initial download.

---

## 3. How ads will work

The same forge policy as the other games (`AdBudget`, `interstitialDue`, `buyCard`).

**Interstitial ads:**
- **Shown:** on the level-complete "Next" button.
- **Never shown:**
  - in levels 1–5
  - in the middle of a level
  - after a place is finished
  - right after a rewarded ad
- **How often:** every 3+ levels, at least 90 s apart.
- **App "Remove ads":** turns interstitials off.

**Power-ups (coins or one rewarded ad):**

| Item | Coins | One ad gives | Ad limit |
|---|---|---|---|
| ✨ Spark | 100 | 1 | 1 / level |
| ➕ Extra Moves | 150 | 1 | 1 / level |
| ✂️ Scissors | 200 | 1 | 1 / level |
| 🔁 Swap | 250 | 1 | 1 / level, 5 / day |

**Other rewarded ads:**

| Placement | What the player gets |
|---|---|
| Out of moves (the catalog's "a hint that moves one peg" became the Spark) | +5 moves, and play on (once per level) |
| Pre-level boost | Start a Tricky or Grand Illumination level with +3 moves |
| Double coins | 2× the coins on the win screen |
| Daily retry | Once per day |

**Rules and caps:**
- At most 3 rewarded ads per level and 20 per day.
- Rewarded buttons use 🎬, aren't green, and always sit next to a plain button.

**Free allowance:**
- Undo is free and gives the move back, but it affects stars (see §4).
- 3 free uses of each power-up when it unlocks.
- 1 random power-up for each finished place.
- A Swap for every 7-day streak.

**Portal SDK events:** gameplay start and stop around each level and each modal. A "happy time" on a no-undo level, on a cascade of 3+ strings, and when a place is finished. Mute and pause follow the host.

---

## 4. Gameplay and progression

### Controls
- **Drag a hook** to any empty hole and let go. That's one move. Letting go anywhere else puts the hook back, free.
- **Tap a hook, then tap an empty hole** does the same (for players who find dragging hard).
- **Desktop:** the mouse works the same way. Z undoes, and Q/W/E/R use power-ups.

### The rules
1. **The board:** a grid of holes (3 × 4 up to 6 × 8; some boards have holes missing for a shape). Each hook sits in one hole.
2. **Strings:** each light string runs **straight** from one hook to the next (2 hooks, or 3 for a garland). Strings are pulled taut, so what you see is exactly what counts.
3. **Tangled:** a string is tangled if any part of it **crosses or touches another string**, or passes over another string's hook or a lamp post. Strings may meet at a shared hook; that doesn't count.
4. **Clear strings light up:** after every move, every string that is no longer tangled lights up and floats away, and its hooks leave the board, freeing their holes. That can untangle others, which light up too (a cascade).
5. **The level is won** when every string has lit up.
6. **Moves:** each board has a **move limit** (shown as "Moves 7"). Out of moves with strings left: the level is lost. Retry, undo, or watch an ad for +5 moves (once per level).
7. **Undo** takes back the last move and gives the move back (a string that lit up comes back down). Every level has a solution within its moves, which the generator guarantees.

Positions are whole grid points and the crossing test uses exact integer maths, so there are never any "almost touching" surprises.

### Specials (each introduced alone, with a tip and the coach's pointing hand)
| Level | Special | What it does |
|---|---|---|
| 12 | **Garlands** | A string with a middle hook: two straight runs that must both be clear |
| 25 | **Nailed hooks** | A hook nailed in place: it can't move, so plan around it |
| 45 | **Lamp posts** | A street lamp standing in a hole. Any string touching its lamp is tangled |
| 61 | **Shared hooks** | One big hook holding the ends of two strings: move it and both move. It stays until both have lit up |
| 91 | **Padlocked hooks** | A hook with a coloured padlock can't move until a string of that colour has lit up |

### Power-ups
| Power-up | Unlocks | What it does | Problem it solves | Stars |
|---|---|---|---|---|
| ✨ **Spark** | Level 8 | Shows the next move (the hook glows, a dotted line to its hole), from a plan that still works from here | "Which one now?" | None |
| ➕ **Extra Moves** | Level 15 | +3 moves for this level | Running low | None |
| ✂️ **Scissors** | Level 25 | Tap any string: it lights up and floats away | One string tangled with everything | Caps the level at ★★ |
| 🔁 **Swap** | Level 40 | Pick two hooks: they swap holes in a single move (nailed and padlocked hooks excepted) | Two hooks each in the other's way | Caps the level at ★★ |

### Win, stars, coins
- **Stars by undos:** ★★★ with no undo, ★★ with up to 3, ★ for finishing.
- The +5 moves from the out-of-moves ad caps the level at ★★, and so do Scissors and Swap.
- **Coins:** the shared formula (base 6, +3 per star, a difficulty bonus, +25% first try, ×2 Tricky, +100 Grand Illumination), plus **+2 per string in a cascade beyond the first**.

### Progression
- **The festival town (the main goal):**
  - **Six places**, lit one after another: **Lantern Lane, Market Square, Canal Bridge, Riverside Park, Castle Walls and Hilltop Fair**.
  - Each place has **8 decorations** (for Lantern Lane: shop-front lights, café lanterns, the archway, the plane tree, bunting, window stars, the fountain and the big star).
  - **Every string you light goes up in the current place.** Each decoration needs a number of strings; the next one starts as soon as one is lit, so a place takes about 10 levels.
  - A finished place gives a **night theme** for the board (sky tint, trellis wood) and a **bulb style**, and opens the next place.
  - Places open in order, gated by total stars (0 / 60 / 150 / 250 / 360 / 480). After all six, **Encore** nights follow (special festivals in finished places).
  - The town map is its own screen; the current place's skyline glows in the HUD as it lights up.
- **Shop** (after level 20):
  - Night themes: from the places, plus Snowy Night and Neon City for coins
  - Bulb styles: Classic, Stars, Lanterns, Hearts
  - Float-away trails: Fireflies, Sparkles, Confetti, Snowflakes
- **Daily Glow** (after level 20):
  - The same board for everyone each UTC day. Only the Spark, no other power-ups.
  - Streak, a calendar of tiny bulbs, share text ("✨ Daily Glow · ★★★ · 🔥 12"), one rewarded retry a day.

### Tutorial (levels 1–20, hand-made)
Teaching uses forge's coach (tips, the hand on the first move, unlock cards).

| Level | Teaches |
|---|---|
| 1 | Two strings crossing, three empty holes: "Drag a hook to an empty hole" (the hand shows the drag) |
| 2 | A string with nothing crossing it lights up and floats away |
| 3 | The move counter: "Moves 3" |
| 4 | Freeing one string frees another: the cascade |
| 5 | Undo |
| 6 | Stars: "solve it without undo for ★★★" |
| 7 | The town: "every string you light goes up in Lantern Lane" |
| 8 | Spark unlocks |
| 9–11 | Bigger boards, fewer empty holes |
| 12 | Garlands |
| 13–14 | Practice |
| 15 | Extra Moves unlocks |
| 16–19 | Practice; tap-to-move mentioned in a tip |
| 20 | First decoration done; shop and Daily open |

---

## 5. Infinite levels and level progression

### What makes up a level
```
Level = {
  w, h, holes: the grid and any missing holes
  hooks:   hole, nailed?, padlock colour?
  strings: colour, hook list (2, or 3 for a garland); a hook in two strings is a shared hook
  posts:   lamp-post holes
  moves:   the move limit (par + slack)
  sol:     a move list (hook → hole) that lights every string (kept for Spark, Hint and checks)
  D, tag
}
```

### Generator (solvable by construction: built backwards, checked forwards)
1. **Start from the end:** an empty board of the band's size and shape (lamp posts placed first).
2. **Step backwards** until the band's string count and par are reached. Each step:
   - add 1–3 new strings (sometimes 0) that will be the ones lighting up, with hooks in free holes, and
   - pick one hook (a new or an existing one) and move it **backwards** to another free hole,
   - so that, played forwards, that one move frees exactly the new strings (and any cascade) and leaves every older string still tangled.
   - Each step is checked by playing it forwards with the real rules, and retried if it doesn't match.
3. **Twists that agree with the plan:**
   - garlands are added as 3-hook strings
   - nailed hooks are hooks the plan never moves
   - padlocks go on hooks the plan first moves after a string of the padlock's colour has lit up
   - shared hooks join a new string's end to an existing hook
4. **The start must be fully tangled:** no string may be clear before the first move.
5. **Replay the plan** from the start with the real rules and reject the level if it doesn't light every string.
6. **Move limit** = par + the band's slack (+4 in the tutorial, down to +1 on Tricky levels).
7. **Rate:** a beam solver checks how often the obvious move (the one that frees the most strings right now) leads to a dead end within the limit (traps), and whether a "greedy" player who always makes that move can finish.

**Solver:** a beam search over moves (hook × empty hole), scored by how many crossings are left and how many strings would light up. Boards are small, so it runs fast in a worker. It powers the Spark (which prefers the level's own plan while the player is still on it) and the difficulty rating.

### How difficulty increases over time
**Seven levers:**

| # | Lever | Range | What the player feels |
|---|---|---|---|
| 1 | Strings | 2 → 14 | More to untangle |
| 2 | Board size | 3 × 4 → 6 × 8 | More places to look |
| 3 | Empty holes | 4 → 1 | Less room to move |
| 4 | Par | 1 → 12 moves | Longer plans |
| 5 | **Slack** | +4 → +1 moves | Fewer spare moves |
| 6 | **Traps** | Few → many obvious moves that lead nowhere | Real planning |
| 7 | Specials | Garlands, nailed hooks, lamp posts, shared hooks, padlocks | Variety and constraints |

**Difficulty score:**
```
D = 0.4·strings + 0.15·holes + 1.5·(4 − empty) + 0.5·par + 1.5·(4 − slack) + 3·trapRate + 1.0·specials
```

**Target curve:** `D_target(n) = 3 + 14·(1 − e^(−n/180))`. It rises fast early and flattens around level 400. The generator picks a percentile of rated candidates.

**Rhythms:**
- **Place chapters** of about 10 levels: easy to start, ending on a "Switch-On" Tricky.
- Every 5th level is a Breather, every 10th a Tricky (×2 coins), and every 50th after 150 a **Grand Illumination** (a big board with many strings).

**Timeline:**

| Levels | Strings | Board | Empty holes | Slack | New |
|---|---|---|---|---|---|
| 1–20 | 2–5 | 3 × 4 → 4 × 5 | 4–2 | +4 → +3 | Spark (8), garlands (12), Extra Moves (15) |
| 21–44 | 4–7 | 4 × 5 → 4 × 6 | 3–2 | +3 | nailed hooks (25), Scissors (25), Swap (40) |
| 45–89 | 6–9 | 5 × 6 | 2 | +2 | lamp posts (45), shared hooks (61) |
| 90–200 | 7–11 | 5 × 7 → 6 × 7 | 2–1 | +2 | padlocks (91), Grand Illuminations (150) |
| 201–400 | 8–14 | 6 × 8 | 1–2 | +1 → +2 | everything mixed |
| 400+ | 6–14 | 5 × 6 → 6 × 8 | 1–2 | +1 → +2 | **plateau:** variety, not extra difficulty |

**Adjusting difficulty when a player struggles** (as in the other games):
- A free Spark after 2 restarts (after 1 for struggling players).
- An easier version after 3: the same board with +3 moves (★ only).
- The pre-level boost before Tricky levels.

**Daily seed:** `generateDaily(UTC date)`: a mid-curve board (about D 10) with one twist, the same for everyone.

---

## 6. As a mobile app

The same Capacitor shell as the other games (forge `app` driver and `app-extras`).

| Area | Plan |
|---|---|
| **Wrapper** | Capacitor 8 with AdMob, Google's consent form, Apple's tracking prompt, Preferences saves (tamper-checked) and Haptics |
| **Orientation** | Portrait. The board fills the middle; moves and the place's skyline sit at the top, power-ups at the bottom |
| **Touch** | Hooks have a touch target of at least 44 px; the dragged hook lifts above the finger so it isn't hidden, and the hole under it highlights. Tap-to-move as an alternative |
| **Haptics** | A soft tick when a hook drops in, a ripple of light taps as a string lights up, a double pulse on a cascade, and a heavy bump when the moves run out |
| **Performance** | One quad per string segment and instanced bulbs and glows. 60 fps on a 2021 mid-range Android |
| **In-app purchases** | Remove ads, coin packs, power-up bundle, starter pack, all cosmetics (`untwine_*` IDs) |
| **Notifications** | Opt-in Daily Glow reminder |
| **Store listing** | Keywords: untangle, tangle, rope, lights, knot, puzzle, relaxing, brain. Screenshots: a tangled board, a string lighting up, a cascade, the town at night |
| **Compliance** | Rated Everyone, target audience 13+, privacy policy from the template |

---

## Build notes

### Reuse
- **forge:** everything the first seven games used: drivers, the tamper-checked `SaveSlot`, Synth/Music, i18n, tweens, the UI shell, `AdBudget`, buy card, shop, Daily, settings, coach, app extras and `build-all`.
- **From the earlier games:**
  - Harbor Hustle's fail-state flow (the jam modal becomes the out-of-moves modal), its town progress and skyline drawing (towns become festival places), and its editor, press and store-kit shells
  - Snug Bento's drag input (lift above the finger, snap to a cell, put back on a miss)
  - Aisle Nine's "backwards, then check forwards" generator pattern
  - the pack loader, worker and press composer
- **New for this game:**
  - the hole board, exact segment crossing tests, and auto-clearing with cascades
  - the backwards generator and the beam solver
  - the light-string shader (cord, bulbs, dim/lit glow) and the night-sky backdrop

### Key implementation decisions
- **The rules are pure data:** hooks hold a hole index; strings hold hook ids; a move is (hook, hole). After every move a loop clears every untangled string until nothing changes, and returns events (drop, light, float) for the view. Undo, the solver and the generator share one rules module.
- **Exact geometry:** hooks are on integer grid points, and crossings use integer orientation tests (crossing, touching, overlapping, passing over a hook or post), so the rule matches what's drawn.
- **Every string has a colour-blind symbol** on its bulbs and its padlocks, switchable in settings.

### Decisions made (2026-12-09)
- **Core rule: hooks in a pegboard of holes** (not free drag like Planarity, nor pulling stacked ropes off in order, which would play like Koi Out and Unbolted).
- **Fail rule: a move limit.** Out of moves means the level is lost; +5 moves by rewarded ad once per level, and free undo that gives the move back. Stars by undos.
- **Theme: festival string lights.** A clear string lights up and floats into the night sky.
- **Meta: decorate places,** a festival town of 6 places × 8 decorations lit by the strings you free (§4 Progression).
- **Name: Untwine** (kept from the catalog).
  - **Name check (2026-12-09):** no game called "Untwine" turned up.
  - **Close:** "UnTwist" (an itch.io prototype), "Untangle", "Tangled", "Twisted Tangle" (Rollic), "Twisted Lights".
  - On app stores, use a subtitle such as "Untwine: Tangled Lights Puzzle".
  - Check again before release.

### Open questions
- **Curved strings:** real light strings sag. v0.1 draws them taut (straight) so the crossing rule is exact; a slight sag could be tried later if it never changes what counts as crossing.
