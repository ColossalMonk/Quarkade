# hc14 · One Peel — Design

> Status: **Approved** (2026-12-23). Build order: **14th**. Effort: **M** (the peel ribbon mesh and the spinning, steerable
> peel model are new; the meta, ads, store kit and video recipe are reused). Name: **One Peel** (catalog title, kept; see Decisions made).
>
> Route: **Open**. (CrazyGames is on hold for now; the other open-route portals follow the usual checklist.)

**Sources for this design:** a 2026-12-23 search of peeling games:
- **On the portals:** [Perfect Peel](https://poki.com/en/g/perfect-peel) (Poki, FOMO Games): hold to peel while the fruit spins, many fruits and unlockable cutters, no real steering skill. CrazyGames has [Potato Peeler Tycoon](https://www.crazygames.com/game/potato-peeler-tycoon), an idle game.
- **On mobile:** [i Peel Good](https://apps.apple.com/us/app/i-peel-good/id1471374791) (Lion Studios: rotate the fruit, shavings come off), [Happy Peeling](https://apps.apple.com/us/app/-/id1486616676) (hold to peel), [Peel Master](https://apps.apple.com/us/app/peel-master/id1584728877) (hold, release to dodge obstacles), Fruit Slices (a ring that stops the knife).
- **The gap:** nobody makes the *steering* the skill. In One Peel the fruit spins on its own and you steer the blade up and down so a single spiral covers all the skin: too fast or too sharp and the strip strains and snaps.
- **Name:** no game called "One Peel" turned up.

---

## 1. Concept

**The game in one line:** A fruit spins on a chopping board. Hold to cut and drag to steer the blade from the top of the
fruit to the bottom, so the peel comes off as one long, unbroken curl. Keep it even, keep it whole, and the whole peel
goes on display.

**Thumbnail idea:**
- A shiny red apple, half-peeled, spinning on a wooden board; a long, perfect red spiral of peel curling off the blade
  and piling up beside it; pale juicy flesh where it's been peeled.
- A little "98%" badge and a peel rose on a display shelf in the corner. No text.

**What it should feel like:**
1. **The curl.** The peel ribbon twists off the blade and coils on the board, longer and longer.
2. **Tension.** Steer too sharply or too fast and the strip thins and creaks (a strain meter fills and the peel shivers);
   ease off and it recovers. Holding it together is the thrill.
3. **Craft.** Even spacing, no missed bits, no wasted overlap: a clean, glistening fruit at the end.

**Trend it rides:** "oddly satisfying" peeling and fruit-cutting clips (apple-peeler spirals, orange peeled in one piece).

**How it differs from what already exists:**
- **Steering is the skill:** the spin is automatic; you place the spiral.
- **One unbroken piece:** a snap ends the fruit (with an ad to glue it once).
- **Your peels are kept:** each unbroken peel becomes a sculpture in your market stall.

**Length:** a fruit takes 15–35 s. A session is 10–15 fruits (5–8 min). A market stall takes about 10 levels.

---

## 2. Art assets

**Visual approach:** three.js with a gentle perspective camera from the front and slightly above (about 25°), the fruit
upright on a board, so the spiral and the curling peel both read. Everything is made in code.

| Element | How it's made |
|---|---|
| **Board and kitchen** | A wooden chopping board shader (grain, knife marks) on a counter, soft window light; backgrounds change by stall |
| **Fruit** | A lathe mesh per fruit (a radius profile from top to bottom: apple, pear, lemon, orange, mango, pomelo, dragon fruit…) with a skin shader (colour, speckles, gloss, dimples for citrus) over a flesh shader (juicy, pale, with seeds/segments hints) |
| **Peeled area** | A peel-map texture on the fruit (which skin is gone, and how thick the cut was): the skin shader shows flesh where peeled |
| **Peel ribbon** | A strip mesh built as the blade cuts: skin outside, pith inside, width = the cut's width, thinning when strained; it curls off and coils on the board with a simple spring chain |
| **Blade** | A small paring knife / peeler sprite at the cut, tilting with the steering |
| **Particles** | Juice droplets and a mist when cutting citrus, a snap burst of bits when the peel breaks |
| **Peel sculptures** | The kept peel coiled into a shape (rose, spiral tower, bow) rendered on a little plinth |

### Asset list
| Asset | Source | Size |
|---|---|---|
| Fruit profiles and skins for 48 fruits | `fruits.ts` (text data) + shaders | ~8 KB |
| Board, skin, flesh, ribbon shaders | Written in GLSL | Code |
| UI kit and icons | forge UI, recoloured fresh green, citrus orange and wood | ~150 KB |
| Font | Baloo 2 (OFL), already in the repo | ~40 KB |
| Sound and music | WebAudio (forge `Synth`, plus a light acoustic `SongSpec` for `Music`) | Code |

**Sound:** a crisp continuous "shhhk" of the blade that rises with speed; a creak as strain builds; a juicy pop on a
good finish; a sharp "snap" and a little thud when the peel breaks; a cheerful chime when a sculpture joins the stall.

**Music:** forge `Music` with a light, plucky acoustic loop.

**Thumbnails and store art:** `?press=1` renders the hero shot at every portal size. **Gameplay videos** follow the v1.0 recipe.

**Size budget:** about 0.8 MB initial download.

---

## 3. How ads will work

The same forge policy as the other games (`AdBudget`, `interstitialDue`, `buyCard`).

**Interstitial ads:** on the level-complete "Next" button; never in levels 1–5, mid-peel, after a stall is finished or
right after a rewarded ad; every 3+ levels, at least 90 s apart. App "Remove ads" turns them off.

**Power-ups (coins or one rewarded ad):**

| Item | Coins | One ad gives | Ad limit |
|---|---|---|---|
| 🧭 Guide Line | 100 | 1 | 1 / level |
| 🐢 Steady Spin | 150 | 1 | 1 / level |
| 🔪 Sharp Blade | 200 | 1 | 1 / level |
| 🩹 Patch Up | 250 | 1 | 1 / level, 5 / day |

**Other rewarded ads:**

| Placement | What the player gets |
|---|---|
| The peel snapped | **Glue it** and keep peeling from where it broke (once per level; that fruit can score ★★ at most) |
| Pre-level boost | Start a Tricky fruit with a free Guide Line |
| Double coins | 2× the coins on the win screen |
| Daily retry | Once per day |

**Rules and caps:** at most 3 rewarded ads per level and 20 per day; rewarded buttons use 🎬, aren't green, and always
sit next to a plain button.

**Free allowance:** 3 free uses of each power-up when it unlocks; 1 random power-up per finished stall; a Guide Line for every 7-day streak.

**Portal SDK events:** gameplay start/stop around each peel and modal; "happy time" on a ★★★ peel and a new sculpture;
mute and pause follow the host.

---

## 4. Gameplay and progression

### Controls
- **Hold to cut, drag up/down to steer.** The fruit spins steadily (one turn every ~1.6 s). While you hold, the blade
  cuts at its height; dragging moves the blade up or down the fruit. Let go and the blade lifts (the strip stays
  attached; press again to carry on). Horizontal drag does nothing, so the control is one-dimensional and clear.
- **Desktop:** hold the mouse button and move up/down; Q/W/E/R use power-ups.

### The rules
1. **Start at the top** (by the stalk) and work down. The blade cuts a band of skin as the fruit turns.
2. **Cover the skin:** gaps between turns leave **missed skin** (marked as little stripes when finished); cutting over
   already-peeled flesh **overlaps** and wastes fruit (the peel gets thick and lumpy there).
3. **Strain:** the strip strains when the blade moves up/down fast (a steep spiral), changes direction sharply, or
   crosses a blemish (from 25). A strain meter on the strip fills and cools down; the peel creaks and shivers near the
   top. **If it fills, the peel snaps**: the fruit's lost (retry, or 🎬 Glue it once).
4. **Finish:** reach the bottom; the last bit of skin falls away and the fruit gleams. Done.
5. **Score = one-piece coverage:** the share of the skin removed in the unbroken strip, minus overlap waste. Stars at
   **80%, 90%, 97%**. A glued peel caps at ★★; Patch Up caps at ★★.

### Specials (each introduced alone, with a tip and the coach's pointing hand)
| Level | Special | What it does |
|---|---|---|
| 12 | **Odd shapes** | Pears, lemons and mangoes: the radius changes down the fruit, so the band you cut changes width and a steady hand has to adjust |
| 25 | **Blemishes** | Bruised spots weaken the strip: cutting across one adds strain; steer above or below it (or take it slowly) |
| 45 | **Thick skins** | Oranges, grapefruits, pomelos: a pith layer; the blade must stay at its depth (a slight drag sideways sets depth: deeper is safer but wastes fruit) |
| 61 | **Wobbly spin** | Some fruits spin unevenly (a lopsided mango, a wobbling melon): the spin speeds up and slows down |
| 91 | **Giant fruit** | Melons and pomelos: very long peels (3× the turns), stamina and rhythm |

### Power-ups
| Power-up | Unlocks | What it does | Problem it solves | Stars |
|---|---|---|---|---|
| 🧭 **Guide Line** | Level 8 | A faint ideal spiral drawn on the skin for this fruit | "How steep should I go?" | None |
| 🐢 **Steady Spin** | Level 15 | For 10 s the fruit spins at half speed | A tricky section | None |
| 🔪 **Sharp Blade** | Level 25 | For 15 s strain builds at half the rate | Blemishes, sharp shapes | None |
| 🩹 **Patch Up** | Level 40 | Clears all missed skin patches at the end (counts as covered) | A gappy peel | Caps at ★★ |

### Win, stars, coins
- **Stars by one-piece coverage:** ★ 80%, ★★ 90%, ★★★ 97%. Glue and Patch Up cap at ★★.
- **Coins:** the shared formula (base 6, +3 per star, difficulty bonus, +25% first try, ×2 Tricky, +100 Grand Harvest).

### Progression (your mix: fruit market + peel sculptures)
- **Six market stalls:** Orchard (apples, pears…), Citrus Grove, Tropical Stand, Berry & Stone (peaches, plums, kiwis),
  Exotic Corner (dragon fruit, rambutan…), Giant Harvest (melons, pomelos). Each stall has **8 fruits** (48 in all).
- **Collecting a fruit:** peel it in one piece at ★★ or better and it joins your market stall, **and its peel is kept as
  a sculpture** on the stall's shelf (an apple rose, a lemon coil, an orange star…): the best peel replaces the old one.
- **Eight fruits finish a stall:** it gives a new board or knife and opens the next stall (also gated by total stars;
  tuned with `simulate.ts`). After all six, Encore rounds.
- **Shop** (after level 20): knives and peelers (looks), boards (oak, walnut, marble, bamboo), kitchens (sunny, rustic,
  night), sculpture plinths.
- **Daily Peel** (after level 20): the same fruit for everyone each UTC day, only the Guide Line, streak + calendar,
  share text ("🍎 Daily Peel · ★★★ · 98% · 🔥 12"), one rewarded retry a day.

### Tutorial (levels 1–20, hand-made)
| Level | Teaches |
|---|---|
| 1 | A round apple, a wide band: "Hold to peel; the apple spins. Drag down slowly." |
| 2 | Coverage: "leave no skin behind, don't cut twice" |
| 3 | Strain: "fast or sharp moves strain the peel; watch the meter" |
| 4 | Lifting: "let go to rest; press again to carry on" |
| 5 | A Breather |
| 6 | Stars and coverage % |
| 7 | The market stall and the kept peel (top right) |
| 8 | Guide Line unlocks |
| 9–11 | Smaller fruit, narrower bands |
| 12 | Odd shapes (a pear) |
| 13–14 | Practice |
| 15 | Steady Spin unlocks |
| 16–19 | Mixed fruit |
| 20 | The Orchard's last fruit; shop and Daily open |

---

## 5. Infinite levels and level progression

### What makes up a level
```
Level = {
  fruit:      id (profile, skin, flesh), size
  band:       the blade's cut width (cells of fruit height per turn at ideal pitch)
  spin:       turn time (s), wobble (from 61)
  strainCap:  how much strain the strip takes; cooling rate
  blemishes:  [{ height, angle, size }] (from 25)
  pith:       thickness (from 45)
  D, tag
}
```

### The peel model
- The fruit's skin is a grid in (angle, height) (e.g. 256 × 96) on the lathe profile.
- Each fixed step the fruit turns by Δθ; the blade at height h cuts the cells under its band (width = band at that
  radius); already-cut cells count as overlap; the strip records its path (θ, h) and width.
- **Strain** per step = k₁·|dh/dt| (steepness) + k₂·|d²h/dt²| (sharp changes) + blemish cost − cooling; the strip snaps
  when it passes the cap. Strain also thins the drawn ribbon.
- **Coverage** = cut skin / total skin (the very top and bottom caps are free).
- **A bot** steers an ideal spiral (constant pitch = band per turn, adjusted for the radius profile and blemishes) with
  human-like noise; the generator checks the bot reaches ★★★ without snapping, and sets the strain cap from the bot's
  peak strain × slack (generous early, tighter later), like hc12's tank and hc13's shaky replays.

### Generator (always finishable)
1. Pick the fruit (the stall's next uncollected fruit on normal levels).
2. Set band, spin, blemishes, pith, wobble by the difficulty curve and the specials.
3. Run the bot (twice, with noise): it must reach ★★★ coverage with no snap. Strain cap = bot peak × slack.
4. Rate D.

### How difficulty increases over time
| # | Lever | Range | What the player feels |
|---|---|---|---|
| 1 | Band width | wide → narrow | More turns, more precision |
| 2 | Strain slack | 1.8× → 1.15× the bot's peak | Less room for jerky steering |
| 3 | Shape | round → pears, lemons, lopsided | Changing pitch |
| 4 | Blemishes | none → 4–6 | Steering around |
| 5 | Spin speed and wobble | steady → faster, uneven | Reaction |
| 6 | Pith | none → thick | Depth control |
| 7 | Fruit size | small → giant | Endurance |

**Difficulty score:** `D = 1.5·turns/10 + 4·(1.8 − slack) + 1.2·shape + 0.8·blemishes + 2·wobble + 1.5·pith + 0.5·size`,
calibrated with `curve.ts`. **Target curve:** `D_target(n) = 3 + 14·(1 − e^(−n/180))`, adjusted to where the levers top out.

**Rhythms:** stalls of about 10 levels; every 5th a Breather, every 10th a **Tricky** fruit (×2 coins), every 50th after
150 a **Grand Harvest** (a giant fruit).

**Adjusting difficulty when a player struggles:** a free Guide Line after 2 restarts (1 for struggling players), an
easier version after 3 (more strain slack, slower spin, ★ only), the boost before Tricky fruits.

**Daily seed:** `generateDaily(UTC date)`: a mid-curve fruit with one special.

---

## 6. As a mobile app

| Area | Plan |
|---|---|
| **Wrapper** | Capacitor 8 with AdMob, consent, Preferences saves (tamper-checked), Haptics |
| **Orientation** | Portrait; the fruit in the middle, coverage and strain at the top, power-ups at the bottom |
| **Touch** | Vertical drag anywhere on the lower two-thirds steers (the finger never covers the blade) |
| **Haptics** | A light continuous tick while cutting (faster as you speed up), a rising buzz near the strain cap, a hard bump on a snap, a success buzz on ★★★ |
| **Performance** | A 256 × 96 peel grid and a strip mesh of a few thousand vertices; 60 fps on a 2021 mid-range Android |
| **In-app purchases** | Remove ads, coin packs, power-up bundle, starter pack, all cosmetics (`peel_*` IDs) |
| **Notifications** | Opt-in Daily Peel reminder |
| **Store listing** | Keywords: peel, fruit, satisfying, asmr, relaxing, apple, orange, cutting |

---

## Build notes

### Reuse
- **forge:** drivers, `SaveSlot`, Synth/Music, i18n, tweens, UI shell, ads, buy card, shop, Daily, settings, coach, app extras, build tools, `record-video.ts`.
- **From Shave & Shape:** the perspective kitchen-bench view, chunk/particle effects, the soap-shelf-style display (→ sculpture shelf).
- **From Rinse Reveal / Latte Pour:** bot-checked generator with slack, album pages and star gates, the editor shell, press composer, video driver pattern.
- **New:** lathe fruit meshes and skin/flesh shaders, the (angle, height) peel grid, the strain model, the curling ribbon mesh and sculptures.

### Key implementation decisions
- **One-dimensional steering** keeps it learnable on any screen; the spin provides the motion.
- **Fixed-step model with the finger interpolated between frames** (learned in hc13) so 30 fps phones peel like 60 fps.
- **Strain is visible before it bites:** the ribbon thins and shivers, the meter glows, a creak plays.

### Decisions made (2026-12-23)
- **Peeling: hold and steer** (the fruit spins; drag up/down to place the spiral), not tracing around, not following a printed line.
- **Fail rule: strain meter** (fast or sharp steering strains the strip; full = snap = fruit lost; glue ad once per level; stars by one-piece coverage).
- **Look: kitchen board, real-ish fruit** (wooden board, glossy textured skin, juicy flesh, curling peel ribbon).
- **Meta (your mix): fruit market + peel sculptures** — 6 stalls × 8 fruits; each fruit peeled at ★★+ joins its stall and its peel is kept as a sculpture.
- **Name: One Peel** (kept). Name check 2026-12-23: no exact match; close: Perfect Peel (Poki), i Peel Good, Peel Master, Happy Peeling. App-store subtitle e.g. "One Peel: Fruit Spiral". Check again before release.

### Open questions
- **Pith depth (level 45)** adds a second control (sideways drag); if it muddies the one-axis feel, swap it for **Waxy skins** (slippery: the blade drifts down on its own unless you hold it).
- **Peel ribbon physics** must look good coiling without a physics engine; fall back to a pre-shaped coil if the spring chain looks messy.
