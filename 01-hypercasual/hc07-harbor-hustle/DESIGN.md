# hc07 · Harbor Hustle — Design

> Status: **Approved** (2026-11-19). **v1.0 built** (2026-11-23): see `BUILD.md`. Build order: **7th**. Effort: **M**. Name: **Harbor Hustle** (catalog title, kept; see Decisions made).
>
> Route: **Open**. CrazyGames first, then Playgama, GameDistribution, GamePix, GameMonetize and YouTube Playables.

**Sources for this design:** a 2026-11-19 search of the bus-jam genre:
- **Bus-jam games sell steadily:** Bubble Bus, Bus Jam and Bus Craze are in Sensor Tower's Q1 2026 Android charts.
- **Boat versions exist:** Boat Stop Jam and Car Ferry Jam on the App Store, and Ship Mania: Boat Parking Jam on CrazyGames.
- **None of them uses piers.** They all use the car-park rule (a vehicle slides out if its way is clear), which would also play too much like Koi Out (hc06).

---

## 1. Concept

**The game in one line:** Passengers queue at the dock in colour groups. Cast off ferries from the piers, one at a time from each pier's open end, so the right ferry is waiting when each passenger reaches the front of the queue.

**Thumbnail idea:**
- A sunny little harbour seen from above: three wooden piers packed with colourful ferries moored nose to tail.
- At the top, a quay with four berths, two red ferries filling up with red passengers, and a winding queue of tiny colourful passengers.
- One blue ferry is chugging up the channel with a white wake; gulls; no text.

**What it should feel like:**
1. **"All aboard!"** A ferry fills seat by seat, hoots, and sails away; the queue shuffles forward.
2. **Planning a few ferries ahead.** Berths are few. Bring a ferry in too early and it blocks a berth; bring it too late and the queue stalls. The piers decide what you can reach.
3. **A harbour to grow.** Every passenger lands on your islands, and towns grow building by building as new ferry routes open on the sea chart.

**Trend it rides:**
- **Bus jam / car-park jam puzzles,** among the most played mobile puzzles of 2024–2026 (Bus Jam, Bubble Bus, Bus Craze and many more).
- Cosy town-building metas.

**How it differs from what already exists:**
- **Pier rows, not a car park.** Ferries leave a pier only from its open end, so each pier is a queue to unpack in the right order. This makes it a planning puzzle, not a "spot the free one" puzzle, and it plays differently from Koi Out.
- **Harbour twists:** mystery ferries under tarpaulin, chained ferries, tug pairs, double piers and families who sit together.
- **A meta with two layers:** a sea chart of ferry routes, and a town on each island that grows with every passenger.

**Length:** a level takes 30–90 s (8–30 ferries). A session is 6–10 levels (5–10 min). An island's town takes about 10 levels.

---

## 2. Art assets

**Visual approach:** a 2D orthographic three.js scene from above, as in Density, Unbolted, Snug Bento and Koi Out. Everything is drawn with shaders on quads, and the water shader comes from Koi Out.

| Element | How it's made |
|---|---|
| **Ferries** | One quad per ferry with a boat shader: a rounded hull in the ferry's colour, a white cabin with windows, a funnel, and rows of seats that fill with little passenger dots as people board. Small ferries hold 3, big ones 6 |
| **Mystery ferries** | The same hull under a striped tarpaulin with a "?", until the ferry reaches its pier's open end |
| **Piers** | Wooden boardwalk shader (planks, posts, ropes) between the moored rows |
| **Dock** | A stone quay along the top with numbered berths (bollards and ropes); an extra berth glows when added |
| **Passengers** | Little round people seen from above (head and shoulders), in their colour, with a colour-blind symbol on request. They queue along a winding path on the quay |
| **Water** | Koi Out's water shader, recoloured for harbours: wakes behind moving ferries, foam along the quay |
| **Particles** | A hoot puff from the funnel, a wake, confetti and gulls when a level ends |
| **Sea chart and towns** | Drawn on a canvas: an old-style sea chart with islands and dotted ferry routes; each island's town as a row of little buildings that appear as they're built |

