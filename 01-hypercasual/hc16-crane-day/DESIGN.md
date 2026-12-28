# hc16 · Crane Day — Design

> Status: **Approved** (2026-12-28), v1.0 built (see `BUILD.md` for differences). Build order: **16th**. Effort: **M** (the catalog said S; real physics, a builder bot
> and 48 buildings with residents make it bigger). Name: **Crane Day** (catalog title, kept; see Decisions made).
>
> Route: **Open**. (CrazyGames is on hold for now; the other open-route portals follow the usual checklist.)

**Sources for this design:** a 2026-12-28 search of tower games (search results only; none of these were played):
- **The classic:** Tower Bloxx. A crane swings identical floors, a straight tower is the goal, residents move in, perfect drops chain into
  combos ([Pocket Gamer](https://www.pocketgamer.com/tower-bloxx/review/), [GameSpot](https://www.gamespot.com/reviews/tower-bloxx-review/1900-6145707/)).
  Reviews of the Deluxe version call it repetitive, with few penalties for sloppy play ([GamesRadar](https://www.gamesradar.com/tower-bloxx-deluxe-review)).
- **Newer ones, mostly the same idea:** [Sway: Tower Builder](https://playgama.com/game/sway--tower-builder) (one tap a block, three misses
  end the run), [Tower Craft](https://kiz10.com/tower-craft) (match colours), [Build Balance](https://www.gamepix.com/play/build-balance-physics-puzzle) (wind, wobbly foundations).
- **The gap:** in the ones found, you mostly drop the same floor in the middle. None is about *different* loads where the right spot is off-centre.
- **Name:** no game called exactly "Crane Day" turned up. Close: Crane Game, Crazy Crane, Drunken Crane, Craniac.

**The main risk is looking like Tower Bloxx:** a crane, a skyline and residents are all in it. What sets us apart is odd loads and
counterbalancing, so **that must show in the first ten seconds, the thumbnail and the store text**. No identical floors, ever.

**Keeping it apart from our own games:** Snug Bento (hc04) packs shapes with no gravity; Marble Junction (hc09) is routing.
Crane Day is **one tap of timing on top of a balance judgement**.

---

## 1. Concept

**The game in one line:** A crane swings odd loads over your tower: a piano, a water tank, a cow. Tap to drop each one where it
balances the rest, then cap the tower before it topples.

**Thumbnail idea:** a leaning toy tower of a piano, a bathtub, a crate and a startled cow, with a crane lowering a red roof on top. Bright sky. No text.

**What it should feel like:**
1. **The weigh-up.** It leans left, the next load is heavy on one end, so you aim right.
2. **The snap.** A perfect drop clicks home, the wobble dies and the tower stands proud.
3. **The gasp.** It tips, creaks, hangs... and settles.

**Trend it rides:** stacking games and silly-physics clips.

**Length:** a tower takes 4–13 loads, 20–60 s. A district takes about 10 levels.

---

## 2. Rules (exact)

### The drop
- The crane swings the load from side to side in a smooth, regular motion. The load hangs level.
- **Tap anywhere to drop.** The load falls **straight down** from where it was at the tap, with no sideways drift, so what you see is where it lands.
  (Wind, from level 12, is the exception, and it's shown.)
- The next two loads show in a small queue, each with a dot marking its heavy point. No time limit: let it swing as long as you like.

### Loads
- Every load has a **shape** (box, long plank, L, T, wedge, dome, wheel-with-chocks) and a **weight**, and some are heavier at one end
  (a piano, a bathtub of water). Weight reads from size, colour depth and how much the crane's rope strains.
- Real 2D physics: loads tip, slide and lean on each other. High friction and heavy damping keep it calm and readable, not slippery.

### Balance
- A **spirit level** at the top shows the tower's balance: a bubble that drifts towards the heavy side. In the green = balanced.
- The **sweet spot** for a load is the place that brings the bubble closest to the middle while the load still rests safely. It's often off-centre.
- **Perfect drop:** the load lands within the perfect window of its sweet spot (starts at about ±7% of the tower's width).
  It nudges into place, **locks to the load below** and calms the wobble. Three in a row: the whole tower locks once, with a chime.

### Winning
- The last load is the **topper** (a roof, a lamp room, a flag). When it's on and the tower has stood for **2 seconds**, the stack pops into
  the finished toy building and its resident waves from the window.
- If the topper falls, it costs a hard hat like any load, and comes round again.

### Losing (your mix of the two)
- **Three hard hats.** Each load that ends up on the ground costs one. The rest of the tower stays and you carry on; lost loads aren't replaced.
- **A topple ends it at once:** if **three or more loads that had settled** come down after one drop, the tower has toppled, whatever hats are left.
  (With fewer than six loads up: half of them or more.) A topple counts as one event, so it never also eats hats.
- **Rewind** (one ad, once per level, for either ending): time runs backwards to just before the last drop, with at least one hat. Free alternative: try again.
- People and animals bounce, look dizzy and walk off. Nothing is ever hurt.

### Stars
- ★★★ no hats lost and at least half the drops perfect; ★★ at most one hat lost; ★ finished. A Rewind caps the level at ★★.

---

## 3. Specials (each introduced alone, with a tip and the coach's pointing hand)

| Level | Special | What it does |
|---|---|---|
| 12 | **Wind** | A windsock shows a steady push that carries falling loads sideways by a fixed, visible amount |
| 25 | **Slippery loads** | Ice blocks and soapy tubs: little friction, so they must sit flat and level |
| 45 | **Live loads** | A cow, a cat, a penguin that shifts its weight from side to side after landing. Drop on the right beat |
| 61 | **Barge** | The site floats: the base rocks slowly, and the bubble with it |
| 91 | **Balloons** | A load that pulls **up** where it lands. It pops after three more drops, so plan for its weight coming back |

**If one doesn't work in testing:** swap Barge for **Glass** (cracks under too much weight).

## 4. Power-ups

| Power-up | Unlocks | Coins | What it does | Stars |
|---|---|---|---|---|
| 🎯 **Laser Guide** | Level 8 | 100 | For this level, a beam shows the landing place and marks the sweet spot | None |
| 🐌 **Slow Swing** | Level 15 | 150 | The next 4 loads swing at half speed | None |
| 🍯 **Glue** | Level 25 | 200 | The next load locks to whatever it touches | Caps at ★★ |
| 🪢 **Guy Ropes** | Level 40 | 250 | Locks the whole tower exactly as it stands now | Caps at ★★ |

Each can also be earned with one rewarded ad (once per level; Guy Ropes at most 5 a day). 3 free uses on unlock.

---

## 5. Ads

The same forge policy as the other games.
- **Interstitials:** on "Next" only; never in levels 1–5, mid-level, after a district is finished or right after a rewarded ad; every
  3+ levels and at least 90 s apart.
- **Rewarded:** a power-up; **Rewind** (once per level); a free Laser Guide before Tricky towers; double coins; one Daily retry.
- **Caps:** 3 per level, 20 per day. Ad buttons use 🎬, aren't green, and always sit next to a plain button.
- **Portal events:** gameplay start and stop around each tower and window; "happy time" on a first-try ★★★ and a finished district.

---

## 6. Progression

### The skyline tour, with residents (your mix)
Six invented districts of 8 buildings. Finish a tower at ★★ or better and its building joins the skyline **with its resident**, who
lives at the window, waves and visits the neighbours. ★★★ gives the resident a **party outfit**. A finished district lights up at night.

| District | Buildings | Residents (examples) | Its own loads |
|---|---|---|---|
| **Harbour** | lighthouse, fish market, boat shed, clock tower, café, hotel, aquarium, sail loft | keeper, baker, old sailor, gull | anchor, crab pot, bathtub, barrel |
| **Desert** | wind tower, bazaar, caravan inn, observatory, date store, tile house, bath house, water tower | stargazer, tailor, camel | rug roll, clay jar, camel, melon |
| **Snowtown** | ski lodge, bakery, toboggan house, sauna, cable-car station, toy shop, igloo hotel, post office | skier, toymaker, husky | ice block, stove, sled, penguin |
| **Jungle** | treehouse, orchid house, rope-bridge inn, drum hall, fruit bar, frog spa, zip-line tower, river school | botanist, drummer, sloth | log, drum, giant fruit, tortoise |
| **Candy Town** | gingerbread house, jelly tower, doughnut shop, lolly mill, cake hall, cocoa works, macaron flats, ice-cream parlour | confectioner, gummy bear | cake tier, doughnut, jelly, wafer |
| **Moon Base** | dome, rocket garage, greenhouse, crater café, radar house, robot school, star hotel, moon cinema | astronaut, robot, alien | tank, rover, crate of cheese, satellite dish |

- **Everyday loads** used everywhere: crate, piano, sofa, fridge, plank, L-frame, water tank, bed, bookcase, cow.
- **District gates** by total stars: start from 0 / 20 / 40 / 60 / 80 / 100 (hc15's tuned gates) and tune with `simulate.ts`. Then Encore rounds.
- Buildings are invented and general in style, never a real landmark. Districts are places to visit, not real cultures as costumes.

### Shop, Daily, rhythm
- **Shop** (after level 20): cranes (classic yellow, harbour red, robot arm, giraffe), hooks, skies. Looks only. Each finished district gives a crane.
- **Daily Lift** (after level 20): one tower for everyone each UTC day, Laser Guide only, with a streak, calendar, share text and one ad retry.
- **Rhythm:** every 5th level a Breather, every 10th a **Tricky tower** (×2 coins), every 50th from 150 a **Skyscraper** (16 loads).
- **Struggling players:** a free Laser Guide after 2 restarts (1 if struggling); an easier version after 3 (slower swing, wider window, ★ only).

### Tutorial (levels 1–20, hand-picked)
| Level | Teaches |
|---|---|
| 1 | Three crates and a roof: "Tap to drop" (cannot be lost) |
| 2 | A plank half off the edge, then a crate on its other end: **counterbalance straight away** |
| 3 | The spirit level: "Keep the bubble in the green" |
| 4 | The piano: "The dot is the heavy end" |
| 5 | A Breather; the first cow |
| 6–7 | Perfect drops lock; the skyline and residents |
| 8 | Laser Guide unlocks |
| 9–11 | Hard hats, topples and Rewind; L-shapes |
| 12 | Wind |
| 15 | Slow Swing unlocks |
| 13–14, 16–20 | Practice; shop and Daily open after 20 |

---

## 7. Levels

### What a level holds
```
Level = { seed, base width, loads[{ shape, size, mass, heavy point, friction, kind }], topper, swing { period, reach }, wind, barge, window, D, tag }
```

### Generator (every level checked by a builder bot)
1. Pick a base, a queue of loads for the level's difficulty and district, and a topper. No two level queues match (seeded).
2. **The bot plays it in the same physics:** for each load it tries landing spots, looks ahead over the queue, and drops at the best one.
3. **Accept only if** the bot finishes with no hats lost when it's exact, **and** in at least 3 of 4 runs with realistic timing errors.
   Levels must also need judgement: a player who always drops in the middle should lose hats on most levels past 20.
4. Levels are made in a worker while you play, like hc11–hc15.

### Difficulty
| Lever | Range |
|---|---|
| Loads | 4 → 13 (16 on Skyscrapers) |
| Swing period | 2.6 s → 1.5 s |
| Perfect window | ±7% → ±4% of the tower's width |
| Load oddness (uneven weight, L and wedge shapes) | none → most of the queue |
| Base width | wide → narrow |
| Specials | none → two kinds mixed |

**D is measured, not guessed:** it comes from the **largest timing error the bot can make and still finish**, in milliseconds.
**Target:** `D_target(n) = 3 + 14·(1 − e^(−n/180))` to start, refitted to where the levers top out.

---

## 8. Look and sound (toy-block city)

- **Pieces:** chunky, glossy painted toys with rounded edges, a bright highlight and a soft shadow. Saturated colours, dark outline-free shapes.
- **Side view, 2D canvas.** The camera follows the top of the tower and pulls back for the finished building.
- **Sky:** climbs with you: fresh morning, blue noon, coral sunset, starry night. Each district has its own palette and background silhouettes.
- **Crane:** a friendly toy crane with a face-like cab; the rope strains and squeaks with heavy loads.
- **Buildings and residents** come from two kits (walls, roofs, windows, signs; heads, hair, hats, animals), so 48 of each stay affordable.
- **Sound:** wooden clonks pitched by weight, a creak as it leans, a bright click and rising note for perfects, a piano that plays a
  wrong chord when it lands, a moo. A topple is a comic clatter. Music: a bouncy toy-xylophone loop.
- **Colour-blind help:** the spirit level uses position and marks, not only green; slippery loads have shine stripes, live loads move.

## 9. Mobile app

The usual Capacitor shell: portrait, AdMob, consent, tamper-checked saves, haptics (a thud by weight, a crisp click on a perfect, a rumble
on a topple), `crane_*` product IDs, opt-in Daily reminder. App ID `com.quarkade.craneday`.

---

## Build notes

### Build order (the physics comes first)
1. **Prototype in Node:** loads, drops, settling, topple rule, builder bot, with pictures of finished towers. **Go / no-go check** before any view work:
   - Do towers of 10 loads **stand still**, without jitter or slow creep?
   - Does counterbalancing beat "always the middle" clearly?
   - Does the same level and taps give the same result every time?
   - Is a level checked in about a second?
2. Generator and tutorial, then the view, controller, skyline, shop and Daily.
3. v1.0 as usual, including gameplay videos.

### Physics
Compare a small MIT-licensed 2D engine (planck, a Box2D port) with a small one of our own in the prototype, judged on stable stacks, size and
repeatability. Fixed time steps, nothing tied to frame rate, so the bot, the Daily and Rewind (saved states) all agree with play.

### Reuse
- **forge:** drivers, `SaveSlot`, sound, i18n, UI shell, ads, shop, Daily, settings, coach, app extras, build and video tools.
- **From hc15:** halls (→ districts), items kit with poses, 2D canvas view, star gates, `simulate.ts`, press composer, short-window cards.
- **From hc12–hc14:** bot-checked levels with shaky replays.
- **New:** physics, loads, spirit level, builder bot, Rewind, building and resident kits.

### Main risks
- **Unstable stacks** make it feel unfair. Hence step 1; locking after perfects also helps.
- **Judged a Tower Bloxx copy.** Odd loads from level 2, no plain floors, and store art that leads with the piano and the cow.
- **The biggest art job so far:** 48 buildings, 48 residents, about 34 loads. v0.1 ships two districts; the rest follow in v1.0.

### Decisions made (2026-12-28)
- **Core: odd loads, real balance.** One tap drops; weight and shape matter; aim off-centre to counterbalance.
- **Fail rule (your mix): three hard hats, or a topple ends it at once.** One Rewind ad per level covers both.
- **Look: toy-block city.**
- **Meta (your mix): a skyline tour where residents move in**, 6 districts × 8 buildings, one resident each.
- **Name: Crane Day** (kept from the catalog; you weren't asked again). Suggested app-store subtitle: "Crane Day: Wobbly Towers". No trademark search done;
  check again before release.

### My additions, not asked for (say if you'd rather not)
- The spirit level that shows balance: without it, off-centre aiming would be guesswork.
- Loads fall straight down, with no sideways drift, which is gentler than some rivals.
- ★★★ needs half the drops to be perfect, and gives the resident a party outfit.
