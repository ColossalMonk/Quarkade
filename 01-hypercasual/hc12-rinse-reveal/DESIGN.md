# hc12 · Rinse Reveal — Design

> Status: **Approved** (2026-12-11). **v1.0 built** (2026-12-15): see `BUILD.md`. Build order: **12th**. Effort: **S–M** (a cleaning grid and shaders much like Shave & Shape's; no solver needed). Name: **Rinse Reveal** (catalog title, kept; see Decisions made).
>
> Route: **Open**. CrazyGames first, then Playgama, GameDistribution, GamePix, GameMonetize and YouTube Playables.
>
> This replaces the early draft (2026-11-12). Its grime types, nozzles, sparkles, combo and "no pixel-hunting" finish are kept; the meta now follows the series (coins, four power-ups, a star-gated collection) and everything is drawn in code.

**Sources for this design:** a 2026-12-11 search of power-washing games:
- **The portals are busy with them:** [Power Wash Cleanup](https://poki.com/en/g/power-wash-cleanup) on Poki (click to clean a rocket or an ice-cream truck), and on CrazyGames [Power Wash and Restoration Inc.](https://www.crazygames.com/game/power-wash-and-restoration-inc-jjl) (60+ vehicle jobs plus repairs), [Pressure Wash Panic](https://www.crazygames.com/game/pressure-wash-panic) (timed driveways, a fan and a jet nozzle, strikes for soaking the car or the cat) and [Power Wash Town](https://www.crazygames.com/game/power-wash-town) (first-person), all from late 2026.
- **Mobile is full of them too:** [Power Wash! - Water Gun Games](https://apps.apple.com/us/app/id1592311276) (4.5★, 8.8K ratings, praised as relaxing), [Pressure Washer: Squeaky Clean](https://apps.apple.com/app/id1484805464) ("reveal their sparkling nature") and the official PowerWash Simulator port, whose reviews complain about touch controls.
- **The gap:** in all of them the reward is just a clean object. Here the reward is a **bright hidden pattern** that grows as you wash, like a scratch card, plus a water budget that makes nozzle choice matter.
- **Name:** no game called "Rinse Reveal" turned up (nearest: Rinse 'n' Rotate, an itch.io jam game; Rinse and Repeat, a 2015 indie game). It stands apart from the many "Power Wash …" titles.

---

## 1. Concept

**The game in one line:** A grimy garden gnome (or kettle, rocket, skateboard…) sits in the sun. Spray the grime away and a bright pattern appears underneath: mandala, terrazzo, plaid, confetti. Mind the water tank.

**Thumbnail idea:**
- A garden gnome split down the middle: the left half caked in brown mud and green moss, the right half freshly washed, wet and glossy, covered in a vivid turquoise-and-coral mandala.
- A fan of water spray along the dividing line, droplets catching the light. No text.

**What it should feel like:**
1. **The reveal.** Every stroke uncovers colour; the whole pattern pops with a shine at 100%.
2. **Smart, not frantic.** The tank rewards the right nozzle on the right grime: a wide fan for dust, a jet for rust and gum, soap on the stubborn bits. No timer.
3. **A growing gallery.** Every object you clean joins your gallery wearing the pattern you uncovered.

**Trend it rides:** power-washing and cleaning videos, a lasting "oddly satisfying" staple, and the power-wash games already doing well on the portals.

**How it differs from what already exists:**
- **A hidden pattern, not just a clean object:** a scratch-card reveal on every level.
- **A water budget:** stars by water left, so nozzle choice and clean strokes matter.
- **Grime with character:** layers (mud over rust), gum only a jet shifts, delicate stickers a jet would chip, muddy drips that re-dirty what's below.
- **2D, one object at a time,** 20–45 seconds a level: short enough for portals and phones.

**Length:** a level takes 20–45 s. A session is 10–15 levels (5–10 min). A gallery set takes about 10 levels.

---

## 2. Art assets

**Visual approach:** a 2D orthographic three.js scene, as in Untwine and Catnap Shuffle. Everything is made in code, as in Shave & Shape.

| Element | How it's made |
|---|---|
| **Objects** | Silhouettes built from simple primitives (circles, ellipses, rounded boxes, polygons, capsules) in code, like Shave & Shape's soaps, with a few inner detail lines (a door seam, a wheel hub) drawn as darker strokes |
| **Hidden pattern** | One pattern shader with 12 families (stripes, polka dots, checks, mandala, waves, Truchet tiles, terrazzo, plaid, sunburst, hex, scales, confetti) × palettes, masked by the object's silhouette |
| **Grime** | A cleaning grid (one value per layer per cell) uploaded as a texture; the grime shader colours each layer with noise (dust, mud, moss, rust, paint) and draws gum as raised blobs |
| **Wet sheen** | A wetness channel: freshly washed areas darken, shine and drip, then dry out over a couple of seconds |
| **Spray** | Instanced droplets from the nozzle, a soft mist, splashes where it hits grime, and dirty water running off |
| **Decals** | Delicate stickers (a star, a heart, a stripe of paintwork) drawn over the pattern, which chip under a jet |
| **Sparkles** | Little gems hidden under the grime that twinkle once uncovered |
| **Yard** | A sunny backdrop per theme (driveway, garden, kitchen tiles, playground, street, launch pad) drawn with shaders |
| **Gallery** | Drawn on a canvas: each set's 8 objects with their revealed patterns, the rest as faint outlines |

### Asset list
| Asset | Source | Size |
|---|---|---|
| Grime, pattern, wet, yard shaders | Written in GLSL | Code |
| 48 objects (6 sets × 8) | Primitive lists in `objects.ts` (text data) | ~20 KB |
| Pattern families, palettes | `patterns.ts` (text data) | ~3 KB |
| UI kit and icons | forge UI plus Kenney (CC0), recoloured in fresh teal, coral and sunshine yellow | ~150 KB |
| Font | Baloo 2 (OFL), already in the repo | ~40 KB |
| Sound and music | WebAudio (forge `Synth`, plus a breezy "sunny yard" `SongSpec` for `Music`) | Code |

**Sound:**
- a water hiss (filtered noise): brighter while it's taking grime off, softer on clean areas; the jet is sharper, the fan softer
- a little squeak when a patch comes fully clean, a gurgle as the tank runs low
- a chime when a sparkle is uncovered, a sticker "tick" if a decal chips
- a rising sparkle and a shine "ting" when the pattern pops at 100%

**Music:** forge `Music` with a breezy, sunny loop (ukulele-ish plucks, soft pads), on by default like the other games.

**Thumbnails and store art:** `?press=1` renders the split dirty/clean hero shot at every portal size.

**Size budget:** about 0.8 MB initial download.

---

## 3. How ads will work

The same forge policy as the other games (`AdBudget`, `interstitialDue`, `buyCard`).

**Interstitial ads:**
- **Shown:** on the level-complete "Next" button.
- **Never shown:**
  - in levels 1–5
  - in the middle of a level
  - after a gallery set is finished
  - right after a rewarded ad
- **How often:** every 3+ levels, at least 90 s apart.
- **App "Remove ads":** turns interstitials off.

**Power-ups (coins or one rewarded ad):**

| Item | Coins | One ad gives | Ad limit |
|---|---|---|---|
| 🌀 Turbo | 100 | 1 | 1 / level |
| 🪣 Bucket | 150 | 1 | 1 / level |
| 🧽 Squeegee | 200 | 1 | 1 / level |
| 🌧 Rain Shower | 250 | 1 | 1 / level, 5 / day |

**Other rewarded ads:**

| Placement | What the player gets |
|---|---|
| The tank runs dry | +50% water and carry on (once per level) |
| Pre-level boost | Start a Big Wash with a free Turbo |
| Double coins | 2× the coins on the win screen |
| Daily retry | Once per day |

**Rules and caps:**
- At most 3 rewarded ads per level and 20 per day.
- Rewarded buttons use 🎬, aren't green, and always sit next to a plain button.

**Free allowance:**
- 3 free uses of each power-up when it unlocks.
- 1 random power-up for each finished gallery set.
- A Bucket for every 7-day streak.

**Portal SDK events:** gameplay start and stop around each level and each modal. A "happy time" on a ★★★ reveal and when a gallery set is finished. Mute and pause follow the host.

---

## 4. Gameplay and progression

### Controls
- **Press and drag to spray.** On touch the nozzle sits about 60 px above the finger, so the spray is never hidden. With a mouse it's at the pointer.
- **Tap a nozzle** in the nozzle strip to switch (shown once there are two).
- **Desktop:** hold the mouse button and move; 1–3 switch nozzles; Q/W/E/R use power-ups.

### The rules
1. **The object:** one object per level, with up to three layers of grime over its hidden pattern.
2. **Spraying** wears grime away under the nozzle; the clean % meter fills. Water drains from the tank while you spray.
3. **Grime hardness:**

   | Grime | Hardness | Notes |
   |---|---|---|
   | Dust | 0.5 | One quick pass |
   | Mud | 1.0 | |
   | Moss | 1.5 | |
   | Rust | 2.5 | |
   | Paint | 3.0 | |
   | Gum | — | Raised blobs only the Jet shifts |

   Layers come off top first (mud over rust over the pattern).
4. **Nozzles** (unlocked by level, not bought):

   | Nozzle | Unlocks | Width | Strength | Water use | Notes |
   |---|---|---|---|---|---|
   | **Fan** | start | Wide | 1.0 | 1.0 | Safe on stickers |
   | **Jet** | 12 | Narrow | 2.5 | 1.2 | Shifts gum; **chips stickers** |
   | **Soap** | 25 | Medium | 0 | 0.5 | Foams grime: it then comes off at half its hardness |

5. **The tank:** every level gives at least 20% more water than a good run needs (§5).
6. **Clean, then finish:** at 90% the last dirty spots gently pulse; at 98% the final specks rinse away by themselves and the pattern pops.
7. **Sparkles:** 0–3 little gems hidden under the grime; uncovering one is worth +10 coins.
8. **Combo:** one continuous stroke that keeps uncovering new grime builds ×1 → ×2 → ×3 coins; lifting the finger, or spraying clean areas for half a second, resets it.

### Specials (each introduced alone, with a tip and the coach's pointing hand)
| Level | Special | What it does |
|---|---|---|
| 12 | **Gum and the Jet** | Gum blobs that only the Jet nozzle shifts |
| 25 | **Layers and Soap** | Two grime layers (mud over rust); the Soap nozzle foams stubborn grime so it comes off at half its hardness |
| 45 | **Stickers** | Delicate decals (stars, hearts, paintwork) over the pattern: the Jet or Turbo chips them, the Fan is safe. A chipped sticker costs a star |
| 61 | **Drips** | Washing mud sends dirty drips running down that leave streaks on clean areas below; work from the top down |
| 91 | **Two sides** | Big objects have a back too: when the front is done, the object flips and you wash the back, which hides a second pattern |

### Power-ups
| Power-up | Unlocks | What it does | Problem it solves | Stars |
|---|---|---|---|---|
| 🌀 **Turbo** | Level 8 | 10 s at triple strength with no extra water (the catalog's ad reward). It chips stickers like the Jet | Hard grime | None |
| 🪣 **Bucket** | Level 15 | +40% water | Running low | None |
| 🧽 **Squeegee** | Level 25 | One swipe wipes a full band across the object clean of every layer | A stubborn patch | Caps the level at ★★ |
| 🌧 **Rain Shower** | Level 40 | A shower washes all dust and mud off the whole object | A big, grubby object | Caps the level at ★★ |

### Win, stars, coins
- **Win:** 100% clean (or the auto-finish at 98%).
- **Stars by water left:** ★★★ with 35% or more, ★★ with 15%, ★ for finishing. A chipped sticker costs one star (never below ★).
- Squeegee and Rain Shower cap the level at ★★; playing on after the refill ad gives ★ only.
- **Coins:** the shared formula (base 6, +3 per star, a difficulty bonus, +25% first try, ×2 Big Wash, +100 Grand Wash), plus the combo multiplier and +10 per sparkle.

### Progression
- **The gallery (the main goal):**
  - **Six sets, 8 objects each:**
    - Garage: car door, bike, toolbox, tyre, mailbox, lawn mower, watering hose reel, wheelbarrow
    - Garden: gnome, birdbath, watering can, bench, flowerpot, birdhouse, wellington boots, sundial
    - Kitchen: frying pan, kettle, fridge door, toaster, teapot, mixer, cake tin, saucepan
    - Playground: slide, skateboard, rocking horse, beach ball, scooter, swing, seesaw, bucket and spade
    - Street: fire hydrant, phone box, bus stop sign, bin, lamp post, post box, parking meter, traffic cone
    - Space: rocket, satellite, moon rover, astronaut helmet, UFO, space station, telescope, robot
  - **Each chapter of about 10 levels fills one set:** normal levels clean that set's next object; Breathers and Big Washes pick their own.
  - Each cleaned object shows in the gallery wearing the pattern you revealed, with your best stars; washing it again later can change its pattern.
  - A finished set unlocks **new pattern families** (they turn up in later levels) and opens the next set. Sets are also gated by total stars (0 / 25 / 40 / 55 / 70 / 85, as tuned in Shave & Shape). After all six, **Encore** sets follow (gold-trimmed objects, rarer palettes).
- **Pattern families:** stripes, polka dots and checks at the start; mandala, waves, Truchet tiles, terrazzo, plaid, sunburst, hex, scales and confetti from the sets; each in 8 palettes.
- **Shop** (after level 20):
  - Nozzle skins: brass, chrome, gold, rainbow
  - Water: clear, sky blue, bubbles, rainbow mist
  - Yards: sunny driveway, garden patio, seaside deck, night lights
- **Daily Wash** (after level 20):
  - The same object, pattern and grime for everyone each UTC day. Only Turbo, no other power-ups.
  - Streak, a calendar of tiny sparkling droplets, share text ("🫧 Daily Wash · ★★★ · 42% water left · 🔥 12"), one rewarded retry a day.

### Tutorial (levels 1–20, hand-made)
Teaching uses forge's coach (tips, the hand on the first stroke, unlock cards).

| Level | Teaches |
|---|---|
| 1 | A small object, dust only, no tank: "Drag to spray" (the hand shows the drag) |
| 2 | Mud; the tank appears with plenty of water |
| 3 | The first sparkle |
| 4 | Stars: "water left decides your stars" |
| 5 | A Breather |
| 6 | Moss |
| 7 | The gallery: "every object you clean joins your gallery" (top right) |
| 8 | Turbo unlocks |
| 9 | The combo |
| 10 | A Big Wash (a larger object, more grime) |
| 11 | Rust |
| 12 | The Jet nozzle and gum |
| 13–14 | Practice: switching nozzles |
| 15 | Bucket unlocks |
| 16–19 | Practice; paint, tighter tanks |
| 20 | The Garage set's last object; shop and Daily open |

---

## 5. Infinite levels and level progression

### What makes up a level
```
Level = {
  object:    an id from objects.ts (or the gallery's next object)
  pattern:   family + palette + seed
  grime:     1–3 layers, each { type, noise seed, coverage }
  gum:       blob positions (from 12)
  stickers:  shapes and positions (from 45)
  drips:     on or off (from 61)
  back:      a second pattern and grime for the back side (from 91)
  sparkles:  0–3 positions under the thickest grime
  tank:      water needed × slack
  D, tag
}
```

### Generator (always finishable, measured by a bot)
1. **Object:** the gallery's next object on normal levels; otherwise one from the open sets.
2. **Pattern:** a family the player has unlocked (the game swaps in an owned one, as Shave & Shape does with soap types) and a palette.
3. **Grime:** layers chosen by difficulty, each a noise field (coverage 60–100%) of one grime type; gum, stickers and sparkles placed by rules (gum on grime, stickers on the pattern, sparkles under the thickest grime).
4. **Water needed:** a bot washes the level on the real cleaning grid: it picks the best nozzle for each patch (Fan on soft grime, Jet on hard grime and gum, Soap first on paint and rust, never the Jet on stickers), sweeps in a serpentine top to bottom (so drips run onto dirt, not clean areas), and counts the water. The tank is that × slack.
5. **Slack** goes from 2.0× (level 1) down to 1.25× (late), never lower, so ★★★ (35% left) is always reachable for a tidy player.
6. **Rate:** D combines layers, hardness, coverage, object size, slack, gum, stickers, drips and two sides.

### How difficulty increases over time
**Seven levers:**

| # | Lever | Range | What the player feels |
|---|---|---|---|
| 1 | Layers | 1 → 3 | More to get through |
| 2 | Hardness | dust → paint | Nozzle choice matters |
| 3 | Coverage | 60% → 100% | Less free space |
| 4 | **Water slack** | 2.0× → 1.25× | Tidier strokes |
| 5 | Object size | small → big | Longer washes |
| 6 | Gum and stickers | none → several | Switching nozzles |
| 7 | Specials | drips, two sides | Planning the order |

**Difficulty score:**
```
D = 1.5·layers + 1.2·avgHardness + 2·coverage + 3·(2 − slack) + 0.5·size + 0.4·gum + 0.6·stickers + 1.5·drips + 2·twoSides
```

**Target curve:** `D_target(n) = 3 + 14·(1 − e^(−n/180))`. It rises fast early and flattens around level 400. The generator picks the candidate closest to it.

**Rhythms:**
- **Gallery chapters** of about 10 levels.
- Every 5th level is a Breather, every 10th a **Big Wash** (a larger object, ×2 coins), and every 50th after 150 a **Grand Wash** (a two-sided giant).

**Timeline:**

| Levels | Grime | Slack | New |
|---|---|---|---|
| 1–20 | dust, mud, moss, rust; 1 layer | 2.0 → 1.6 | Turbo (8), Jet and gum (12), Bucket (15) |
| 21–44 | up to paint; 1–2 layers | 1.6 → 1.45 | Soap and layers (25), Squeegee (25), Rain Shower (40) |
| 45–89 | 2 layers | 1.45 → 1.35 | stickers (45), drips (61) |
| 90–200 | 2–3 layers | 1.35 → 1.3 | two sides (91), Grand Washes (150) |
| 201–400 | everything mixed | 1.3 → 1.25 | — |
| 400+ | everything | 1.25 | **plateau:** variety, not extra difficulty |

**Adjusting difficulty when a player struggles** (as in the other games):
- A free Bucket after 2 restarts (after 1 for struggling players).
- An easier version after 3: the same object with 30% more water (★ only).
- The pre-level boost before Big Washes.

**Daily seed:** `generateDaily(UTC date)`: a mid-curve level (about D 10) with one special, the same for everyone.

---

## 6. As a mobile app

The same Capacitor shell as the other games (forge `app` driver and `app-extras`).

| Area | Plan |
|---|---|
| **Wrapper** | Capacitor 8 with AdMob, Google's consent form, Apple's tracking prompt, Preferences saves (tamper-checked) and Haptics |
| **Orientation** | Portrait. The object fills the middle; clean % and the tank at the top; nozzles and power-ups at the bottom |
| **Touch** | The nozzle sits 60 px above the finger. Strokes are sampled at every pointer event and joined, so fast sweeps never skip |
| **Haptics** | A light tick about every 80 ms while new grime comes off (nothing on clean areas), a soft bump when a sticker chips, a success buzz at 100% |
| **Performance** | The cleaning grid is updated on the CPU around the nozzle and uploaded as a texture; clean % is exact from running counters. 60 fps on a 2021 mid-range Android |
| **In-app purchases** | Remove ads, coin packs, power-up bundle, starter pack, all cosmetics (`rinse_*` IDs) |
| **Notifications** | Opt-in Daily Wash reminder |
| **Store listing** | Keywords: power wash, pressure washer, cleaning, satisfying, asmr, relaxing, reveal, patterns. Screenshots: the split dirty/clean view, the gallery, a sticker level, the Daily Wash |
| **Compliance** | Rated Everyone, target audience 13+, privacy policy from the template |

---

## Build notes

### Reuse
- **forge:** everything the first eleven games used: drivers, the tamper-checked `SaveSlot`, Synth/Music, i18n, tweens, the UI shell, `AdBudget`, buy card, shop, Daily, settings, coach, app extras and `build-all`.
- **From Shave & Shape:** the primitive shape library and its rasteriser (soaps → objects), the grid-as-texture rendering, stroke stamping with the touch offset, the collection shelves (→ gallery sets), the owned-pool swap (soap types → pattern families), the editor shell, press composer and store kit.
- **New for this game:** grime layers with hardness and wetness, nozzles, the pattern shader families, spray and drip effects, the water bot.

### Key implementation decisions
- **The cleaning grid is data:** per cell, the remaining amount of each grime layer, foam, gum and wetness; a spray stamp subtracts `strength × dt` (halved hardness where foamed) inside the nozzle's footprint. Clean % comes from running counters, so it's exact and cheap.
- **Water is spent per second of spraying,** not per pixel cleaned, so it's always predictable: aiming well is what saves water.
- **The bot that sets the tank** runs the same grid and nozzles as the player, so the tank always fits the level.
- **Colour-blind safe:** grime types differ in texture (speckled dust, smooth mud, fuzzy moss, flaky rust, glossy paint), and stickers have an outline, so nothing relies on colour alone.

### Decisions made (2026-12-11)
- **The reveal: a hidden pattern** on each object (not a picture to guess, not just a clean object).
- **The limit: a water tank.** Stars by water left; a refill ad (once per level) or retry when it runs dry. No timer.
- **Meta: the series pattern.** Coins only; four power-ups for coins or an ad; a gallery of 6 sets × 8 objects opened by stars; nozzles unlocked by level. (The draft's gems, tank and pressure upgrades and nozzle skins for gems are dropped; nozzle skins are coin cosmetics.)
- **Art: drawn in code** from simple shapes (no emoji outlines, so no licence notices). 48 objects at launch.
- **Name: Rinse Reveal** (kept from the catalog).
  - **Name check (2026-12-11):** no game called "Rinse Reveal" turned up.
  - **Close:** the many "Power Wash …" games (Power Wash Cleanup, Power Wash Town, Power Wash and Restoration Inc., Pressure Wash Panic, Power Wash!), Rinse 'n' Rotate, Rinse and Repeat.
  - On app stores, use a subtitle such as "Rinse Reveal: Power Wash Patterns".
  - Check again before release.
- **Music on by default** (as in every other game); this settles an open question from the draft.

### Open questions
- **Two sides (level 91)** needs a flip animation and a second grid. If it reads poorly on a small phone, swap it for **Rust creep**: rust patches that slowly spread back over clean areas until they're washed.
- **Drips (level 61)** could annoy players if streaks feel unfair. If testing shows that, make drips only land on areas that are still dirty (they just mark where you haven't washed yet).
