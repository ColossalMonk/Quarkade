# hc11 · Shave & Shape — Design

> Status: **Approved** (2026-12-11). **v1.0 built** (2026-12-11): see `BUILD.md`. Build order: **11th**. Effort: **M** (the carving grid, its mesh and the chunk drop are new; scoring, the shop and the store kit are reused). Name: **Shave & Shape** (catalog title, kept; see Decisions made).
>
> Route: **Open**. CrazyGames first, then Playgama, GameDistribution, GamePix, GameMonetize and YouTube Playables.

**Sources for this design:** a 2026-12-11 search of soap cutting and carving games:
- **Soap cutting is proven on mobile:** CrazyLabs' [Soap Cutting](https://apps.apple.com/us/app/soap-cutting/id1487932387) shows about 4.6★ from 413K ratings. Its reviews praise the calm and the sound, but complain about an ad after every level and that the play is shallow: you swipe and little cubes pop off.
- **Close relatives:** [Oddly Satisfying Soap Cutting](https://apps.apple.com/us/app/oddly-satisfying-soap-cutting/id1437707952) (an ASMR mini-game bundle, 2.0★) and [Soap Loop](https://apps.apple.com/dk/app/soap-loop/id6751044993) (scrape soap into cubes, then sort them into boxes).
- **On the portals:** no soap carving game turned up on Poki. CrazyGames has [Carving Madness](https://www.crazygames.com/game/carving-madness) (a wood-carving clicker) and [Dalgona Candy Honeycomb Cookie](https://www.crazygames.com/game/dalgona-candy-honeycomb-cookie-kam) (trace a shape out of a cookie without breaking it).
- **The gap:** a soap game with a real goal. Carve a shape that's scored, with a fail state (cracks), chunks that drop off, and hidden layers that make every bar a reveal.
- **Name:** no game called "Shave & Shape" turned up. The nearest names are barber games (Shave Me!, Crazy Shave, Shaverino).

---

## 1. Concept

**The game in one line:** A chunky bar of soap sits on a sunny bathroom bench with a dotted outline on top. Shave it down to the shape: curls peel off, whole corners drop away, and stripes, swirls and glitter appear inside. Cut past the line and the soap cracks.

**Thumbnail idea:**
- A thick pink-and-lilac striped soap bar, half carved into a fish. The cut walls show rainbow layers inside.
- A long curl of soap peeling off under a little carving knife, with a chunk of soap tumbling off the edge of the bench.
- A wrapped soap with a ribbon on a little shop shelf in the corner. No text.

**What it should feel like:**
1. **"Oddly satisfying."** A soft *shhk* as the blade shaves, curls that spiral off in the soap's colours, and the *thunk* of a whole corner falling away once you've cut round it.
2. **Steady hands.** The closer you shave to the line, the better your match %, but go past it and the soap chips and cracks. Fast far from the line, careful near it.
3. **"What's inside this one?"** Every soap type hides something: layers, marbling, confetti, a galaxy, a little charm. Every finished soap is wrapped and goes on your shop shelf.

**Trend it rides:**
- **Soap cutting and "oddly satisfying" videos,** which keep showing up in short-video feeds.
- **Carving and tracing games** (Dalgona-style "don't break it" cutting).

**How it differs from what already exists:**
- **A shape to match and a score:** a target outline, a live match %, and stars, not endless swiping.
- **Cracks:** cut into the shape and it chips; three cracks and the bar breaks.
- **Chunks drop off:** cut a channel round a corner and the whole piece falls away, so planning your cuts saves time.
- **Hidden layers** make each new soap type a surprise.
- **A soap shop** where your finished soaps line the shelves.

**Length:** a level takes 20–60 s. A session is 8–12 levels (5–10 min). A shelf takes about 10 levels.

---

## 2. Art assets

**Visual approach:** a perspective three.js scene, as in Marble Junction. The camera looks down at the bench at about 40°, so both the top of the bar and the walls of each cut are in view. Everything is made in code.

| Element | How it's made |
|---|---|
| **Bench** | A tiled bathroom counter (tile shader with grout lines), a soft window light from one side, a plant and a soap dish out of focus at the edges |
| **Soap bar** | An occupancy grid (about 160 × 200 cells) turned into a mesh: a marching-squares outline, extruded to the bar's depth, with a rounded bevel on the top edge. It's rebuilt as you carve (only around the stroke) |
| **Inside the soap** | One soap shader that colours by 3D position, so the walls of each cut show what's inside: layers (bands by height), marbling (swirled noise), confetti (dots), ombre, glitter (sparkle), citrus rings, a two-tone core. The top face is waxy and glossy, with a soft rim light |
| **Target outline** | A dotted line drawn on the top face (a decal from the target's distance field), which glows green where you've matched it and red at a chip |
| **Blade** | A small carving knife (shop skins: wooden spatula, wire loop, gold knife). On touch it sits a little above the finger so the finger never hides the cut |
| **Shavings** | Curled ribbon meshes (instanced, up to about 150), coloured by the layers they came from, that spiral off along the stroke and settle on the bench |
| **Chunks** | When a piece of soap is cut free, it becomes its own extruded mesh and tumbles off the bench with a bounce |
| **Cracks** | A jagged line in the soap shader spreading from the chip, with a small puff of soap dust |
| **Finish** | A polish sweep (a shine passes over), a little stamp on top, then the soap is wrapped in paper with a ribbon and slides onto the shop shelf |
| **Shop shelves** | Drawn with three.js: wooden shelves with the wrapped soaps you've made, empty spots as dotted outlines |

### Asset list
| Asset | Source | Size |
|---|---|---|
| Counter, soap, outline and crack shaders | Written in GLSL | Code |
| 48 shelf shapes plus about 80 extra shapes | Polygon paths in `shapes.ts` (text data) | ~25 KB |
| Soap types: name, colours, pattern, rarity | `soaps.ts` (text data) | ~4 KB |
| UI kit and icons | forge UI plus Kenney (CC0), recoloured in soft pastels | ~150 KB |
| Font | Baloo 2 (OFL), already in the repo | ~40 KB |
| Sound and music | WebAudio (forge `Synth`, plus a calm "spa" `SongSpec` for `Music`) | Code |

**Sound:**
- a soft scraping *shhk* while shaving: filtered noise whose loudness and pitch follow how much soap is coming off
- a crumbly *thunk* when a chunk falls, and a little skitter as it lands
- a sharp tick and crackle at a chip, and a deeper crack and crumble when the bar breaks
- paper rustle and a ribbon *zip* when the soap is wrapped, and a little bell as it goes on the shelf

**Music:** forge `Music` with a slow, airy spa loop (soft marimba, pads).

**Thumbnails and store art:** `?press=1` renders the hero shot at every portal size.

**Size budget:** about 0.8 MB initial download.

---

## 3. How ads will work

The same forge policy as the other games (`AdBudget`, `interstitialDue`, `buyCard`).

**Interstitial ads:**
- **Shown:** on the level-complete "Next" button.
- **Never shown:**
  - in levels 1–5
  - in the middle of a level
  - after a shelf is finished
  - right after a rewarded ad
- **How often:** every 3+ levels, at least 90 s apart (fewer than Soap Cutting's every-level ads, its top complaint).
- **App "Remove ads":** turns interstitials off.

**Power-ups (coins or one rewarded ad):**

| Item | Coins | One ad gives | Ad limit |
|---|---|---|---|
| 📐 Guide Lines | 100 | 1 | 1 / level |
| 🖐 Steady Hand | 150 | 1 | 1 / level |
| 🔪 Rough Cut | 200 | 1 | 1 / level |
| 🧽 Sponge | 250 | 1 | 1 / level, 5 / day |

**Other rewarded ads:**

| Placement | What the player gets |
|---|---|
| The bar breaks (3 cracks) | The soap is mended: the last crack is patched (its chip filled back in) and play goes on (once per level) |
| Pre-level boost | Start a Showpiece or Grand Carve level with free Guide Lines |
| Double coins | 2× the coins on the win screen |
| Daily retry | Once per day |

**Rules and caps:**
- At most 3 rewarded ads per level and 20 per day.
- Rewarded buttons use 🎬, aren't green, and always sit next to a plain button.

**Free allowance:**
- 3 free uses of each power-up when it unlocks.
- 1 random power-up for each finished shelf.
- Guide Lines for every 7-day streak.

**Portal SDK events:** gameplay start and stop around each level and each modal. A "happy time" when a soap is carved to ★★★, and when a shelf is finished. Mute and pause follow the host.

---

## 4. Gameplay and progression

### Controls
- **Drag across the soap** to shave. The blade cuts a groove the width of its tip wherever it passes, all the way through the bar.
- On touch the blade tip sits about 60 px above the finger (shown by the knife), so the cut point is always visible. With a mouse it's at the pointer.
- **Done ✓** appears once your match reaches 70%. Tap it to finish, or keep shaving for more stars. The level also finishes by itself when no soap is left to remove.
- **Desktop:** drag with the mouse; Enter = Done; Q/W/E/R use power-ups.

### The rules
1. **The bar:** a thick rectangle of soap (its size and depth set by the level) with the **target shape** drawn on top as a dotted outline. The shape is always one connected piece.
2. **Shaving:** the blade removes soap under its tip. Curls peel off along the stroke.
3. **Chunks drop:** any piece of soap that is no longer joined to the target shape falls off the bench. Cut a channel round a corner and the whole corner goes at once.
4. **The line:** just inside the outline there's a thin **safe band** (wider early on, thinner later). Shaving into the band costs a little match % (a *nick*) but nothing else, and the blade glows amber as a warning.
5. **Cracks:** cutting deeper than the band **chips** the shape: a crack spreads from the chip, and the blade bounces off the shape for the rest of that stroke (one crack at most per stroke). **Three cracks and the bar breaks:** the level is lost. Retry, or watch an ad to mend it (once per level).
6. **Match %:** how much of the extra soap is gone and how much of the shape is still whole: `match = 1 − (soap left outside the shape + shape cut away) ÷ shape area`, shown live.
7. **No undo:** a cut can't be taken back (that's what the Sponge is for), so cracks matter.
8. **Every level can reach 100%:** the generator checks that the blade fits into every corner of the extra soap, and any sliver it can't reach doesn't count against you.

### Specials (each introduced alone, with a tip and the coach's pointing hand)
| Level | Special | What it does |
|---|---|---|
| 12 | **Holes** | The shape has a hole in it (a donut, a ring, a heart with a window). Cut round the inside and the plug pops out |
| 25 | **Charms** | A little charm (a rubber duck, a gem, a shell) is hidden in the extra soap and shows through as you get close. Cut it free without touching it for bonus coins; it decorates that soap on the shelf. Nicking it chips the charm but costs no crack |
| 45 | **Pumice pebbles** | Hard bits in the soap that the blade can't cut. Cut round them and they drop out with their chunk |
| 61 | **Mirror blade** | The blade cuts on both sides of a symmetry line at once. Half the work, but a crack on one side cracks both |
| 91 | **Turn the bar** | After you carve the front outline, the bar turns a quarter and you carve the side outline too. The finished soap is a real 3D shape (where the two outlines meet) |

### Power-ups
| Power-up | Unlocks | What it does | Problem it solves | Stars |
|---|---|---|---|---|
| 📐 **Guide Lines** | Level 8 | Shows the best cuts: arrows along channels that drop the big chunks, and the safe band drawn wider so you can see it (the catalog's ad reward) | "Where do I start?" | None |
| 🖐 **Steady Hand** | Level 15 | For 15 s the blade slides along the line instead of cutting past it | A tricky curve or corner | Caps the level at ★★ |
| 🔪 **Rough Cut** | Level 25 | Every bit of soap more than a blade's width from the line drops off in one go | A big bar with lots to remove | None (the fine work near the line is still yours) |
| 🧽 **Sponge** | Level 40 | Undoes the last stroke: the soap, any chip and its crack come back | A crack you regret | None |

### Win, stars, coins
- **Stars by match:** ★ at 70% (pass), ★★ at 85%, ★★★ at 95%. Cracks don't cost stars directly, but each chip lowers your match.
- Steady Hand caps the level at ★★; playing on after an ad mends a broken bar gives ★ only.
- **Coins:** the shared formula (base 6, +3 per star, a difficulty bonus, +25% first try, ×2 Showpiece, +100 Grand Carve). Each charm freed whole: +20.

### Progression
- **The soap shop (the main goal):**
  - **Six shelves, 8 soaps each:** Garden (leaf, tulip, daisy, mushroom, acorn, bee, snail, butterfly), Seaside (fish, shell, starfish, whale, crab, octopus, anchor, seahorse), Pets (cat, puppy, bunny, duckling, hamster, turtle, parrot, hedgehog), Sweet Treats (cupcake, ice cream, donut, lollipop, cherries, pear, strawberry, cookie), Sky (moon, star, cloud, rainbow, sun, rocket, ringed planet, comet) and Legends (ornate: dragon, unicorn, crown, castle, phoenix, mermaid, griffin, lucky cat).
  - **Each chapter of about 10 levels fills one shelf:** 8 of its levels are that shelf's soaps; the others are a Breather and a Showpiece. Each soap sits on the shelf wrapped and shows your best stars; re-carving it later can raise them.
  - A finished shelf unlocks **new soap types** and opens the next shelf. Shelves are also gated by total stars (0 / 60 / 150 / 250 / 360 / 480). After all six, **Encore** shelves follow (gold-leaf versions of the same shapes in rare soap types).
- **Soap types ("scents"):** Milk & Honey (plain cream), Lavender Layers, Mint Swirl, Strawberry Confetti, Ocean Ombre, Citrus Slice (rings), Rose Petal, Charcoal Core (two-tone), Rainbow Loaf, Honeycomb, Galaxy Glitter and Clear Glycerin (see-through, a little easier because the outline shows inside). Levels draw their soap from the types you've unlocked, so new types turn up in play.
- **Shop** (after level 20):
  - Soap types not yet won from shelves, for coins
  - Blades: carving knife, wooden spatula, wire loop, gold knife (cosmetic; the cut is the same)
  - Wrapping: kraft paper, polka dots, floral, gold foil
  - Benches: bathroom counter, market stall, spa stone
- **Daily Bar** (after level 20):
  - The same shape and soap for everyone each UTC day. Only Guide Lines, no other power-ups.
  - Streak, a calendar of tiny wrapped soaps, share text ("🧼 Daily Bar · 97.4% · 🔥 12"), one rewarded retry a day.

### Tutorial (levels 1–20, hand-made)
Teaching uses forge's coach (tips, the hand on the first move, unlock cards).

| Level | Teaches |
|---|---|
| 1 | A square target with one strip of extra soap: "Drag to shave it off" (the hand shows the drag); the strip drops off |
| 2 | A circle: shave round a curve |
| 3 | The line: "Stay outside the dotted line. Cut past it and the soap cracks" |
| 4 | Chunks: "Cut a channel and the whole corner drops off" |
| 5 | Match % and stars: "95% for ★★★" |
| 6 | Done: "Stop when you're happy, or keep shaving" |
| 7 | The shop shelf: "every soap you carve goes on your shelf" |
| 8 | Guide Lines unlock |
| 9–11 | Layered and swirled soap (the first reveals), a heart and a leaf |
| 12 | Holes (a donut) |
| 13–14 | Practice |
| 15 | Steady Hand unlocks |
| 16–19 | Practice; thinner safe band, a bigger bar |
| 20 | The Garden shelf's last soap; shop and Daily open |

---

## 5. Infinite levels and level progression

### What makes up a level
```
Level = {
  bar:      width, height, depth (in cells), soap type
  shape:    polygon paths (outer + holes), position, scale, rotation; for Turn the bar, a side outline too
  blade:    tip radius (cells)
  band:     safe band width (cells)
  specials: charms (shape, position), pumice (positions), mirror axis
  reach:    the extra soap the blade can actually reach (the morphological opening by the blade's disc); slivers it can't reach are ignored when scoring
  D, tag
}
```

### Generator (always 100% possible)
1. **Pick a shape:** in a shelf chapter, that shelf's soaps; otherwise from the full library (48 shelf shapes, about 80 extras) or a **made shape**: a union of rounded primitives (circles, capsules, rounded polygons), a superformula blob, or a mirrored doodle.
2. **Transform:** scale to the bar (a set margin of extra soap all round), a small rotation, maybe a mirror.
3. **Check it's carvable:**
   - the blade fits into every notch of the extra soap, or the unreachable slivers are under 1% of the shape's area (otherwise scale the shape up or shrink the blade)
   - the shape's thinnest neck is at least 3 × the band (so a careful player can't crack it by accident)
   - for Turn the bar, both outlines and their intersection are checked the same way
4. **Place specials:** charms and pumice only in extra soap, at least a blade's width from the line; the mirror axis only on shapes that are symmetric.
5. **Rate:** D combines shape complexity, the blade-to-detail ratio, the band, how much soap there is to remove, and specials.

### How difficulty increases over time
**Seven levers:**

| # | Lever | Range | What the player feels |
|---|---|---|---|
| 1 | **Shape complexity** | Square, circle → stars, animals, ornate legends | Longer, twistier outlines |
| 2 | **Detail vs blade** | Big soft curves → tight notches and narrow necks | Precision |
| 3 | **Safe band** | Wide → thin | Less room for error |
| 4 | **Extra soap** | A thin margin → a big bar | More to plan and remove |
| 5 | **Holes** | None → one or two | Inner cuts |
| 6 | Pumice and charms | None → several | Cuts to plan round |
| 7 | Specials | Mirror blade, Turn the bar | Variety and constraints |

**Difficulty score:**
```
D = 2·complexity + 3·detail + 2·(1/band) + 0.5·extraSoap + 1·holes + 0.5·(pumice + charms) + 1.5·specials
```
where complexity = perimeter² ÷ (4π · area) − 1 (0 for a circle), and detail = blade radius ÷ the shape's smallest feature.

**Target curve:** `D_target(n) = 3 + 14·(1 − e^(−n/180))`. It rises fast early and flattens around level 400. The generator picks a percentile of rated candidates.

**Rhythms:**
- **Shelf chapters** of about 10 levels: easy to start, ending on a **Showpiece** (a Tricky soap, ×2 coins).
- Every 5th level is a Breather, every 10th a Showpiece, and every 50th after 150 a **Grand Carve** (a big two-sided bar).

**Timeline:**

| Levels | Shapes | Band | Bar | New |
|---|---|---|---|---|
| 1–20 | Squares, circles, hearts, leaves, Garden | Wide | Small | Guide Lines (8), holes (12), Steady Hand (15) |
| 21–44 | Seaside, Pets | Wide → medium | Medium | charms (25), Rough Cut (25), Sponge (40) |
| 45–89 | Sweet Treats, Sky | Medium | Medium | pumice (45), mirror blade (61) |
| 90–200 | Legends, then Encore | Medium → thin | Medium → large | Turn the bar (91), Grand Carves (150) |
| 201–400 | Everything mixed | Thin | Large | — |
| 400+ | Everything | Thin | Medium → large | **plateau:** variety, not extra difficulty |

**Adjusting difficulty when a player struggles** (as in the other games):
- Free Guide Lines after 2 restarts (after 1 for struggling players).
- An easier version after 3: the same shape with a wider band and a smaller bar (★ only).
- The pre-level boost before Showpiece levels.

**Daily seed:** `generateDaily(UTC date)`: a mid-curve shape (about D 10) in a rare soap type, the same for everyone.

---

## 6. As a mobile app

The same Capacitor shell as the other games (forge `app` driver and `app-extras`).

| Area | Plan |
|---|---|
| **Wrapper** | Capacitor 8 with AdMob, Google's consent form, Apple's tracking prompt, Preferences saves (tamper-checked) and Haptics |
| **Orientation** | Portrait. The bar fills the middle; match %, cracks and stars at the top; power-ups and Done at the bottom |
| **Touch** | The blade tip sits above the finger. A stroke is sampled at every pointer event and joined with capsules, so fast strokes never skip |
| **Haptics** | A light, quick tick while shaving (faster as more soap comes off), a soft thud when a chunk drops, a sharp double tap at a chip, a heavy buzz when the bar breaks |
| **Performance** | Only the part of the mesh near the stroke is rebuilt; shavings are instanced and capped. 60 fps on a 2021 mid-range Android |
| **In-app purchases** | Remove ads, coin packs, power-up bundle, starter pack, all cosmetics (`shaveshape_*` IDs) |
| **Notifications** | Opt-in Daily Bar reminder |
| **Store listing** | Keywords: soap cutting, carving, satisfying, asmr, relaxing, sculpt, shape, oddly satisfying. Screenshots: a curl peeling off a layered bar, a chunk dropping, a finished soap with a charm, the shop shelves |
| **Compliance** | Rated Everyone, target audience 13+, privacy policy from the template |

---

## Build notes

### Reuse
- **forge:** everything the first ten games used: drivers, the tamper-checked `SaveSlot`, Synth/Music, i18n, tweens, the UI shell, `AdBudget`, buy card, shop, Daily, settings, coach, app extras and `build-all`.
- **From the earlier games:**
  - Marble Junction's perspective camera, lighting and press staging
  - Catnap Shuffle's collection pages (album → shelves), star gates and fail-state flow (a cat wakes → the bar breaks)
  - Snug Bento's drag input; the editor shell, press composer and store kit
- **New for this game:**
  - the carving grid with capsule strokes, the safe band and crack detection
  - flood fill for dropped chunks, and the marching-squares mesh with a bevel
  - the soap interior shader, the curl and chunk effects, and the wrap-and-shelve finish

### Key implementation decisions
- **Carving is a grid, not physics:** the bar is a byte grid of cells (empty, soap, pumice, charm). A stroke stamps capsules between pointer samples. After each stroke, a flood fill from the shape's cells finds the pieces that have come loose; they turn into falling chunk meshes and leave the grid.
- **Scoring is exact and cheap:** the target is rasterised once into the same grid, together with the safe band and the "reachable" mask. Match % is two counters kept up to date as cells change.
- **Levels are tiny and generated on the fly:** a level is a shape ID or a short path plus a few numbers, and generating one takes milliseconds, so there are no level packs (like Marble Junction).
- **Turn the bar** keeps a second grid for the side outline. The visible soap is where both extrusions meet, drawn by a raymarching shader that samples both grids (only on those levels).
- **Colour-blind safe:** the outline is dotted, a nick is amber with a dash pattern and a chip is red with a crack line, so nothing relies on colour alone.

### Decisions made (2026-12-11)
- **Carving: shave to an outline.** Drag to shave a thick bar down to a dotted 2D outline (any shape, lots of variety). Not a turntable lathe (round shapes only) and not straight slices.
- **Fail rule: cracks.** Cutting past the safe band chips the soap; three cracks break the bar and the level is lost, with a rewarded mend once per level. Stars by match %.
- **Look: hidden layers.** Pastel soap with stripes, swirls, confetti or glitter inside that show as you cut, on a sunny bathroom bench.
- **Meta: soap shop shelves,** 6 shelves × 8 soaps, star-gated (§4 Progression).
- **Name: Shave & Shape** (kept from the catalog).
  - **Name check (2026-12-11):** no game called "Shave & Shape" turned up.
  - **Close:** Soap Cutting (CrazyLabs), Oddly Satisfying Soap Cutting, Soap Loop, and barber games (Shave Me!, Crazy Shave, Shaverino).
  - On app stores, use a subtitle such as "Shave & Shape: Soap Carving" so "shave" doesn't read as a barber game.
  - Check again before release.

### Open questions
- **Blade size:** one fixed tip per level keeps it simple. If carving near the line feels slow in testing, let a slow drag shave a thinner groove than a fast one.
- **Turn the bar (level 91)** is the most work (the raymarched intersection). If it doesn't read well on a small phone, swap it for **Stencil** levels: two outlines on one face in different soaps, carved in turn.
