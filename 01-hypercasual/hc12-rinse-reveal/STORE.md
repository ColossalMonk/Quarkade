# Rinse Reveal — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art is in
`press/` (made with `?press=1` on the dev server; see `src/dev/press.ts`).

> **Name check (2026-12-11):**
> - **Exact name:** no game called "Rinse Reveal" turned up.
> - **Close:**
>   - power-washing games: Power Wash Cleanup (Poki), Power Wash Town, Power Wash and Restoration Inc., Pressure Wash Panic (CrazyGames), Power Wash! and Pressure Washer: Squeaky Clean (mobile), PowerWash Simulator
>   - similar names: Rinse 'n' Rotate (an itch.io jam game), Rinse and Repeat (a 2015 indie game)
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision (2026-12-11): "Rinse Reveal"** (your choice, kept from the catalog). On app stores, use a subtitle such as **"Rinse Reveal: Power Wash Patterns"** so it's found next to the power-washing games. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update:
> - `src/data/strings.ts` → `title` (and `title` in the 9 files in `src/data/i18n/`)
> - `index.html` → `<title>`
> - `src/dev/press.ts` → `TITLE`, then re-run the press render
> - `capacitor.config.json` → `appName`
> - `android/app/src/main/res/values/strings.xml`

## Short description (≤ 80 characters)
Power-wash the grime away and reveal the bright pattern hidden underneath!

## Long description
Rinse Reveal is a sunny, satisfying power-washing game with a twist: every grimy object hides a bright pattern. Spray the mud off a garden gnome and a mandala appears; blast the rust off a bike and out come stripes, plaid or confetti. Every wash is a little scratch-card reveal.

- **Wash to reveal:** 12 pattern styles in 8 colour schemes, a different look every time.
- **Mind the tank:** spraying uses water, and the water left at the end decides your stars. Tidy strokes win.
- **The right nozzle for the job:** a wide Fan for dust and mud, a strong Jet for rust and chewing gum, and Soap that foams the toughest grime so it washes right off.
- **Grime with character:** moss, rust, old paint, layers of it, pink gum, muddy drips that run down, delicate stickers a Jet would chip, and two-sided objects that flip over.
- **Fill your gallery:** 48 objects in six sets (Garage, Garden, Kitchen, Playground, Street and Space), each one shown in the pattern you revealed.
- **Hidden sparkles** under the grime, and combos for long clean strokes.
- **Four handy power-ups:** Turbo, Bucket, Squeegee and Rain Shower.
- **A Daily Wash** that's the same for everyone, with a streak.
- **Make it yours:** nozzle skins, water styles (even rainbow mist) and yards.
- **Endless levels,** each one checked by a washing bot so it can always be finished.
- **Available in 10 languages.**

## How to play (portals ask for this)
Hold and drag across the object to spray the grime away. The bar at the top fills as it gets clean; at 98% the last specks rinse off and the hidden pattern shines. Spraying uses water: finish with 35% of the tank left for 3 stars. Switch nozzles with the buttons above the toolbar (or keys 1–3): the Fan for soft grime, the Jet for rust, paint and gum (but it chips stickers), Soap to soften tough grime. On touch screens the nozzle aims just above your finger. Q/W/E/R use the power-ups.

## Tags and keywords
power wash, pressure washer, cleaning, satisfying, oddly satisfying, asmr, relaxing, reveal, patterns, casual, hypercasual, mobile

**App store keywords:** power wash, pressure washer, cleaning game, satisfying, asmr, relaxing, reveal, patterns

## Category
Casual (sub-genre: satisfying / cleaning). Content: suitable for everyone, with no violence, chat or gambling.

## Assets by platform

| Platform | What it asks for (from its docs, checked 2026-11-12) | Files in `press/` |
|---|---|---|
| **CrazyGames** | Covers 1920×1080, 800×1200, 800×800. Plus 15–20 s videos (1080p 16:9 and 2:3, ≤ 50 MB, no sound) | `cover-1920x1080.png`, `portrait-800x1200.png`, `square-1024.png` (scale to 800). **Videos still to record** (a sweep revealing a pattern, the Jet on rust, a flip) |
| **Poki** (not this game's route) | Square full-bleed thumbnail ≥ 628×628, **no text**. Plus an animated thumbnail | `icon-1024-notext.png` |
| **GameDistribution** | Not officially published; commonly 512×384, 512×512, 512×340, 1280×720, 1280×550 | `landscape-512x384.png`, `square-512.png`, `cover-1280x720.png`. Crop others from `cover-1920x1080.png` |
| **GamePix** | Icon + cover (sizes not public) | `square-512.png`, `cover-1280x720.png` |
| **GameMonetize** | Not documented; 512×384 is typical | `landscape-512x384.png` |
| **Playgama** | Optional covers, icons, screenshots and video. Description + how-to-play required | Any of the above |
| **YouTube Playables** | Thumbnails in several ratios, **no logos or branding**; exact sizes in the Developer Portal | `cover-1920x1080-notext.png`, `icon-1024-notext.png` |
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (the mandala kettle, a sunburst rocket at night, a terrazzo kettle on the patio). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc12-rinse-reveal`. The zips are in `dist/zips/`. (No level packs: levels are made in a worker in a few hundred milliseconds.)
- [ ] **CrazyGames:** upload `hc12-rinse-reveal-crazygames.zip`. Tick **"Progress Save"** so the SDK data module (cloud save) is on. Basic Launch first.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the refill and power-up ads need them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads.
- [ ] **GamePix:** test in a 640×480 iframe; check the nozzle buttons and the aim ring are still easy to see at that size.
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
  | `rinse_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `rinse_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `rinse_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `rinse_powerup_bundle` | consumable | 5 Turbos + 3 Buckets + 2 Squeegees + 2 Rain Showers |
  | `rinse_cosmetics_all` | non-consumable | Every pattern, nozzle skin, water style and yard |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
