# Quarkade — status and handover

> **Keep this file current.** It's updated in the same commit as every change (see `CLAUDE.md`), so
> anyone, or any Claude account, can pick up from here with no other history.
>
> Last updated: **2026-12-28**: hc16 Crane Day v1.0 built (after 298d4e2; not committed yet).

## Now / next
- **Now:** hc16 Crane Day v1.0 is pushed; not playtested by a person. Gameplay videos are done for hc01–hc16; CrazyGames is on hold.
- **Next:** hc17 Yeehaw Loop design ("Start hc17 design").
- **Level label:** fits in every game (hc01–hc16) and every language from 320 px up (`forge/tools/check-labels.ts`).
- **Top and bottom bars:** no button runs off the screen or overlaps from 320 px up, in every game (same tool, reports OFF).
- **Waiting on the user:** see "Open items for the user" below.

## The plan in one paragraph
Make money from web games on portals. Platforms are fixed: **Poki** (exclusive on the web, so it's a
separate route) and the **open route**: CrazyGames first, then Playgama, GameDistribution, GamePix,
GameMonetize and YouTube Playables. The plan has 10 buckets by session length (`README.md`); bucket
01 is **50 hypercasual games** (`01-hypercasual/CATALOG.md`, hc01–hc50), all on the open route and
all built to become phone apps later (Capacitor). Games share one template, **forge**
(`forge/README.md`): platform drivers, ads, tamper-checked saves, i18n, audio, UI shell, coach,
shop, daily challenge, app extras, build and zip tools.

## Per-game flow (what each step means)
Each game goes through these steps, each started by the user:

| Step | User says | What gets done |
|---|---|---|
| **Design** | "Start hcNN design" | Research the genre and similar games (links in DESIGN.md), ask the design questions with the question tool (core mechanic, fail rule, look, meta, name), write `hcNN-slug/DESIGN.md` from `01-hypercasual/_DESIGN-TEMPLATE.md`, status Approved |
| **v0.1** | "Yes, start building" | Playable game: rules, generator, view, controller, HUD, power-ups, meta, shop, daily, tutorial levels 1–20, selftest, curve tool, `BUILD.md`, preview entry; English only |
| **v1.0** | "Finish v1.0 first" | Translations ×9 (background agent), `editor.html`, press art (`?press=1`, 12 images, icon copied to `resources/icon.png`), Capacitor `android/`, store kit (`STORE.md`, `APP.md`, `legal/privacy.html`), simulate tool, **gameplay videos** (`tools/video-driver.js` + `forge/tools/record-video.ts` → `press/video-landscape.mp4` and `video-portrait.mp4`; check a contact sheet of frames), final checks (selftest, tsc, i18n check, `check-labels.ts`, 8 builds + app, browser pass in German and Russian on a phone-size screen), docs |
| **Ship** | "Commit and push" | Scan for personal details, update this file, commit, push |

## Conventions the user has settled (apply to new games)
- **Four power-ups** per game, each bought with coins or earned with one rewarded ad, unlocking at
  levels **8, 15, 25, 40**; 3 free on unlock. Some cap the level at ★★.
