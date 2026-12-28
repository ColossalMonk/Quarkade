# Crane Day — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art and videos are in
`press/` (art via `?press=1` on the dev server, see `src/dev/press.ts`; videos via `tools/video-driver.js`).

> **Name check (2026-12-28, from the design):**
> - **Exact name:** no game called "Crane Day" turned up.
> - **Close:** Crane Game, Crazy Crane, Drunken Crane, Craniac.
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision: "Crane Day"** (kept from the catalog). On app stores, use a subtitle such as **"Crane Day: Wobbly Towers"**. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update `src/data/strings.ts` → `title` (and the 9 files in `src/data/i18n/`), `index.html` → `<title>`, `src/dev/press.ts` → `TITLE` (re-run the press render), `capacitor.config.json` → `appName`, `android/app/src/main/res/values/strings.xml`.

## Short description (≤ 80 characters)
Drop pianos, bathtubs and cows from a crane and build a wobbly toy city!

## Long description
A piano. A bathtub. A cow. If it hangs from the crane, it goes on the tower! Tap to drop each load, watch the bubble, and balance the heavy side with whatever comes next. Finish the tower and it turns into a real toy building, with someone waving from the window.

- **One tap:** the load swings, you drop it. That's all there is to learn.
- **Real balance:** every load has its own shape and heavy end. Too much weight on the left? Drop the next one on the right.
- **Perfect drops:** hit the best spot and the load locks on. Three in a row lock the whole tower.
- **Mind the hard hats:** lose three loads, or let the tower topple, and the day is over.
- **48 buildings in six districts:** Harbour, Desert, Snowtown, Jungle, Candy Town and Moon Base.
- **48 residents to move in:** a lighthouse keeper, an octopus, a sloth, a gummy bear, a little alien and more.
- **New trouble as you go:** wind, slippery soap, loads that won't stand still, floating sites and balloons that pop.
- **Four handy power-ups:** Laser Guide, Slow Swing, Glue and Guy Ropes.
- **A Daily Lift** that's the same for everyone, with a streak.
- **Make it yours:** cranes, hooks and skies.
- **Endless towers,** each one built by a bot first, so it can always be done without losing a hat.
- **Available in 10 languages.**

## How to play (portals ask for this)
Tap, click or press Space to drop the swinging load. It falls straight down onto the tower. The dot on a load marks its heavy end, and the bubble at the top drifts to the side of the tower that's too heavy: drop the next load on the other side to balance it. Losing three loads, or toppling the tower, ends the level. Drop half your loads on the best spot, and lose none, for three stars. Q/W/E/R use the power-ups.

## Tags and keywords
stacking, balance, tower, crane, physics, building, one-button, city, funny, casual, mobile

**App store keywords:** stack, tower, balance, crane, build, physics, city, blocks, drop, wobbly

## Category
Casual (sub-genre: stacking / timing). Content: suitable for everyone, with no violence, chat or gambling.

## Assets by platform

| Platform | What it asks for (from its docs, checked 2026-11-12) | Files in `press/` |
|---|---|---|
| **CrazyGames** | Covers 1920×1080, 800×1200, 800×800. Plus 15–20 s videos (1080p 16:9 and 2:3, ≤ 50 MB, no sound) | `cover-1920x1080.png`, `portrait-800x1200.png`, `square-1024.png` (scale to 800). plus `video-landscape.mp4` and `video-portrait.mp4` |
| **Poki** (not this game's route) | Square full-bleed thumbnail ≥ 628×628, **no text**. Plus an animated thumbnail | `icon-1024-notext.png` |
| **GameDistribution** | Not officially published; commonly 512×384, 512×512, 512×340, 1280×720, 1280×550 | `landscape-512x384.png`, `square-512.png`, `cover-1280x720.png`. Crop others from `cover-1920x1080.png` |
| **GamePix** | Icon + cover (sizes not public) | `square-512.png`, `cover-1280x720.png` |
| **GameMonetize** | Not documented; 512×384 is typical | `landscape-512x384.png` |
| **Playgama** | Optional covers, icons, screenshots and video. Description + how-to-play required | Any of the above |
| **YouTube Playables** | Thumbnails in several ratios, **no logos or branding**; exact sizes in the Developer Portal | `cover-1920x1080-notext.png`, `icon-1024-notext.png` |
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (Harbour, Candy Town, Moon Base). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc16-crane-day`. The zips are in `dist/zips/`. (No level packs: levels are made in a worker, usually in under a second.)
- [ ] **CrazyGames:** on hold for now (see STATUS.md); when it resumes, upload the loose `dist/crazygames/` files and tick **"Progress Save"**.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the Rewind and power-up ads need them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads.
- [ ] **GamePix:** test in a 640×480 iframe; check the bubble and the queue still read at that size.
- [ ] Host `legal/privacy.html` (fill in the brackets) and link it wherever a privacy URL is asked for.

## Phone app (Google Play / App Store)
- **Rating:** Everyone (IARC). Target audience: **13+**, so Google's Families ad rules don't apply.
- **Data safety (Play):**
  - **Collected:** device or other IDs, and app interactions. Both are for advertising and analytics by AdMob, and the user can opt out.
  - **Not collected:** personal info.
  - **Not shared** beyond the AdMob SDK.
  - **Encryption:** data is encrypted in transit (HTTPS).
- **In-app products** to create with these exact IDs:

  | Product | Type | Gives |
  |---|---|---|
  | `crane_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `crane_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `crane_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `crane_powerup_bundle` | consumable | 5 Laser Guides + 3 Slow Swings + 2 Glues + 2 Guy Ropes |
  | `crane_cosmetics_all` | non-consumable | Every crane, hook and sky |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