### Asset list
| Asset | Source | Size |
|---|---|---|
| Ferry, pier, quay and passenger shaders; water from Koi Out | Written in GLSL | Code |
| 8 passenger/ferry colours with symbols | `colors.ts` (code) | Code |
| 6 islands × 8 buildings: names, icons, visitors needed | `islands.ts` (text data) | ~4 KB |
| UI kit and icons | forge UI plus Kenney (CC0), recoloured in navy, harbour red and sand | ~150 KB |
| Font | Baloo 2 (OFL), already in the repo | ~40 KB |
| Sound and music | WebAudio (forge `Synth`, plus a "seaside" `SongSpec` for `Music`) | Code |

**Sound:**
- a rope slap and a little engine putter when a ferry casts off
- footsteps and a "ding" per passenger boarding, rising as the ferry fills
- a ferry horn when a full ferry sails away
- gulls and lapping water in the background
- a low horn and a "clunk" when the harbour jams

**Music:** forge `Music` with a breezy seaside song (accordion-like lead, plucked bass, shaker).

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
  - after an island's town is finished
  - right after a rewarded ad
- **How often:** every 3+ levels, at least 90 s apart.
- **App "Remove ads":** turns interstitials off.

**Power-ups (coins or one rewarded ad):**

| Item | Coins | One ad gives | Ad limit |
|---|---|---|---|
| 🧭 Compass | 100 | 1 | 1 / level |
| ⚓ Extra Berth | 150 | 1 | 1 / level |
| 🏗️ Crane | 200 | 1 | 1 / level |
| 📣 Megaphone | 300 | 1 | 1 / level, 5 / day |
| Hint | 80 | 1 | 3 / level |

**Other rewarded ads:**

