# One Peel — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art and videos are in
`press/` (art via `?press=1` on the dev server, see `src/dev/press.ts`; videos via `tools/video-driver.js`).

> **Name check (2026-12-23):**
> - **Exact name:** no game called "One Peel" turned up.
> - **Close:** Perfect Peel (Poki), i Peel Good (Lion Studios), Peel Master, Happy Peeling, Potato Peeler Tycoon (CrazyGames).
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision (2026-12-23): "One Peel"** (your choice, kept from the catalog). On app stores, use a subtitle such as **"One Peel: Fruit Spiral"**. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update `src/data/strings.ts` → `title` (and the 9 files in `src/data/i18n/`), `index.html` → `<title>`, `src/dev/press.ts` → `TITLE` (re-run the press render), `capacitor.config.json` → `appName`, `android/app/src/main/res/values/strings.xml`.

## Short description (≤ 80 characters)
Peel every fruit in one long, unbroken spiral. Steady hands win!

## Long description
One Peel is a calm, satisfying peeling game. A fruit spins on your chopping board; hold to cut and drag up or down to steer the knife, and the peel curls off in one long ribbon. Keep it smooth: rush or jerk the knife and the peel strains, creaks and snaps.

- **Steer the spiral:** the fruit spins by itself; you place the knife so every bit of skin comes off, without cutting twice.
- **Feel the strain:** the peel thins and reddens before it snaps. Ease off and it recovers.
- **48 fruits in six market stalls:** apples and pears, citrus, tropical fruit, stone fruit, exotic treats and giant melons.
- **Keep your best peels:** every fruit you peel well joins your stall, and its peel becomes a little sculpture.
- **Kitchen challenges:** pears that narrow, bruises that tear, waxy skins that slip, wobbly spins and giant fruit.
- **Four handy power-ups:** Guide Line, Steady Spin, Sharp Blade and Patch Up.
- **A Daily Peel** that's the same for everyone, with a streak.
- **Make it yours:** knives, boards and kitchen light.
- **Endless fruit,** each one checked by a peeling bot so it can always be done in one piece.
- **Available in 10 languages.**

## How to play (portals ask for this)
Hold anywhere to peel: the fruit spins and the knife cuts. Drag down slowly to move the knife down the fruit, one band per turn, so no skin is left and nothing is cut twice. Fast or sudden moves strain the peel (the meter at the top); let go to rest and let it cool. Reach the bottom to finish. Stars come from how much skin came off in one piece (75%, 88%, 95%). Q/W/E/R use the power-ups.

## Tags and keywords
peel, fruit, peeling, satisfying, oddly satisfying, asmr, relaxing, apple, orange, kitchen, casual, hypercasual, mobile

**App store keywords:** peel, fruit, satisfying, asmr, relaxing, apple, orange, cutting

## Category
Casual (sub-genre: satisfying / kitchen). Content: suitable for everyone, with no violence, chat or gambling.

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
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (a red apple in the Orchard, an orange on marble, a dragon fruit). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc14-one-peel`. The zips are in `dist/zips/`. (No level packs: levels are made in a worker in a few hundred milliseconds.)
- [ ] **CrazyGames:** on hold for now (see STATUS.md); when it resumes, upload the loose `dist/crazygames/` files and tick **"Progress Save"**.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the glue and power-up ads need them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads.
- [ ] **GamePix:** test in a 640×480 iframe; check the gauges and the fruit still read at that size.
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
  | `peel_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `peel_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `peel_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `peel_powerup_bundle` | consumable | 5 Guide Lines + 3 Steady Spins + 2 Sharp Blades + 2 Patch Ups |
  | `peel_cosmetics_all` | non-consumable | Every knife, board and light |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
