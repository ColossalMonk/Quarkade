# hc15 · Thaw Out — Design

> Status: **Approved** (2026-12-24); v1.0 built, see `BUILD.md` for where the build differs. Build order: **15th**. Effort: **S–M** (the crack rules, the solver and the ice shader are
> new; the meta, ads, store kit and video recipe are reused). Name: **Thaw Out** (catalog title, kept; see Decisions made).
>
> Route: **Open**. (CrazyGames is on hold for now; the other open-route portals follow the usual checklist.)

**Sources for this design:** a 2026-12-24 search of ice games (search results only; none of these were played):
- **Melting games on mobile:** [Flow Fire Frozen Cube](https://apps.apple.com/us/app/id6448035532) (drag a flame, melt the cube, jewels inside) and [Ice Melting](https://apps.apple.com/us/app/id1621732679) (melt as far as you can, upgrade the torch).
- **Ice games in the browser:** [Lost Yeti](https://poki.com/en/g/lost-yeti-html5) on Poki (slide ice blocks to guide a yeti) and [Ice Slide](https://www.crazygames.com/game/ice-slide) on CrazyGames (a sliding puzzle).
- **The gap:** the ones found are about melting or sliding. None is about *where to strike* so the cracks do the work.
- **Name:** no game called exactly "Thaw Out" turned up. Close: Thaw, Wild Thaw (Steam), Thaw Rush (itch.io).

**Keeping it apart from our own games:** Shave & Shape (hc11) is a steady-hand carve and Rinse Reveal (hc12) is a sweep. Thaw Out is a **thinking game with one tap per move**: no dragging, no tool path, no meter to nurse.

---

## 1. Concept

**The game in one line:** Something is frozen in a block of ice. Tap to strike: cracks race along the ice's grain, and when they
close off a chunk it breaks away. Free the item in as few strikes as you can, without a crack reaching it.

**Thumbnail idea:** a glassy blue block on a snowy bench, a baby penguin blurry inside, white glowing cracks shooting out from a
small ice pick, and one big chunk already flying off to show the penguin's face clear and bright. No text.

**What it should feel like:**
1. **The strike.** Tap, a sharp *tink*, and light races along the grain.
2. **The calve.** Two cracks meet, a whole slab groans, slides and shatters on the bench. One tap, big result.
3. **The reveal.** The blur sharpens with every chunk until an animal shakes itself awake or a treasure gleams.

**Trend it rides:** dig-it-out and excavation clips, ice-breaking ASMR.

**Length:** a block takes 3–10 strikes, 15–45 s. A hall takes about 10 levels.

---

## 2. Rules (exact)

### The block
- The ice is cut into **cells** by its **grain**, a visible network of faint lines (a relaxed Voronoi pattern, 18–60 cells).
  Grain lines meet at **joints**.
- The item covers a group of cells in the middle. Its outline is always visible, blurry while covered by ice.

### A strike
1. **Tap a joint** (the nearest one is picked). Joints on the item's outline can't be struck.
2. The strike has **force F** (usually 3). Cracks leave the joint along **every** grain line that touches it.
3. A crack uses 1 force per line. At the next joint it carries on along the line that turns **least**; if two are within
   5°, it takes the one further from the item. It stops when its force runs out, or when it reaches the block's edge, an existing
   crack or the item.
4. There is **no randomness**. The same tap always gives the same cracks.

### Preview
- **Press and hold** shows exactly where the cracks will run, in dotted light, and marks any chunk that will fall. Slide to
  another joint to compare; **let go to strike**; slide off the block to cancel. A quick tap strikes at once.
- So every mistake is a choice, never a surprise. The challenge is planning several strikes ahead.

### Chunks
- After the cracks stop, cells still joined by uncracked grain lines form pieces. The **largest** piece is the body of the
  block. **Every other piece that touches open air falls off.** A piece closed in on all sides stays until something opens it.
- The item doesn't hold on to the ice: a piece beside it falls like any other.
- When **no more than a fifth** of the ice is left, the rest shatters and the item is free. (Tune in the prototype.)

### Hearts
- A crack that **reaches the item's outline** hits it: **−1 heart** (once per strike, however many cracks touch it). There are **3 hearts**. At zero the
  item is damaged and the level is lost: retry, or watch an ad once per level to **repair one heart** and play on.
- "Damaged" is gentle: a find goes back to the workshop, an animal curls up and stays frozen. Nothing is ever hurt on screen.

### Stars
- Based on strikes against the solver's best plan (**par**): ★★★ at par + 0–1, ★★ at par + 2–3, ★ for freeing it at all.
- Each heart lost costs one star (never below ★). **Undo is free and unlimited**, and gives back the strike and the heart;
  undoing 3 or more strikes in a level caps it at ★★, so previews stay worth using.

---

## 3. Specials (each introduced alone, with a tip and the coach's pointing hand)

| Level | Special | What it does |
|---|---|---|
| 12 | **Frosted ice** | Cloudy cells hide their grain lines until a neighbouring chunk falls |
| 25 | **Air bubbles** | A crack that reaches a bubble bursts it, sending a fresh force-2 crack along every line there |
| 45 | **Old blue ice** | Dark, tough lines cost 2 force to crack |
| 61 | **Two items** | Two things in one block, with shared hearts; free both |
| 91 | **Deep freeze** | Cracks that didn't free anything heal after 3 strikes, so plan them close together |

**If one doesn't work in testing:** swap Deep freeze for **Loose snow** (a snow-capped side that no strike can start from).

## 4. Power-ups

| Power-up | Unlocks | Coins | What it does | Stars |
|---|---|---|---|---|
| 🩻 **X-ray** | Level 8 | 100 | Marks the best next strike and shows frosted grain for this level (the catalog's ad reward) | None |
| 🧣 **Padding** | Level 15 | 150 | The next crack that reaches the item does no harm | None |
| 🔨 **Big Hammer** | Level 25 | 200 | The next strike has +2 force | Caps at ★★ |
| 🔥 **Warm Lamp** | Level 40 | 250 | Tap one ice cell on the outside to melt it away | Caps at ★★ |

Each can also be earned with one rewarded ad (once per level; Warm Lamp at most 5 a day). 3 free uses on unlock.

---

## 5. Ads

The same forge policy as the other games.
- **Interstitials:** on "Next" only; never in levels 1–5, mid-level, after a hall is finished or right after a rewarded ad; every
  3+ levels and at least 90 s apart.
- **Rewarded:** a power-up; **repair a heart** (once per level); a free X-ray before Tricky blocks; double coins; one Daily retry.
- **Caps:** 3 per level, 20 per day. Ad buttons use 🎬, aren't green, and always sit next to a plain button.
- **Portal events:** gameplay start and stop around each block and window; "happy time" on a first-try ★★★ and a finished hall.

---

## 6. Progression

### The museum (your mix: finds and animals in every hall)
Six halls, each with **5 finds and 3 animals** on one theme. Freed finds go on a plinth; thawed animals **move into the hall and
wander about** (idle, blink, nap).

| Hall | Finds | Animals |
|---|---|---|
| **Arctic Camp** | compass, lantern, sled, snow goggles, radio | penguin, seal pup, arctic fox |
| **Fossil Hall** | ammonite, dinosaur egg, amber, footprint, giant tooth | baby mammoth, sabre-tooth cub, dodo |
| **Sunken Ship** | anchor, treasure chest, ship's bell, spyglass, bottle ship | turtle, octopus, otter |
| **Toy Attic** | teddy, spinning top, robot, music box, kite | kitten, hedgehog, owl |
| **Lost Kingdom** | crown, goblet, mask, scarab, vase | snake, falcon, desert fox |
| **Space Wing** | satellite, helmet, meteorite, rover, ray gun | space puppy, moon bunny, little green alien |

- **Collecting:** free an item at ★★ or better on a normal level. Eight finish the hall, which gives an **ice pick** skin and
  opens the next (also gated by total stars; start from 0 / 25 / 50 / 80 / 105 / 130 and tune with `simulate.ts`). Then Encore rounds.
- Penguins and polar animals are drawn as general species, never a known character.

### Shop, Daily, rhythm
- **Shop** (after level 20): ice picks, ice tints (glacier, mint, rose, aurora), benches, light. Looks only.
- **Daily Dig** (after level 20): one block for everyone each UTC day, X-ray only, with a streak, calendar, share text and one ad retry.
- **Rhythm:** every 5th level a Breather, every 10th a **Tricky block** (×2 coins), every 50th from 150 a **Glacier** (a huge block).
- **Struggling players:** a free X-ray after 2 restarts (1 if struggling); an easier version after 3 (force 4 where that lowers par, one more heart, ★ only).

### Tutorial (levels 1–20, hand-picked)
| Level | Teaches |
|---|---|
| 1 | One marked joint; one strike frees the lantern: "Tap where the lines meet" |
| 2 | Two strikes close a chunk: "Join the cracks to break a piece off" |
| 3 | Hold to preview |
| 4 | Hearts: "Don't let a crack reach it" (the preview shows a red spark) |
| 5 | A Breather; the first animal (penguin) |
| 6–7 | Stars by strikes; the museum |
| 8 | X-ray unlocks |
| 9–11 | Bigger blocks, three or four strikes; undo |
| 12 | Frosted ice |
| 15 | Padding unlocks |
| 13–14, 16–20 | Practice; shop and Daily open after 20 |

---

## 7. Levels

### What a level holds
```
Level = { seed, grain (points → cells, lines, joints), item(s) + cells, force, frosted[], bubbles[], tough[], freeze, par, D, tag }
```

### Generator (always solvable)
1. Scatter points inside the block's outline, relax them twice, and build the grain. Reject blocks with tiny lines or joints too
   close to tap (**at least 34 px apart on a 375 px screen**, which limits big blocks to about 60 cells).
2. Place the item over the middle cells and add the level's specials.
3. **Solve it:** beam search over strikes, scored by ice removed and cracks that nearly close a chunk, never taking a hit.
   Its shortest plan is **par**, and is replayed through the real rules before the level is accepted. Keep only levels freeable
   **without losing a heart**, with par in the wanted range.
4. **Check it isn't trivial:** a greedy player (always the strike that drops the most ice now) should need more strikes than
   par on harder levels.

Par is "the best the solver found", not a proven minimum, so a player can beat it. That still scores ★★★.

### Difficulty
| Lever | Range |
|---|---|
| Par (strikes) | 1 → 10 |
| Cells | 18 → 60 |
| Room around the item | wide → one cell |
| Gap between greedy play and par | 0 → 4 |
| Specials | none → two kinds mixed |

`D = 0.9·par + 0.05·cells + 1.0·greedyGap + 1.5·tight + 0.8·specials`, fitted with `curve.ts`.
**Target:** start from `2 + 10·(1 − e^(−n/180))` and refit to where the levers top out (as in hc12 and hc14).

---

## 8. Look and sound (glassy blue ice, all drawn in code)

- **Ice:** one shader over the cell mesh: pale-to-deep blue, soft inner light, frost at the edges, tiny bubbles, faint grain,
  bright rims where a chunk has gone. Cracks are white lines with a brief glow that travels as they spread.
- **The item** sits behind the ice, blurred and tinted by it, and sharp where the ice is gone. A blurred copy is made once per
  level, so there is no per-frame blur.
- **Chunks** fall as real pieces: tip, drop, shatter into shards, then fade.
- **Bench:** a snowy workbench at dusk with warm lamp light, so the blue ice stands out. Vivid, not grey.
- **Items:** 48 drawings from the primitives used in hc12, each with a sleeping and an awake pose for the 18 animals.
- **Sound:** a glassy *tink* on the strike, a run of rising ticks as cracks spread, a deep crack and shatter for chunks, a dull
  *thunk* on a hit, a small yawn or squeak when an animal wakes. Music: a soft, bell-like loop.
- **Colour-blind help:** tough lines are double-stroked and bubbles ringed, not only coloured.

## 9. Mobile app

The usual Capacitor shell: portrait, AdMob, consent, tamper-checked saves, haptics (a tick per joint the crack passes, a heavy thud for a
chunk), `thaw_*` product IDs, opt-in Daily reminder. App ID `com.quarkade.thawout`. **Touch:** the finger covers the joint, so the preview
also shows a small magnifier above it.

---

## Build notes

### Build order (the crack rules come first)
1. **Prototype the rules in Node:** grain, strike, chunks, solver, with pictures of solved blocks. **Go / no-go check** before any
   view work: does a normal block have a satisfying 3–6 strike plan, with chunks of several cells and a real difference
   between good and careless play? If not, adjust force, cell count or the "largest piece stays" rule first.
2. Generator and tutorial, then the view, controller, museum, shop and Daily.
3. v1.0 as usual, including gameplay videos.

### Reuse
- **forge:** drivers, `SaveSlot`, sound, i18n, tweens, UI shell, ads, shop, Daily, settings, coach, app extras, build and video tools.
- **From hc12:** drawing primitives and the gallery. **From hc08 and hc10:** solver-with-par checks and undo. **From hc14:** the
  market pages (→ halls), star gates, `simulate.ts`, press composer.
- **New:** grain and crack logic, the beam solver, the ice shader, falling chunks, 48 item drawings with animal poses.

### Main risks
- **The rules may not calve well.** Hence step 1.
- **48 items plus poses is the biggest art job.** v0.1 ships the first two halls (16 items) with the rest following in v1.0.
- **Tapping small joints on phones:** the spacing rule, nearest-joint picking and the magnifier.

### Decisions made (2026-12-24)
- **Chipping: aim the cracks** (strike joints, cracks follow the grain, closed-off chunks fall); not chip-by-chip, not melting.
- **Fail rule: item hearts** (3; a crack reaching the item costs one; repair ad once per level); stars by strikes against par.
- **Look: glassy blue ice** on a snowy bench.
- **Meta (your mix): a museum of finds and frozen animals**, mixed in every hall: 6 halls × (5 finds + 3 animals).
- **Name: Thaw Out** (kept). Suggested app-store subtitle: "Thaw Out: Crack the Ice". No trademark search done; check again before release.

### My additions, not asked for (say if you'd rather not)
- Hold-to-preview and free undo: they make the crack puzzle fair, but also gentler.
- Losing a heart also costs a star.