- **Twists introduced alone** at levels **12, 25, 45, 61, 91**, each with a coach tip and pointing hand.
- **Collection meta:** 6 themed pages/sets × 8 items, opened by total stars (hc11–hc12 use
  0 / 25 / 40 / 55 / 70 / 85, hc13 0 / 30 / 60 / 90 / 115 / 140, hc15 0 / 20 / 40 / 60 / 80 / 100; tune with each game's `simulate.ts`), then Encore rounds.
- **Rhythm:** every 5th level a Breather, every 10th a Tricky/Big level (×2 coins), every 50th after
  150 a Grand one. Difficulty `D_target(n) = 3 + 14·(1 − e^(−n/180))` unless a game's levers top out
  (hc12 uses `3 + 10·…`).
- **Ads:** forge policy: no interstitials in levels 1–5, mid-level or after a collection page;
  every 3+ levels and 90 s apart; max 3 rewarded per level and 20 per day; one "save me" ad per level.
- **Daily challenge** after level 20, the same for everyone each UTC day, with a streak and calendar.
- **Shop** after level 20; cosmetics only.
- **Portrait first**, one input, ≤ 5 MB initial download (games land at 0.7–0.9 MB), works offline.
- **Art:** made in code (shaders, primitives, canvas). No other company's characters, names or art.
- **Teaching** through forge's `coach.tip` / `coach.unlock`, not toasts.
- **Names:** catalog titles are working titles; each DESIGN.md records a name check, and the user
  decides. App-store subtitles cover generic or clashing names.
- **Translations:** es, pt (BR), fr, de, it, ru, tr, id, ja, by a background agent with the brief in
  hc11/hc12 history; check with `node forge/tools/check-i18n.mjs 01-hypercasual/<game>`.
- **Taste:** vivid, playful, crisp; colour by topic; lively motion; no filler copy. Ask before deciding taste.

## Games

| ID | Name | Status | Commit | Preview (launch entry, port) | Notes |
|---|---|---|---|---|---|
| hc01 | Knotwork | v1.0 | 17a1270 | `knotwork` 5190 (prod build `knotwork-prod` 5191) | Yarn-loop sort; quilts meta; name kept despite an itch.io clash (use a subtitle) |
| hc02 | Density | v1.0 | 17a1270 | `density` 5192 (`density-prod` 5193) | Liquid sort by weight; **name still open** (suggested subtitle "Liquid Sort Lab") |
| hc03 | Unbolted | v1.0 | 17a1270 | `unbolted` 5194 | Bolts into toolboxes, swinging plates; mid levels 60–250 may be gentle (playtest) |
| hc04 | Snug Bento | v1.0 | 1154b69 | `snug-bento` 5196 | Polyomino lunchbox packing |
| hc05 | Aisle Nine | v1.0 | aab27ef | `aisle-nine` 5198 | Goods sort on a turning stand |
| hc06 | Koi Out | v1.0 | 883a7a7 | `koi-out` 5200 | Koi swim out of a pond (arrow-escape style) |
| hc07 | Harbor Hustle | v1.0 | 917fb5c | `harbor-hustle` 5202 | Ferries leave piers in order |
| hc08 | Untwine | v1.0 | 47fea80 | `untwine` 5204 | Untangle festival lights on a pegboard |
| hc09 | Marble Junction | v1.0 | fd9ff51 | `marble-junction` 5206 | Real-time marble-run switches |
| hc10 | Catnap Shuffle | v1.0 | 70aa64c | `catnap-shuffle` 5208 | Sliding sleepy cats; ships level packs (slow to build: `tools/build-packs.ts parallel 11 2`) |
| hc11 | Shave & Shape | v1.0 | 0c30fd8 | `shave-and-shape` 5210 | Soap carving to an outline; Turn the bar (3D) |
| hc12 | Rinse Reveal | v1.0 | ccada51 | `rinse-reveal` 5212 | Power-wash grime off to reveal patterns; tank sized by a washing bot |
| hc13 | Latte Pour | v1.0 | d81a778, 5a0b9f3 | `latte-pour` 5214 | Particle milk model (blooms, stacks, pull-throughs, wiggles, etching); cards checked by shaky replays; stars by match 60/75/90%; 3 spills ruin the cup; 6 cafés × 8 regulars |
| hc14 | One Peel | v1.0 | 5a0b9f3 | `one-peel` 5216 | Fruit spins, hold and drag up/down to steer one unbroken spiral; strain snaps the peel; stars by one-piece coverage 75/88/95%; bot-checked levels; 6 market stalls × 8 fruits, peels kept as sculptures |
| hc15 | Thaw Out | v1.0 | 298d4e2 | `thaw-out` 5218 | Tap grain joints to send cracks along the ice; closed-off chunks fall; 3 hearts; stars by strikes vs par; hold to preview, free undo; museum of 6 halls × (5 finds + 3 animals); 2D canvas, 0.27 MB |
| hc16 | Crane Day | v1.0 | latest | `crane-day` 5220 | Tap to drop odd loads from a swinging crane and counterbalance a wobbly tower; spirit level; 3 hard hats or a topple; toy-block look; 6 districts × 8 buildings with residents; own physics engine; 2D canvas, 0.32 MB |
| hc17–hc50 | see `01-hypercasual/CATALOG.md` | not started | — | — | Built in order |

Each game folder has `DESIGN.md` (decisions), `BUILD.md` (how to run and check it, dev switches,
test hooks, differences from the design, translation notes), `STORE.md` and `APP.md` (release kit).

## CrazyGames (open route, first portal)
> **On hold (2026-12-23, the user's call):** no more CrazyGames uploads or drafts until the user picks it up again.
> The notes below record where it stopped.
- **hc01 Knotwork:** submitted 2026-12-17 (Basic Launch), **rejected 2026-12-23**. The email gave no specific reason, only their
  usual ones (gameplay quality, broken builds, copyright, integration) and "we'd love to see what you build next".
  **Our guesses, not their words** (from their [quality guidelines](https://docs.crazygames.com/requirements/quality/)): colour
  sorting is a crowded genre ("is your game unique?"); the name is shared with other puzzles; the look is brown and beige; a title
  screen comes before play, while they want new players to land in gameplay.
- **Drafts (files + basic form only), 2026-12-17:** hc02 Density, hc04 Snug Bento, hc05 Aisle Nine,
  hc06 Koi Out, hc07 Harbor Hustle, hc08 Untwine, hc09 Marble Junction, hc10 Catnap Shuffle. Each loads
  in the CrazyGames preview (checked 2026-12-17). hc03 Unbolted has no draft yet. A blocked draft can't pass QA, so the
  Details step (covers, videos, text) is filled when its turn comes. Videos exist for hc01–hc16.
- **Queue:** CrazyGames allows **one game awaiting review or
  in Basic Launch at a time** (portal rule, not in their docs), and new submissions pause
  21 Dec – 10 Jan. So games go in one by one: send the next when the current one's review or
  Basic Launch (7–21 days) ends.
- **Upload recipe:** the portal refuses zips; upload the loose `dist/crazygames/` files with their
  `assets/` and `packs/` folders (the folder picker, or the file picker with relative paths).
  Basic form: HTML5, progress save = SDK Data Module, mobile = both orientations, SDK mute = yes.
  Details: covers `press/cover-1920x1080.png`, `portrait-800x1200.png`, `square-800.png`;
  videos `press/video-landscape.mp4` + `video-portrait.mp4`.
- **Videos:** `node forge/tools/record-video.ts <game> <port> <game>/tools/video-driver.js 18 "fresh=1&level=N&coins=400"`
  records both (Chrome headless + DevTools screencast + ffmpeg). Each game has a `tools/video-driver.js`.
  On a busy PC put `STEP=1` in front: it records frame by frame, so the video stays smooth.
- The user ticks the portal's own checklists (before-submit, QA results, final terms) themselves.

## Open items for the user
These are outside what Claude can do here; nothing is released yet.
- **Portal accounts and IDs** for every game: `VITE_GD_GAME_ID` (GameDistribution) and
  `VITE_GM_GAME_ID` (GameMonetize) before building; uploads (start with CrazyGames Basic Launch).
- **AdMob:** real App IDs in each `android/app/src/main/AndroidManifest.xml` and ad unit IDs at build time.
- **Android builds:** this machine has no JDK/Android SDK; open each `android/` in Android Studio.
- **In-app products** in Play Console / App Store Connect (IDs in each STORE.md).
- **Privacy page:** fill the `[brackets]` in `legal/privacy.html` and host it.
- **Playtests** on a real low-end phone (frame rate, touch feel, haptics), and difficulty playtests.
- **Native-speaker checks** of translations (each BUILD.md lists the doubtful strings).
- **Name and trademark checks** before each store launch; **hc02's name** is still undecided.
- **CrazyGames:** on hold until you pick it up; when you do, send hc02 onward one at a time (see the CrazyGames section above).

## Picking this up on a new account or machine
1. Clone `github.com/ColossalMonk/Quarkade` and run `npm install` in the folder.
2. Open Claude Code **in the `Quarkade/` folder** (so `CLAUDE.md` and `.claude/launch.json` load).
3. Say what's next (for example "Continue with hc13" or one of the step phrases above). Claude
   reads `CLAUDE.md` → `STATUS.md` → the game's `DESIGN.md` and `BUILD.md`.
4. Machine-specific bits (Claude's private memory, the scratchpad) are only a cache: if they
   disagree with these files, these files win.