| Placement | What the player gets |
|---|---|
| Harbour jammed (the catalog's "extra dock slot") | One extra berth, and play on (once per level) |
| Pre-level boost | Start a Tricky or Regatta level with an Extra Berth |
| Double coins | 2× the coins on the win screen |
| Daily retry | Once per day |

**Rules and caps:**
- At most 3 rewarded ads per level and 20 per day.
- Rewarded buttons use 🎬, aren't green, and always sit next to a plain button.

**Free allowance:**
- Undo is free and unlimited until the harbour jams, but it affects stars (see §4).
- 3 free uses of each power-up when it unlocks.
- 1 random power-up for each finished island.
- A Megaphone for every 7-day streak.

**Portal SDK events:** gameplay start and stop around each level and each modal. A "happy time" on a no-undo level and when an island is finished. Mute and pause follow the host.

---

## 4. Gameplay and progression

### Controls
- **Tap a pier** (or the ferry at its open end) to cast that ferry off. It sails up the channel to a free berth.
- That's the only input; boarding happens by itself.
- **Desktop:** the mouse works the same way. Number keys 1–9 cast off from piers 1–9, Z undoes, and Q/W/E/R use power-ups.

### The rules
1. **The piers:** 2–6 piers, each with a row of ferries moored nose to tail. Only the ferry at a pier's **open end** can cast off.
2. **The dock:** 3–5 berths along the quay. A ferry that casts off takes a free berth. With no free berth, ferries can't cast off.
3. **The queue:** passengers wait in a single line in colour groups. The passenger at the front boards any docked ferry of their colour that has a free seat, one after another, automatically.
4. **Ferries:** small ferries seat 3, big ones 6. A full ferry hoots and sails away, freeing its berth.
5. **The level is won** when every passenger is aboard and every ferry has sailed.
6. **Harbour jammed:** every berth is taken, and none of the docked ferries match the passenger at the front. The level is lost: retry, or watch an ad for an extra berth (once per level) and play on.
7. **Undo** is free until the jam (it takes back the last cast-off and its boarding). Every level has a solution, which the generator guarantees.

### Specials (each introduced alone, with a tip and the coach's pointing hand)
| Level | Special | What it does |
|---|---|---|
| 12 | **Mystery ferries** | Ferries under tarpaulin: their colour shows only when they reach the pier's open end |
| 25 | **Chained ferries** | A ferry chained to its pier with a coloured padlock. It frees itself when a ferry of the padlock's colour sails away full |
| 45 | **Tug pairs** | Two ferries roped together leave together and need two free berths |
| 61 | **Double piers** | A pier open at both ends: cast off from the front or the back |
| 91 | **Families** | Two passengers holding hands: they board together and need two seats on the same ferry |

### Power-ups
| Power-up | Unlocks | What it does | Problem it solves | Stars |
|---|---|---|---|---|
| 🧭 **Compass** | Level 8 | Points at the pier to cast off next (from a solution that still works from here) | "Which one now?" | None |
| ⚓ **Extra Berth** | Level 15 | One more berth for this level | Berths are full | None |
| 🏗️ **Crane** | Level 25 | Lift any ferry from anywhere in the piers straight to a free berth | The ferry you need is buried | Caps the level at ★★ |
| 📣 **Megaphone** | Level 40 | Up to 3 passengers further down the queue who match a docked ferry walk to the front and board | A mismatched passenger at the front | Caps the level at ★★ |

### Win, stars, coins
- **Stars by undos:** ★★★ with no undo, ★★ with up to 3, ★ for finishing.
- An extra berth from the jam ad caps the level at ★★, and so do the Crane and the Megaphone.
- **Coins:** the shared formula (base 6, +3 per star, a difficulty bonus, +25% first try, ×2 Tricky, +100 Regatta).

### Progression
- **The sea chart and the islands (the main goal):**
  - **Six islands** on the chart: **Fisher's Cove, Lighthouse Point, Market Isle, Shipwright's Bay, Festival Pier and Sunset Isle**. Ferry routes join them as dotted lines.
  - Each island has a **town of 8 buildings** (a café, a fish market, a lighthouse, a boatyard, an inn, a bandstand, a bakery, a garden and so on).
  - **Every passenger you carry is a visitor** to the current island. Each building needs a number of visitors; the next one starts as soon as one is built, so a town takes about 10 levels.
  - A finished town opens the next **ferry route**: the chart draws the route, and the new island appears. Each finished island gives a **harbour theme** (water colour, pier wood, quay stone) and a ferry paint job.
  - Routes open in order, gated by total stars (0 / 60 / 150 / 250 / 360 / 480). After all six, **Encore** visits follow (festivals on finished islands).
  - The chart is the map screen; the current island's town is shown as a little skyline in the HUD.
- **Shop** (after level 20):
  - Harbour themes: from the islands, plus Night Harbour and Winter Harbour for coins
  - Ferry paints: Classic, Stripes, Polka Dots, Wooden
  - Wakes: Plain, Sparkle, Bubbles, Rainbow
- **Daily Regatta** (after level 20):
  - The same harbour for everyone each UTC day. Only the Compass, no hints.
  - Streak, a calendar of tiny ferries, share text ("⛴️ Daily Regatta · ★★★ · 🔥 12"), one rewarded retry a day.

### Tutorial (levels 1–20, hand-made)
Teaching uses forge's coach (tips, the hand on the first move, unlock cards).

| Level | Teaches |
|---|---|
| 1 | One pier, two ferries, plenty of berths: "Tap a pier to cast off its ferry" (the hand shows the tap) |
| 2 | Passengers board the ferry of their colour; a full ferry sails away |
| 3 | Two piers: only the ferry at the open end can leave |
| 4 | Fewer berths: bring ferries in the order the queue needs them |
| 5 | Undo |
| 6 | Stars: "solve it without undo for ★★★" |
| 7 | The islands: "every passenger is a visitor to your town" |
| 8 | Compass unlocks |
| 9–11 | Three piers, deeper rows, big ferries |
| 12 | Mystery ferries |
| 13–14 | Practice |
| 15 | Extra Berth unlocks |
| 16–19 | Practice |
| 20 | First building done; shop and Daily open |

---

## 5. Infinite levels and level progression

### What makes up a level
```
Level = {
  piers:  rows of ferries (colour, size 3 or 6, mystery, chained-to colour, tug pair), which ends are open
  berths: 3-5
  queue:  passengers in order (colour; families as pairs)
  solution: a cast-off order that never jams (kept for Compass, Hint and checks)
  D, tag
}
```

### Generator (solvable by construction)
1. **Piers and ferries:** pick the band's pier count, row depth, colours and big-ferry share; fill the rows.
2. **Plan a cast-off order** that always takes a ferry from a pier's open end, with the band's "look-ahead" (how far down a pier the needed colours are buried).
3. **Build the queue by playing the plan forward:**
   - cast off the next planned ferry whenever a berth is free (and the plan says so)
   - otherwise add passengers to the queue for the ferries now docked, mixing their colours (more mixing = harder), until one fills and sails
   - families are added as pairs where a ferry has two seats left
4. **Twists that agree with the plan:**
   - mystery covers anywhere (they don't change the solution)
   - a chained ferry's padlock is the colour of a ferry that sails before it's needed
   - tug pairs where the plan casts two ferries in a row from the same pier with two berths free
   - double piers where the plan takes from both ends
5. **Check:** replay the plan with the real rules (passengers board greedily) and reject the level if it jams.
6. **Rate:** a search solver counts how many first moves lead to a jam (traps), the depth of the search, and how often a "greedy" player who casts off the ferry matching the queue front gets stuck.

**Solver:** depth-first search over cast-offs with memo (state = how far each pier has been unpacked, the docked ferries and their seats, and the queue position). Boards are small (≤ 30 ferries), so it runs fast in a worker. It powers the Compass, Hint, jam warnings and the difficulty rating.

### How difficulty increases over time
**Seven levers:**

| # | Lever | Range | What the player feels |
|---|---|---|---|
| 1 | Ferries | 2 → 30 | More to plan |
| 2 | Colours | 2 → 7 | Fewer easy matches |
| 3 | Berths | 5 → 3 | Less room for mistakes |
| 4 | Pier depth | 1 → 7 ferries per pier | Ferries buried deeper |
| 5 | **Queue mixing** | Long same-colour runs → short mixed runs | Several ferries needed at once |
| 6 | **Traps** | Few → many first moves that lead to a jam | Real planning |
| 7 | Specials | Mystery, chains, tug pairs, double piers, families | Variety and constraints |

**Difficulty score:**
```
D = 0.25·ferries + 0.6·colours + 1.5·(5 − berths) + 0.4·depth + 2·mixing + 3·trapRate + 1.0·specials
```

**Target curve:** `D_target(n) = 3 + 14·(1 − e^(−n/180))`. It rises fast early and flattens around level 400. The generator picks a percentile of rated candidates.

**Rhythms:**
- **Town chapters** of about 10 levels: easy to start, ending on a "Ribbon Cutting" Tricky.
- Every 5th level is a Breather, every 10th a Tricky (×2 coins), and every 50th after 150 a **Regatta** (a big harbour with six piers).

**Timeline:**

| Levels | Ferries | Piers | Berths | New |
|---|---|---|---|---|
| 1–20 | 2–10 | 1–3 | 5–4 | Compass (8), mystery ferries (12), Extra Berth (15) |
| 21–44 | 8–15 | 3–4 | 4 | chained ferries (25), Crane (25), Megaphone (40) |
| 45–89 | 12–20 | 3–5 | 4–3 | tug pairs (45), double piers (61) |
| 90–200 | 15–25 | 4–5 | 4–3 | families (91), Regattas (150) |
| 201–400 | 18–30 | 4–6 | 3 | everything mixed |
| 400+ | 15–30 | 3–6 | 3–4 | **plateau:** variety, not extra difficulty |

**Adjusting difficulty when a player struggles** (as in the other games):
- A free hint after 2 restarts (after 1 for struggling players).
- An easier version after 3: the same harbour with one more berth (★ only).
- The pre-level boost before Tricky levels.

**Daily seed:** `generateDaily(UTC date)`: a mid-curve harbour (about D 10) with one twist, the same for everyone.

---

## 6. As a mobile app

The same Capacitor shell as the other games (forge `app` driver and `app-extras`).

| Area | Plan |
|---|---|
| **Wrapper** | Capacitor 8 with AdMob, Google's consent form, Apple's tracking prompt, Preferences saves (tamper-checked) and Haptics |
| **Orientation** | Portrait. The dock and queue along the top, the piers below; piers run up and down the screen |
| **Touch** | One tap per pier; the tap target is the whole pier column |
| **Haptics** | A soft tick on a cast-off, a tiny tap per boarding passenger, a double pulse when a ferry fills, and a heavy bump on a jam |
| **Performance** | One quad per ferry, instanced passengers. 60 fps on a 2021 mid-range Android |
| **In-app purchases** | Remove ads, coin packs, power-up bundle, starter pack, all cosmetics (`harbor_*` IDs) |
| **Notifications** | Opt-in Daily Regatta reminder |
| **Store listing** | Keywords: bus jam, ferry, boat, harbour, color sort, parking jam, puzzle, relaxing. Screenshots: a ferry filling, the piers, the sea chart, a town |
| **Compliance** | Rated Everyone, target audience 13+, privacy policy from the template |

---

## Build notes

### Reuse
- **forge:** everything the first six games used: drivers, the tamper-checked `SaveSlot`, Synth/Music, i18n, tweens, the UI shell, `AdBudget`, buy card, shop, Daily, settings, coach, app extras and `build-all`.
- **From the earlier games:**
  - Koi Out's water shader, its fail-state flow (the out-of-hearts modal becomes the jam modal) and its journey map (becomes the sea chart)
  - the pack loader, worker, press composer, editor shell and store kit
  - the collection-progress pattern (displays and journal pages → town buildings)
- **New for this game:**
  - pier rows and the dock, with automatic boarding
  - the forward-play generator that builds the queue from a plan
  - the boat and passenger shaders
  - the town skyline

### Key implementation decisions
- **The rules are pure data:** a pier is an array of ferries with a pointer to each open end; the dock is an array of berths; the queue is an array with a front pointer. Boarding is a deterministic loop after every cast-off, so undo, the solver and the generator share one rules module.
- **Animation follows the rules:** each cast-off returns events (sail to berth, each boarding, each departure) that the view plays in order, while input waits only during the sail itself.
- **Every boat has a colour-blind symbol** (circle, square, triangle, star, diamond, heart, moon, drop) on the funnel and on the passengers, switchable in settings.

### Decisions made (2026-11-19)
- **Boat rule: pier rows** (not the car-park rule, which would play like Koi Out, nor walking passengers).
- **Fail rule: the harbour jams,** and the level is lost; an extra berth by rewarded ad once per level, and free undo before the jam.
- **Meta: the harbour towns and the ferry-routes sea chart,** together (§4 Progression).
- **Name: Harbor Hustle** (kept from the catalog).
  - **Name check (2026-11-19):** no game called "Harbor Hustle" turned up.
  - **Close:** "Harbour Hustlers" (a small itch.io game), "Harbor Master", "Harbor Captain", and boat-jam titles (Boat Stop Jam, Car Ferry Jam, Ship Mania: Boat Parking Jam).
  - On app stores, use a subtitle such as "Harbor Hustle: Ferry Jam Puzzle".
  - Check again before release.

### Open questions
None.
