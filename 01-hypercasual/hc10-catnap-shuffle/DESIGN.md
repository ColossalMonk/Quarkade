# hc10 · Catnap Shuffle — Design

> Status: **Approved** (2026-12-10). **v1.0 built** (2026-12-10): see `BUILD.md`. Build order: **10th**. Effort: **S–M** (a sliding-block puzzle on a grid; the sleep rule and its solver are the new parts). Name: **Catnap Shuffle** (catalog title, kept; see Decisions made).
>
> Route: **Open**. CrazyGames first, then Playgama, GameDistribution, GamePix, GameMonetize and YouTube Playables.

**Sources for this design:** a 2026-12-10 search of sliding-block and cat puzzle games:
- **Sliding-block puzzles still sell:** Unblock Me is still in App Store top charts in 2026 (4.8★ from 41K ratings), and car-park jam games sit beside it.
- **Cat versions exist but are plain reskins:** Cat Block Slide Puzzle (a Rush Hour grid with a timer), Unblock Cat, Neko Sliding (a line-clear block game), Cat Block (Steam, slide blocks for a yarn ball), Cat Escape! / Cat Away Jam and Meow Away (cats slide out of the grid, a car-park rule).
- **Cosy cat puzzles are a busy niche:** Snuggle Puzzle (fit cats into beds), Nekograms (help cats get to sleep), "cat nap" on itch.io.
- **None of them uses the sleep rule** (a cat wakes up if it's moved too often), which is this game's twist.
- **Name:** no game called "Catnap Shuffle" turned up.

---

## 1. Concept

**The game in one line:** Long sleepy cats are curled up across a living-room floor. Slide them out of the way so the little mouse can scamper to its hole, but move a cat a third time and it wakes up.

**Thumbnail idea:**
- A warm living room seen from above: a patterned rug and wooden floor, five long cats asleep in a jumble (ginger, tuxedo, calico, grey, Siamese) with little Zzz bubbles.
- A tiny grey mouse with a cheese wedge, peeking at the mouse hole in the skirting board.
- A finger sliding a ginger cat sideways; one cat with one eye half-open; no text.

**What it should feel like:**
1. **"Shh… shh…"** Cats slide with a soft swoosh and a purr; Zzz's drift up; the mouse scurries out with a squeak when the way is clear.
2. **Careful planning.** Every cat can only be moved twice before it stirs awake, so think before you slide: which cat really has to go, and where should it stop?
3. **A growing cat collection.** Every nap you tiptoe past adds to your cat album: tabbies, Persians, sphynxes and rare legendary cats.

**Trend it rides:**
- **Sliding-block puzzles** (Unblock Me, Rush Hour, car-park jams).
- **Cats and cosy games**, which do well in thumbnails and on short-video feeds.

**How it differs from what already exists:**
- **The sleep rule:** each cat has a sleep meter; moving it a third time wakes it. That turns a familiar sliding puzzle into a planning puzzle where *how often* each block moves matters, not only where.
- **Cosy twists:** kittens (light sleepers), cushions that send a cat back to deep sleep, two mice, big fluffy cats two tiles wide, and a robot vacuum on patrol.
- **A breed album** that fills as you play, with the breeds you've met appearing in later rooms.

**Length:** a level takes 30–90 s (4–14 cats, 3–20 moves). A session is 6–10 levels (5–10 min). An album page takes about 10 levels.

---

## 2. Art assets

**Visual approach:** a 2D orthographic three.js scene from above, as in Untwine and Snug Bento. Everything is drawn with shaders and canvas sprites.

| Element | How it's made |
|---|---|
| **Room** | A wooden floor shader (planks, grain) with a patterned rug under the grid, skirting boards round the edge, and the mouse hole as an arch in the skirting |
| **Grid** | Soft rug tiles (6 × 6 up to 7 × 8), with furniture (a sofa end, a plant pot, a bookcase) as fixed walls |
| **Cats** | One rounded-rectangle shader per cat: a curled body in the breed's colours and pattern (stripes, patches, points), a head with closed eyes and ears at one end, a tail curling round the other. Kittens are 2 tiles, cats 3, big cats 2 × 3 |
| **Sleep meter** | Little Zzz bubbles over each cat: big and slow when deep asleep, smaller after one move, one twitching ear and a "!" after two |
| **Mouse** | A small grey mouse sprite with a cheese wedge, whiskers twitching; it runs to the hole when the way is clear |
| **Twists** | Cushions on some tiles, a robot vacuum with a blinking light, a second mouse and hole |
| **Particles** | Floating Zzz's, a puff of fur when a cat slides, a dust puff when the mouse dashes, confetti and paw prints when a level ends, a big stretch when a cat wakes |
| **Album** | Drawn on a canvas: pages of cat portraits (sleeping, curled), with shadows for the ones not met yet |

### Asset list
| Asset | Source | Size |
|---|---|---|
| Floor, rug, cat and vacuum shaders | Written in GLSL | Code |
| Mouse, cushion and furniture sprites | Drawn on a canvas in code | Code |
| 48 breeds: names, colours, patterns, rarity | `breeds.ts` (text data) | ~5 KB |
| UI kit and icons | forge UI plus Kenney (CC0), recoloured in warm cream, rose and sage | ~150 KB |
| Font | Baloo 2 (OFL), already in the repo | ~40 KB |
| Sound and music | WebAudio (forge `Synth`, plus a "lullaby" `SongSpec` for `Music`) | Code |

**Sound:**
- a soft swoosh when a cat slides, and a gentle purr when it settles
- a sleepy murmur after a cat's second move (a warning), and a big yawn and "mrrow?" when one wakes
- tiny squeaks and pitter-patter as the mouse scurries out, and a "pop" into the hole
- a little music-box sparkle when a new breed joins the album

**Music:** forge `Music` with a slow lullaby (music-box lead, soft pads).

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
  - after an album page is finished
  - right after a rewarded ad
- **How often:** every 3+ levels, at least 90 s apart.
- **App "Remove ads":** turns interstitials off.

**Power-ups (coins or one rewarded ad):**

| Item | Coins | One ad gives | Ad limit |
|---|---|---|---|
| 💡 Whisker Hint | 100 | 1 | 1 / level |
| 🎵 Lullaby | 150 | 1 | 1 / level |
| 🧺 Basket | 200 | 1 | 1 / level |
| 🧀 Cheese Lure | 250 | 1 | 1 / level, 5 / day |

**Other rewarded ads:**

| Placement | What the player gets |
|---|---|
| A cat wakes up (the catalog's "calm one cat back to sleep") | The cat curls back up in deep sleep, and play goes on (once per level) |
| Pre-level boost | Start a Tricky or Big Nap level with a free Lullaby |
| Double coins | 2× the coins on the win screen |
| Daily retry | Once per day |

**Rules and caps:**
- At most 3 rewarded ads per level and 20 per day.
- Rewarded buttons use 🎬, aren't green, and always sit next to a plain button.

**Free allowance:**
- Undo is free and puts the cat back *and* settles its sleep meter, but every slide still counts for stars (see §4).
- 3 free uses of each power-up when it unlocks.
- 1 random power-up for each finished album page.
- A Lullaby for every 7-day streak.

**Portal SDK events:** gameplay start and stop around each level and each modal. A "happy time" when a level is solved at par, and when an album page is finished. Mute and pause follow the host.

---

## 4. Gameplay and progression

### Controls
- **Drag a cat along its length** to slide it. It follows the finger and stops at the last free tile (another cat, furniture or the wall). Letting go where it started isn't a move.
- **Tap a cat** to see how sleepy it is (its meter wobbles and shows "2 moves left / 1 / 0").
- **Desktop:** drag with the mouse; arrow keys slide the selected cat one tile, Tab picks the next cat, Z undoes, Q/W/E/R use power-ups.

### The rules
1. **The room:** a grid of rug tiles (6 × 6 up to 7 × 8) with furniture that never moves. The **mouse** sits on one tile; its **hole** is in the wall at the end of the mouse's row or column.
2. **Cats** lie along a row or a column (kittens 2 tiles, cats 3; big cats 2 × 3). A cat slides only along its length, any distance, until something is in the way.
3. **The mouse runs out by itself** as soon as every tile between it and its hole is free: it scurries along the straight line and the level is won.
4. **Sleepy cats:** each cat's sleep meter drops with every slide. A cat can be slid **twice**; the **third** slide wakes it: it stretches, yawns, and the level is lost. Retry, or watch an ad to calm it back to sleep (once per level).
5. **Undo** is free: it puts the cat back and settles its sleep meter as it was. Every slide made (even one taken back) still counts towards the moves for stars.
6. **Every level can be solved** without waking any cat, which the generator guarantees.

### Specials (each introduced alone, with a tip and the coach's pointing hand)
| Level | Special | What it does |
|---|---|---|
| 12 | **Kittens** | Light sleepers: a kitten (2 tiles) wakes on its **second** slide |
| 25 | **Cushions** | A cat that stops with any part on a cushion falls back into deep sleep (its meter refills) |
| 45 | **Two mice** | Two mice, each with its own hole; both must get out (each runs as soon as its way is clear) |
| 61 | **Big cats** | Fluffy cats two tiles wide (2 × 3) that slide along their length |
| 91 | **Robot vacuum** | A robot vacuum on a track that moves one tile after each of your slides, back and forth; it blocks the mouse and cats while it passes |

### Power-ups
| Power-up | Unlocks | What it does | Problem it solves | Stars |
|---|---|---|---|---|
| 💡 **Whisker Hint** | Level 8 | Shows the next slide (the cat glows, an arrow shows where to), from a solution that still works with the cats' sleep meters as they are | "Which cat now?" | None |
| 🎵 **Lullaby** | Level 15 | Tap a cat: its sleep meter refills | A cat that has to move once more | None |
| 🧺 **Basket** | Level 25 | Tap a cat: it's lifted out of the room in a basket | One cat in the way of everything | Caps the level at ★★ |
| 🧀 **Cheese Lure** | Level 40 | For this level the mouse may turn corners: it runs out along any free path, not only the straight line | A nearly-open room | Caps the level at ★★ |

### Win, stars, coins
- **Stars by moves:** ★★★ in par + 2 slides or fewer, ★★ in par + 6, ★ for solving. Par is the shortest solution that wakes no cat (from the solver), shown on the level card.
- The Basket and the Cheese Lure cap the level at ★★; playing on after an ad calms a waking cat gives ★ only.
- **Coins:** the shared formula (base 6, +3 per star, a difficulty bonus, +25% first try, ×2 Tricky, +100 Big Nap).

### Progression
- **The cat album (the main goal):**
  - **Six pages, 8 breeds each:** House Cats (tabby, ginger, tuxedo, calico, black, grey, white, tortoiseshell), Shorthairs (Siamese, Abyssinian, Bengal, Russian Blue, British Shorthair, Burmese, Bombay, Egyptian Mau), Fluffy Friends (Persian, Maine Coon, Ragdoll, Norwegian Forest, Birman, Himalayan, Turkish Angora, Siberian), Curious Coats (Sphynx, Scottish Fold, Devon Rex, Cornish Rex, Manx, Munchkin, American Curl, Japanese Bobtail), World Travellers (Turkish Van, Singapura, Korat, Chartreux, Somali, Ocicat, Havana Brown, Tonkinese) and Legends (rare: a lucky gold cat, a moon cat, a ghost cat, a starry cat and more).
  - **Every cat you tiptoe past is a sighting.** Each breed needs a number of sightings; the next breed on the page starts as soon as one joins, so a page takes about 10 levels. Legends need many more.
  - **Breeds you've met appear in later rooms** (the generator's colours come from the album).
  - A finished page gives a **room theme** and opens the next page; pages are also gated by total stars (0 / 60 / 150 / 250 / 360 / 480). After all six, **Encore** pages follow (rare colour variants).
- **Shop** (after level 20):
  - Room themes: from the album pages, plus Moonlit Bedroom and Snowy Cabin for coins
  - Mouse hats: none, party hat, crown, chef's hat
  - Zzz styles: bubbles, stars, music notes, hearts
- **Daily Nap** (after level 20):
  - The same room for everyone each UTC day. Only the Whisker Hint, no other power-ups.
  - Streak, a calendar of tiny sleeping cats, share text ("🐱 Daily Nap · ★★★ · 🔥 12"), one rewarded retry a day.

### Tutorial (levels 1–20, hand-made)
Teaching uses forge's coach (tips, the hand on the first move, unlock cards).

| Level | Teaches |
|---|---|
| 1 | One cat across the mouse's way: "Slide the cat so the mouse can get out" (the hand shows the drag) |
| 2 | Cats slide only along their length |
| 3 | Two cats, one behind the other |
| 4 | Sleep meters: "a cat can be slid twice; the third time it wakes up" |
| 5 | Undo (it settles the meter too) |
| 6 | Stars: "solve it near par for ★★★" |
| 7 | The album: "every cat you tiptoe past joins your album" (top right) |
| 8 | Whisker Hint unlocks |
| 9–11 | Bigger rooms, furniture, a cat that must move twice |
| 12 | Kittens (light sleepers) |
| 13–14 | Practice |
| 15 | Lullaby unlocks |
| 16–19 | Practice, 6 × 7 rooms |
| 20 | First album page progress; shop and Daily open |

---

## 5. Infinite levels and level progression

### What makes up a level
```
Level = {
  w, h:      the grid
  furniture: fixed tiles
  cats:      position, direction (row or column), length, width (1, or 2 for big cats), kitten?
  mice:      tile and hole (a wall side), 1 or 2
  cushions, vacuum (track tiles and start)
  par:       the shortest solution that wakes no cat
  sol:       that solution (kept for the hint and checks)
  D, tag
}
```

### Generator (solvable by construction, then solved properly)
1. **Start solved:** place the mouse, its hole and furniture; fill the room with cats so the mouse's line is **clear**.
2. **Shuffle backwards:** make random slides in reverse (each reverse slide is a legal slide), preferring slides that put cats **across the mouse's line** or block the cats that do, while keeping every cat's slide count within its limit (2, or 1 for kittens; cushions refill). Reversed, this is a solution that wakes no cat.
3. **Solve properly:** a breadth-first search over room states *and* sleep meters finds the shortest solution that wakes no cat (par), and checks that a few "obvious" first slides are dead ends under the sleep rule (traps).
4. **Reject** rooms whose par is outside the band, that are already solved, or where the sleep rule never matters (the shortest solution ignoring sleep never moves a cat a third time, and no trap comes from it), so the rule always counts.
5. **Rate:** D combines cats, room size, par, how many cats must move twice, traps and twists.

**Solver:** BFS over (cat positions, sleep meters, vacuum step) with a visited set; rooms are small (≤ 14 cats on ≤ 56 tiles), and it runs in a worker. It powers par, the Whisker Hint (from the current state and meters) and the difficulty rating.

### How difficulty increases over time
**Seven levers:**

| # | Lever | Range | What the player feels |
|---|---|---|---|
| 1 | Cats | 2 → 14 | A busier room |
| 2 | Room | 6 × 6 → 7 × 8 | More to look at |
| 3 | Par | 1 → 20 slides | Longer plans |
| 4 | **Sleep pressure** | No cat needs a second slide → many do | Careful planning |
| 5 | **Traps** | Few → many tempting slides that lead to a dead end | Real thinking |
| 6 | Furniture | None → several pieces | Fewer ways round |
| 7 | Specials | Kittens, cushions, two mice, big cats, the vacuum | Variety and constraints |

**Difficulty score:**
```
D = 0.4·cats + 0.1·tiles + 0.5·par + 1.5·twiceMoved + 3·trapRate + 0.5·furniture + 1.0·specials
```

**Target curve:** `D_target(n) = 3 + 14·(1 − e^(−n/180))`. It rises fast early and flattens around level 400. The generator picks a percentile of rated candidates.

**Rhythms:**
- **Album chapters** of about 10 levels: easy to start, ending on a "Cat Show" Tricky.
- Every 5th level is a Breather, every 10th a Tricky (×2 coins), and every 50th after 150 a **Big Nap** (a big room full of cats).

**Timeline:**

| Levels | Cats | Room | Par | New |
|---|---|---|---|---|
| 1–20 | 1–6 | 6 × 6 | 1–6 | Whisker Hint (8), kittens (12), Lullaby (15) |
| 21–44 | 5–8 | 6 × 6 → 6 × 7 | 4–9 | cushions (25), Basket (25), Cheese Lure (40) |
| 45–89 | 7–10 | 6 × 7 | 6–12 | two mice (45), big cats (61) |
| 90–200 | 8–12 | 6 × 7 → 7 × 7 | 8–15 | robot vacuum (91), Big Naps (150) |
| 201–400 | 10–14 | 7 × 8 | 10–20 | everything mixed |
| 400+ | 8–14 | 6 × 7 → 7 × 8 | 8–20 | **plateau:** variety, not extra difficulty |

**Adjusting difficulty when a player struggles** (as in the other games):
- A free Whisker Hint after 2 restarts (after 1 for struggling players).
- An easier version after 3: the same room with every cat allowed one extra slide (★ only).
- The pre-level boost before Tricky levels.

**Daily seed:** `generateDaily(UTC date)`: a mid-curve room (about D 10) with one twist, the same for everyone.

---

## 6. As a mobile app

The same Capacitor shell as the other games (forge `app` driver and `app-extras`).

| Area | Plan |
|---|---|
| **Wrapper** | Capacitor 8 with AdMob, Google's consent form, Apple's tracking prompt, Preferences saves (tamper-checked) and Haptics |
| **Orientation** | Portrait. The room fills the screen; the HUD (moves, par, album) at the top and power-ups at the bottom |
| **Touch** | Drag a cat anywhere along its body; the drag snaps to its axis, so a sloppy diagonal drag still works. Tiles are at least 44 px |
| **Haptics** | A soft tick per tile a cat slides, a purr (a gentle buzz pattern) when it settles, a warning double-tap on a cat's last safe slide, a heavy bump when one wakes |
| **Performance** | One quad per cat and per piece of furniture. 60 fps on a 2021 mid-range Android |
| **In-app purchases** | Remove ads, coin packs, power-up bundle, starter pack, all cosmetics (`catnap_*` IDs) |
| **Notifications** | Opt-in Daily Nap reminder |
| **Store listing** | Keywords: cat puzzle, sliding puzzle, unblock, block puzzle, cats, cozy, relaxing, brain. Screenshots: a jumble of sleeping cats, the mouse escaping, a waking cat, the album |
| **Compliance** | Rated Everyone, target audience 13+, privacy policy from the template |

---

## Build notes

### Reuse
- **forge:** everything the first nine games used: drivers, the tamper-checked `SaveSlot`, Synth/Music, i18n, tweens, the UI shell, `AdBudget`, buy card, shop, Daily, settings, coach, app extras and `build-all`.
- **From the earlier games:**
  - Snug Bento's drag input (follow the finger, snap to the grid) and Untwine's drag preview
  - Koi Out's collection album (journal pages → breed pages) and its fail-state flow (out of hearts → a cat wakes)
  - the pack loader, worker, editor shell, press composer and store kit
- **New for this game:**
  - axis-locked sliding blocks with per-block sleep meters
  - the backwards shuffle and the sleep-aware BFS solver
  - the cat shader (breed colours and patterns) and the mouse's run

### Key implementation decisions
- **The rules are pure data:** cats hold a cell, a direction, a length, a width and a sleep count; a move is (cat, distance). After every move the rules check each mouse's line and the vacuum steps. Undo, the solver and the generator share one rules module.
- **Every breed also has a colour-blind-friendly pattern** (stripes, patches, points, solid), and each cat's sleep meter shows as both bubbles and a number on tap.
- **The mouse never needs input:** it runs the moment its way is clear, so the only thing the player does is slide cats.

### Decisions made (2026-12-10)
- **Core rule: Rush Hour slide.** Cats slide along their length any distance (not one tile per drag, and not sliding out of the room like a car-park jam, which would play like Koi Out).
- **Fail rule: sleepy cats.** A cat can be slid twice; the third slide wakes it and the level is lost, with a rewarded "calm it back to sleep" once per level. Stars by moves against par.
- **Look: a cosy living room** seen from above.
- **Meta: a cat breed collection,** 6 album pages × 8 breeds, with breeds appearing in later rooms (§4 Progression).
- **Name: Catnap Shuffle** (kept from the catalog).
  - **Name check (2026-12-10):** no game called "Catnap Shuffle" turned up.
  - **Close:** "cat nap" (an itch.io prototype), Snuggle Puzzle, Nekograms, Cat Escape! / Cat Away Jam, Meow Away, Unblock Cat, Cat Block.
  - On app stores, use a subtitle such as "Catnap Shuffle: Cat Slide Puzzle".
  - Check again before release.

### Open questions
- **The robot vacuum (level 91)** adds a moving obstacle to an otherwise static puzzle. If it plays badly with the sleep rule in testing, swap it for "grumpy cats" (a cat that wakes if another cat stops right against it).
