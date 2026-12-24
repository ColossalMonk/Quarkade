# Thaw Out — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art and videos are in
`press/` (art via `?press=1` on the dev server, see `src/dev/press.ts`; videos via `tools/video-driver.js`).

> **Name check (2026-12-24, from the design):**
> - **Exact name:** no game called "Thaw Out" turned up.
> - **Close:** Thaw and Wild Thaw (Steam), Thaw Rush (itch.io).
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision: "Thaw Out"** (your choice, kept from the catalog). On app stores, use a subtitle such as **"Thaw Out: Crack the Ice"**. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update `src/data/strings.ts` → `title` (and the 9 files in `src/data/i18n/`), `index.html` → `<title>`, `src/dev/press.ts` → `TITLE` (re-run the press render), `capacitor.config.json` → `appName`, `android/app/src/main/res/values/strings.xml`.

## Short description (≤ 80 characters)
Aim your cracks, break the ice and free the sleepy animals frozen inside!

## Long description
Something is frozen in the ice: a penguin, a treasure chest, a tiny robot. Tap where the lines meet and your pick sends cracks racing along them. Join the cracks up and whole chunks break away. Free what's inside in as few strikes as you can, and don't let a crack reach it!

- **Aim before you strike:** press and hold to see where every crack will go, slide to compare, let go to hit.
- **Think in chunks:** cracks that close off a piece make it fall. One good strike can bring down half the block.
- **Mind the hearts:** a crack that reaches the find costs a heart.
- **48 finds in six museum halls:** Arctic Camp, Fossil Hall, Sunken Ship, Toy Attic, Lost Kingdom and Space Wing.
- **Animals that wake up:** foxes, otters, owls, an octopus and more stretch, blink and move into your museum.
- **New kinds of ice:** frost that hides its lines, air bubbles that burst, tough old ice, two finds in one block, and deep freeze.
- **Four handy power-ups:** X-ray, Padding, Big Hammer and Warm Lamp.
- **A Daily Dig** that's the same for everyone, with a streak.
- **Make it yours:** ice picks, ice colours and benches.
- **Endless blocks,** each one checked by a solver so it can always be freed without a scratch.
- **Available in 10 languages.**

## How to play (portals ask for this)
Tap a white dot, where the lines in the ice meet, to strike it. Cracks run out along the lines; when they close off a piece, it falls. Press and hold to see where the cracks will go, slide to compare, let go to strike (slide off the block to cancel). Clear the ice around the find without a crack hitting it: you have three hearts. Fewer strikes earn more stars. Undo takes back a strike. Q/W/E/R use the power-ups.

## Tags and keywords
ice, puzzle, crack, break, museum, animals, satisfying, relaxing, logic, casual, mobile

**App store keywords:** ice, break, crack, puzzle, museum, animals, satisfying, relaxing, penguin

## Category
Puzzle (sub-genre: casual / satisfying). Content: suitable for everyone, with no violence, chat or gambling.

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
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (a penguin, an octopus in mint ice, a crown in rose ice). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc15-thaw-out`. The zips are in `dist/zips/`. (No level packs: levels are made in a worker, usually in under a second.)
- [ ] **CrazyGames:** on hold for now (see STATUS.md); when it resumes, upload the loose `dist/crazygames/` files and tick **"Progress Save"**.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the glue and power-up ads need them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads.
- [ ] **GamePix:** test in a 640×480 iframe; check the ice lines and joints still read at that size.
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
  | `thaw_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `thaw_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `thaw_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `thaw_powerup_bundle` | consumable | 5 X-rays + 3 Paddings + 2 Big Hammers + 2 Warm Lamps |
  | `thaw_cosmetics_all` | non-consumable | Every pick, ice and bench |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
