# hc13 · Latte Pour — Design

> Status: **Approved** (2026-12-17). Build order: **13th**. Effort: **M** (a small, deterministic 2D milk-on-coffee fluid model is the new part; scoring, meta and the store kit are reused). Name: **Latte Pour** (catalog title, kept; see Decisions made).
>
> Route: **Open**. CrazyGames first, then Playgama, GameDistribution, GamePix, GameMonetize and YouTube Playables.

**Sources for this design:** a 2026-12-17 search of latte-art and pouring games:
- **No hypercasual latte-art game on the portals:** nothing on Poki; CrazyGames' coffee games are block puzzles and idlers ([Coffee Color Blocks](https://www.crazygames.com/game/coffee-color-blocks), [Coffee Idle](https://www.crazygames.com/game/coffee-idle)).
- **Latte art lives inside bigger sims:** [Coffee Game](https://dinogame.gg/games/coffee-game/) (a browser espresso bar with heart, tulip and rosetta guides), [Good Coffee, Great Coffee](https://venturebeat.com/business/after-pizza-tapblaze-launches-good-coffee-great-coffee-on-mobile/) (TapBlaze café story), [Perfect Coffee 3D](https://kwalee.com/fun-games/perfect-coffee-3d), [Latte Academy 3D](https://apps.apple.com/us/app/id1492996538).
- **Closest on mobile:** [Latte Art Game](https://apps.apple.com/us/app/id6761272317) (iPad, match target designs for stars, a simulation rather than hypercasual) and pour-to-the-line games ([PourPurr](https://apps.apple.com/mx/app/pourpurr/id6753549593), [Kitty Cocktails](https://apps.apple.com/bm/app/id1446371520?l=en-gb)).
- **The gap:** a short, one-input game where the milk really flows and the skill is the pour itself, with a card to match, a cup that fills, spills to avoid, and café regulars to win over.
- **Name:** no game called "Latte Pour" turned up (nearest: Latte Throwdown, a board game; Latte Rush, a jam game; Pour Decisions on Steam).

---

## 1. Concept

**The game in one line:** A regular hands you an order card with a heart, a tulip or a rosetta on it. Hold to pour steamed milk into the espresso and steer the stream: a still pour blooms a white blob, a wiggle lays down rosetta leaves, a pull-through draws the heart. Fill the cup without spilling and match the card.

**Thumbnail idea:**
- A ceramic cup seen from above on a warm wooden counter, glossy brown crema with a crisp white rosetta half-drawn, the milk jug's spout and a thin white stream entering from the top right.
- An order card beside the saucer with the target design, and a smiling regular's face peeking from the card's corner. No text.

**What it should feel like:**
1. **The pour.** Milk sinks, then blooms white on the crema; the wiggle makes leaves ripple; the pull-through snaps a heart into shape. Small, smooth and always moving.
2. **A steady hand.** The cup only holds so much, and pouring near the rim or whipping the jug around spills. Calm, deliberate strokes win.
3. **Regulars who come back.** Each café has its regulars with their favourite drinks; serve them well and they join your album, and the design goes up on the menu board.

**Trend it rides:**
- **Café and coffee content** (latte art clips, barista videos), steady on short-video feeds.
- **"Oddly satisfying" fluid** clips: milk swirling into coffee.

**How it differs from what already exists:**
- **The milk really flows** (a small fluid model), instead of tracing a stencil.
- **Scored against a card** that was itself made by a pour in the same model, so every design is reachable.
- **Spills and a filling cup** give each pour a limit and a clean fail state.
- **Café menus and regulars**: a collection with faces, not just a list of patterns.

**Length:** a cup takes 15–40 s. A session is 10–15 cups (5–10 min). A café takes about 10 levels.

---

## 2. Art assets

**Visual approach:** a 2D orthographic three.js scene from above, as in Rinse Reveal. Everything is made in code.

| Element | How it's made |
|---|---|
| **Counter** | A wood (or marble, by café) shader with grain and a soft window light |
| **Cup and saucer** | Ring meshes with a ceramic shader: glaze, rim highlight, a handle; size and colour by cup type |
| **Coffee and crema** | A disc shader: espresso brown with a tiger-striped crema, tiny bubbles, a darker rim |
| **Milk** | A foam field (grid texture) drawn as glossy white microfoam over the crema, with a soft edge, fine bubbles and a sheen; coloured milks tint it (matcha, ube, golden) |
| **Stream** | A thin white ribbon from the jug spout down to the pour point, with a little splash ring where it lands |
| **Jug** | A steel milk jug drawn as a sprite above the pour point, tilting more as you pour |
| **Order card** | A canvas card: the target design drawn from the same foam field, the regular's portrait and name |
| **Regulars** | Faces drawn in code (head shape, skin tone, hair, glasses, hats, scarves) from a seed, 48 in all; no real people |
| **Menu boards** | Chalkboard canvases per café with the designs you've mastered |
| **Particles** | Steam wisps above the cup, spill droplets running down the cup, a sparkle on a great match |

### Asset list
| Asset | Source | Size |
|---|---|---|
| Counter, cup, coffee, foam shaders | Written in GLSL | Code |
| Pour scripts for ~40 designs | `designs.ts` (text data) | ~10 KB |
| 6 cafés, 48 regulars (names, looks, favourites) | `cafes.ts` (text data) | ~6 KB |
| UI kit and icons | forge UI plus Kenney (CC0), recoloured in coffee, cream and teal | ~150 KB |
| Font | Baloo 2 (OFL), already in the repo | ~40 KB |
| Sound and music | WebAudio (forge `Synth`, plus a mellow café `SongSpec` for `Music`) | Code |

**Sound:**
- a soft milk "pour" hiss that rises and falls with the flow, and a gentle glug when the jug tilts further
- a little "plip" as the foam first blooms
- a drip and a "tsk" on a spill; a clink of the cup on the saucer when it's served
- a café ambience bed (distant cups, a low murmur), off with the music
- a bright chime for a great match, and a happy "mm!" sting when a regular joins the album

**Music:** forge `Music` with a mellow café loop (Rhodes chords, soft brushed rhythm).

**Thumbnails and store art:** `?press=1` renders the hero shot at every portal size.

**Size budget:** about 0.8 MB initial download.

---

## 3. How ads will work

The same forge policy as the other games (`AdBudget`, `interstitialDue`, `buyCard`).

**Interstitial ads:**
- **Shown:** on the level-complete "Next" button.
- **Never shown:**
  - in levels 1–5
  - in the middle of a pour
  - after a café's menu is finished
  - right after a rewarded ad
- **How often:** every 3+ levels, at least 90 s apart.
- **App "Remove ads":** turns interstitials off.

**Power-ups (coins or one rewarded ad):**

| Item | Coins | One ad gives | Ad limit |
|---|---|---|---|
| 👻 Ghost Guide | 100 | 1 | 1 / level |
| 🐢 Slow Pour | 150 | 1 | 1 / level |
| 🥄 Spoon | 200 | 1 | 1 / level |
| ☁️ Rich Foam | 250 | 1 | 1 / level, 5 / day |

**Other rewarded ads:**

| Placement | What the player gets |
|---|---|
| The cup's ruined (3 spills) or the match is under 60% | A fresh cup, and the better of the two pours counts (once per level) |
| Pre-level boost | Start a Signature drink with a free Ghost Guide |
| Double coins | 2× the coins on the win screen |
| Daily retry | Once per day |

**Rules and caps:**
- At most 3 rewarded ads per level and 20 per day.
- Rewarded buttons use 🎬, aren't green, and always sit next to a plain button.

**Free allowance:**
- 3 free uses of each power-up when it unlocks.
- 1 random power-up for each finished café.
- A Ghost Guide for every 7-day streak.

**Portal SDK events:** gameplay start and stop around each pour and each modal. A "happy time" on a ★★★ pour and when a regular joins the album. Mute and pause follow the host.

---

## 4. Gameplay and progression

### Controls
- **Hold to pour, drag to steer.** The stream lands where you aim; on touch the aim sits about 60 px above the finger so the finger never covers the art. With a mouse it's at the pointer.
- **Lift to stop.** Pouring stops when you let go; the cup keeps the milk already in it.
- **Desktop:** hold the mouse button and move; Q/W/E/R use power-ups.

### The rules
1. **The order:** a regular hands you a card with the target design. The cup starts with espresso.
2. **Pouring:** while you hold, milk flows at a steady rate. Held still, it blooms into a round white blob that grows; moving the stream pushes the foam ahead of it (a pull-through draws a line and pinches a heart); wiggling side to side while drifting back lays down rosetta leaves.
3. **The cup fills:** a fill gauge shows how much milk the cup can still take. When it's full the pour ends and the art is scored.
4. **Spills:** pouring within the rim band, or moving the stream faster than the jug can follow, splashes over the rim: a **spill** (a drip runs down the cup). **Three spills ruin the cup:** the level is lost. Retry, or watch an ad for a fresh cup (the better pour counts).
5. **Match %:** the foam you poured against the card's design, over the whole cup (with a little forgiveness for small offsets). Stars at **60% (pass), 75%, 90%**.
6. **Every card is pourable:** each design on a card was poured by a script in the same model, and the generator checks a slightly shaky version of that script still scores ★★★.

### Specials (each introduced alone, with a tip and the coach's pointing hand)
| Level | Special | What it does |
|---|---|---|
| 12 | **Cup sizes** | Small cortado cups (less milk, a narrow canvas, a wider rim band) and big mugs (more room, more milk to control) |
| 25 | **Coloured milks** | Matcha, ube and golden milk: some designs need two jugs; tap the jug button to switch colour mid-pour |
| 45 | **Etching** | After the pour, a toothpick: drag it through the foam to finish the design (swan necks, feathered hearts, wings) |
| 61 | **Drifting cup** | The cup turns slowly on its saucer while you pour; steer with it |
| 91 | **Big bowls** | Café-au-lait bowls with room for two designs side by side (both scored), and more milk to manage |

### Power-ups
| Power-up | Unlocks | What it does | Problem it solves | Stars |
|---|---|---|---|---|
| 👻 **Ghost Guide** | Level 8 | A faint outline of the design on the coffee and a dotted path for the pour (the catalog's ad reward) | "How is this one poured?" | None |
| 🐢 **Slow Pour** | Level 15 | For 10 s the milk flows at half rate: more time to place it, nothing spills for moving fast | A fiddly rosetta | None |
| 🥄 **Spoon** | Level 25 | Tap the foam: a spoonful is scooped off (a blob back to crema) | One stray blob | Caps the level at ★★ |
| ☁️ **Rich Foam** | Level 40 | This cup's foam is stiffer: it keeps its edges and spreads less | Designs that keep blurring | Caps the level at ★★ |

### Win, stars, coins
- **Stars by match:** ★ at 60%, ★★ at 75%, ★★★ at 90%. Each spill also takes 3% off the match.
- Spoon and Rich Foam cap the level at ★★; a fresh cup from the ad gives ★ only.
- **Coins:** the shared formula (base 6, +3 per star, a difficulty bonus, +25% first try, ×2 Signature, +100 Grand Opening).

### Progression
- **Cafés, menus and regulars (the main goal):**
  - **Six cafés:** Corner Café, Paris Bistro, Tokyo Kissaten, Nordic Roastery, Seaside Kiosk and Rooftop Garden, each with its own counter, cups and colours.
  - **Each café has 8 drinks on its menu and 8 regulars**, and each regular's favourite is one of those drinks. A normal level is a regular ordering their favourite.
  - **Serve a regular ★★ or better** and they join your album (with their portrait, a line about them and their usual), and their drink goes up on the menu board. Eight regulars finish the café.
  - A finished café unlocks its **cups** and **counter**, and opens the next café; cafés are also gated by total stars (0 / 25 / 40 / 55 / 70 / 85). After all six, **Encore** rounds bring the regulars back for seasonal specials.
- **Designs:** heart, tulip (2–5 stacks), rosetta (5–12 leaves), slow rosetta, wing tulip, inverted heart, double heart, swan (with etching), and more as the cafés go on; each in plain, coloured and two-tone milks.
- **Shop** (after level 20):
  - Cups and saucers, jugs (steel, copper, gold, enamel), counters (oak, marble, terrazzo, walnut)
  - Café ambience styles (rainy window, sunny morning, night lights)
- **Daily Pour** (after level 20):
  - The same order for everyone each UTC day. Only the Ghost Guide, no other power-ups.
  - Streak, a calendar of tiny cups, share text ("☕ Daily Pour · ★★★ · 93% · 🔥 12"), one rewarded retry a day.

### Tutorial (levels 1–20, hand-made)
Teaching uses forge's coach (tips, the hand on the first pour, unlock cards).

| Level | Teaches |
|---|---|
| 1 | A big cup, a "blob" card: "Hold to pour. Keep it still in the middle" (no spills yet) |
| 2 | The fill gauge: "the cup only holds so much" |
| 3 | A heart: "pour a blob, then pull through to the edge" (the hand shows it) |
| 4 | Spills: "keep away from the rim, and don't whip the jug" |
| 5 | A Breather |
| 6 | Stars and match % |
| 7 | The regulars and the album (top right) |
| 8 | Ghost Guide unlocks |
| 9–11 | Tulips: stack blobs, then pull through |
| 12 | Cup sizes |
| 13–14 | Practice |
| 15 | Slow Pour unlocks |
| 16–19 | Rosettas: wiggle while drifting back, then pull through |
| 20 | Corner Café's last regular; shop and Daily open |

---

## 5. Infinite levels and level progression

### What makes up a level
```
Level = {
  design:    a pour script from the library (strokes: still blooms, moves, wiggles, pull-throughs), with seeded variation
  target:    the foam field that script makes in the model (drawn on the card, used for scoring)
  cup:       size (cortado / cup / mug / bowl), capacity, rim band
  milk:      plain or coloured (one or two jugs)
  etch:      toothpick strokes to finish (from 45)
  drift:     the cup's turning speed (from 61)
  regular:   who's ordering (from the café)
  D, tag
}
```

### Generator (always pourable)
1. **Design:** the regular's favourite (normal levels) or one from the open cafés' menus, with seeded variation: size, position, number of stacks or leaves, angle.
2. **Run the script** through the fluid model to make the **target** foam field.
3. **Check it's pourable by a person:** replay the script with hand-like jitter (a few pixels, a little timing noise, speed clamped to the spill limit) and require ★★★ (≥ 90%) and no spills. If not, simplify the variation and try again.
4. **Set the capacity:** the script's milk plus slack (more early, less later), so there's room for one small correction.
5. **Rate:** D combines design complexity (strokes, wiggles), cup size and rim band, capacity slack, colours, etching and drift.

### The fluid model
A small, fixed-step, deterministic model (the same on every device, so cards and scores agree):
- a 128 × 128 grid over the cup holding **foam** (0–1, and colour for coloured milks) and a **velocity** field;
- the pour adds foam at the landing point (blooming outward) and pushes the velocity along the stream's motion;
- each step advects foam along the velocity (semi-Lagrangian), damps the velocity, and spreads foam a little (less with Rich Foam);
- milk that sinks (the first moments, and pouring from too high) only raises the fill, not the foam.
It runs on the CPU at a fixed 60 steps a second and is cheap enough for phones; the view draws its foam field as a texture.

### How difficulty increases over time
**Seven levers:**

| # | Lever | Range | What the player feels |
|---|---|---|---|
| 1 | **Design** | blob, heart → tulips → rosettas → swans | Longer, more precise pours |
| 2 | **Variation** | centred and large → offset, small, angled | Exact placement |
| 3 | **Capacity slack** | generous → tight | No room for wasted milk |
| 4 | **Rim band** | narrow → wide | Less room to work |
| 5 | Cup size | big mugs → cortados and bowls | Different scales |
| 6 | Colours and etching | none → two jugs and toothpick finishes | More steps |
| 7 | Drift | still → turning | Steering a moving canvas |

**Difficulty score:**
```
D = 1.2·strokes + 0.6·wiggles + 2·(1 − slack) + 3·rimBand + 1·colours + 1.5·etch + 2·drift + 0.5·smallCup
```
calibrated with `curve.ts` (as hc12 showed, the target curve may need fitting to where the levers top out).

**Target curve:** `D_target(n) = 3 + 14·(1 − e^(−n/180))`, adjusted to this game's range in the build.

**Rhythms:**
- **Café chapters** of about 10 levels.
- Every 5th level is a Breather, every 10th a **Signature** drink (×2 coins), and every 50th after 150 a **Grand Opening** (a big bowl with two designs and a crowd of regulars).

**Timeline:**

| Levels | Designs | Cups | New |
|---|---|---|---|
| 1–20 | blobs, hearts, tulips, simple rosettas | cups and mugs | Ghost Guide (8), cup sizes (12), Slow Pour (15) |
| 21–44 | tulips, rosettas | all sizes | coloured milks (25), Spoon (25), Rich Foam (40) |
| 45–89 | wing tulips, swans | all | etching (45), drifting cup (61) |
| 90–200 | everything, two-tone | + bowls | big bowls (91), Grand Openings (150) |
| 201–400 | everything mixed | all | — |
| 400+ | everything | all | **plateau:** variety, not extra difficulty |

**Adjusting difficulty when a player struggles** (as in the other games):
- A free Ghost Guide after 2 restarts (after 1 for struggling players).
- An easier version after 3: the same order with more milk and a narrower rim band (★ only).
- The pre-level boost before Signature drinks.

**Daily seed:** `generateDaily(UTC date)`: a mid-curve order (about D 10) with one special, the same for everyone.

---

## 6. As a mobile app

The same Capacitor shell as the other games (forge `app` driver and `app-extras`).

| Area | Plan |
|---|---|
| **Wrapper** | Capacitor 8 with AdMob, Google's consent form, Apple's tracking prompt, Preferences saves (tamper-checked) and Haptics |
| **Orientation** | Portrait. The cup fills the middle; the order card, match and fill gauge at the top; power-ups (and the jug switch) at the bottom |
| **Touch** | The aim sits 60 px above the finger. The stream follows the finger with a little lag (the jug's weight), which also limits spills from jitter |
| **Haptics** | A soft, steady rumble while pouring (stronger as the flow rises), a tap as the foam first blooms, a double buzz on a spill, a success buzz on ★★★ |
| **Performance** | The 128² model at 60 steps a second on the CPU; the foam texture uploads only while pouring. 60 fps on a 2021 mid-range Android |
| **In-app purchases** | Remove ads, coin packs, power-up bundle, starter pack, all cosmetics (`latte_*` IDs) |
| **Notifications** | Opt-in Daily Pour reminder |
| **Store listing** | Keywords: latte art, coffee, barista, café, pour, satisfying, relaxing, asmr. Screenshots: a rosetta mid-pour, an order card and its regular, the album, a menu board |
| **Compliance** | Rated Everyone, target audience 13+, privacy policy from the template |

---

## Build notes

### Reuse
- **forge:** everything the earlier games used: drivers, the tamper-checked `SaveSlot`, Synth/Music, i18n, tweens, the UI shell, `AdBudget`, buy card, shop, Daily, settings, coach, app extras and `build-all`.
- **From Rinse Reveal:** the orthographic 2D view, a grid read by a shader as a texture, the touch offset, the per-frame input loop, the bot-checked generator, the editor shell, press composer and store kit.
- **From the earlier games:** the album pages (→ regulars), star gates and Encore rounds, the "save me" ad flow (→ fresh cup).
- **New for this game:** the foam fluid model, pour scripts and the jittery checker, the spill rules, the jug switch and toothpick, drawn regulars' faces.

### Key implementation decisions
- **One model for everything:** the card, the player's pour, the scoring and the generator's checks all run the same fixed-step model, so a card is always reachable and a score means the same everywhere.
- **Scoring is forgiving on purpose:** both fields are blurred a little before comparing, and the best match over small shifts (a few cells) counts, so a design poured a touch off-centre still scores well.
- **Spills are about control, not luck:** a spill happens only inside the rim band or above a stream speed limit, both shown (the rim glows, the jug wobbles before a spill).
- **Colour-blind safe:** coloured milks also differ in texture (matcha speckled, ube marbled, golden glossy), and the card labels which jug each part needs.

### Decisions made (2026-12-17)
- **Pouring: pour and steer** with a real (small) fluid model: hold to pour, drag to steer (not tracing a guide, not dollops and pulls).
- **Limit: the cup fills and it can spill** (your mix): the art is scored when the cup's full; spills come from the rim band and whipping the jug; three spills ruin the cup. A fresh-cup ad once per level. Stars by match 60 / 75 / 90%.
- **Look: a café counter** from above, real-looking cups and crema.
- **Meta: café menus and regulars** (your mix): 6 cafés, each with 8 drinks on its menu and 8 regulars who order them; serving a regular well adds them to the album and their drink to the menu board.
- **Name: Latte Pour** (kept from the catalog).
  - **Name check (2026-12-17):** no game called "Latte Pour" turned up.
  - **Close:** Latte Throwdown (board game), Latte Rush (jam game), Latte Art Game (iPad), Coffee Latte Art, Perfect Coffee 3D, Pour Decisions.
  - On app stores, use a subtitle such as "Latte Pour: Coffee Art".
  - Check again before release.

### Open questions
- **Fluid feel:** the model has to look like milk, not paint. If a 128² grid looks blocky on big tablets, draw the foam with a smoothing shader (it's a display question; the model stays 128² so scores don't change).
- **Drifting cup (level 61)** may feel unfair on small phones. If so, make it a slow, steady turn shown by a dotted rim marker, or swap it for **Crema shots** (pour onto a double shot with a thicker, darker crema that holds lines better but blooms less).
