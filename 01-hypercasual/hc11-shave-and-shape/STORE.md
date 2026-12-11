# Shave & Shape — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art is in
`press/` (made with `?press=1` on the dev server; see `src/dev/press.ts`).

> **Name check (2026-12-11):**
> - **Exact name:** no game called "Shave & Shape" turned up.
> - **Close:**
>   - soap carving: Soap Cutting (CrazyLabs), Oddly Satisfying Soap Cutting, Soap Loop
>   - barber games that also say "shave": Shave Me!, Crazy Shave, Shaverino
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision (2026-12-11): "Shave & Shape"** (your choice, kept from the catalog). On app stores, use a subtitle such as **"Shave & Shape: Soap Carving"**, so "shave" doesn't read as a barber game. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update:
> - `src/data/strings.ts` → `title` (and `title` in the 9 files in `src/data/i18n/`)
> - `index.html` → `<title>`
> - `src/dev/press.ts` → `TITLE`, then re-run the press render
> - `capacitor.config.json` → `appName`
> - `android/app/src/main/res/values/strings.xml`

## Short description (≤ 80 characters)
Shave the soap down to the shape. Watch the curls fly, but don't crack it!

## Long description
Shave & Shape is the most satisfying way to carve soap. A chunky bar sits on a sunny bathroom counter with a dotted outline on top: a fish, a cat, a cupcake, a dragon. Drag the knife to shave it down to the shape. Curls peel off, whole corners tumble away when you cut round them, and the soap shows what's hidden inside.

- **Carve to the line:** the closer you shave, the higher your match. Three stars at 95%.
- **Careful near the edge:** cut past the line and the soap chips and cracks. Three cracks and the bar breaks!
- **What's inside?** Lavender layers, mint swirls, strawberry confetti, a charcoal core, honeycomb, rainbow loaf, galaxy glitter: 12 soaps, each one a reveal as you cut.
- **Fill your soap shop:** every soap you carve is wrapped and goes on your shelves. Six shelves to fill, from the Garden and the Seaside to Sweet Treats, the Sky and the Legends.
- **New surprises as you go:** shapes with holes, hidden charms to cut free, pumice pebbles, a mirror blade, and big bars you carve from the front and then the side for a real 3D sculpture.
- **Four handy power-ups:** Guide Lines, Steady Hand, Rough Cut and Sponge.
- **A Daily Bar** that's the same for everyone, with a streak.
- **Make it yours:** benches, blades and wrapping papers.
- **Endless bars,** every one carvable to 100%.
- **Available in 10 languages.**

## How to play (portals ask for this)
Drag across the soap to shave it. Remove the soap outside the dashed outline; pieces you cut free drop off by themselves. Stay outside the line: shaving just inside it costs a little match, and cutting deeper cracks the soap (three cracks break the bar). Tap Done once you reach 70%, or keep shaving for more stars (95% for three). On touch screens the knife cuts just above your finger so you can see it. On a keyboard, Enter is Done and Q/W/E/R use the power-ups.

## Tags and keywords
soap, soap cutting, carving, satisfying, oddly satisfying, asmr, relaxing, sculpt, shapes, casual, hypercasual, mobile

**App store keywords:** soap cutting, carving, satisfying, asmr, relaxing, sculpt, oddly satisfying, shapes

## Category
Casual (sub-genre: satisfying / ASMR, precision). Content: suitable for everyone, with no violence, chat or gambling. The knife is a soap-carving tool and is only ever used on soap.

## Assets by platform

| Platform | What it asks for (from its docs, checked 2026-11-12) | Files in `press/` |
|---|---|---|
| **CrazyGames** | Covers 1920×1080, 800×1200, 800×800. Plus 15–20 s videos (1080p 16:9 and 2:3, ≤ 50 MB, no sound) | `cover-1920x1080.png`, `portrait-800x1200.png`, `square-1024.png` (scale to 800). **Videos still to record** (a corner tumbling off, layers showing, a bar turned over) |
| **Poki** (not this game's route) | Square full-bleed thumbnail ≥ 628×628, **no text**. Plus an animated thumbnail | `icon-1024-notext.png` |
| **GameDistribution** | Not officially published; commonly 512×384, 512×512, 512×340, 1280×720, 1280×550 | `landscape-512x384.png`, `square-512.png`, `cover-1280x720.png`. Crop others from `cover-1920x1080.png` |
| **GamePix** | Icon + cover (sizes not public) | `square-512.png`, `cover-1280x720.png` |
| **GameMonetize** | Not documented; 512×384 is typical | `landscape-512x384.png` |
| **Playgama** | Optional covers, icons, screenshots and video. Description + how-to-play required | Any of the above |
| **YouTube Playables** | Thumbnails in several ratios, **no logos or branding**; exact sizes in the Developer Portal | `cover-1920x1080-notext.png`, `icon-1024-notext.png` |
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (Lavender Layers fish, Galaxy Glitter whale on the spa stone, Rainbow Loaf cupcake at the market stall). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc11-shave-and-shape`. The zips are in `dist/zips/`. (No level packs: levels are made in a worker in a few hundred milliseconds.)
- [ ] **CrazyGames:** upload `hc11-shave-and-shape-crazygames.zip`. Tick **"Progress Save"** so the SDK data module (cloud save) is on. Basic Launch first.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the "mend the bar" and power-up ads need them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads.
- [ ] **GamePix:** test in a 640×480 iframe; check the blade ring and the dashed line are still easy to see at that size.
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
  | `shaveshape_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `shaveshape_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `shaveshape_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `shaveshape_powerup_bundle` | consumable | 5 Guide Lines + 3 Steady Hands + 2 Rough Cuts + 2 Sponges |
  | `shaveshape_cosmetics_all` | non-consumable | Every soap type, bench, blade and wrapping paper |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
