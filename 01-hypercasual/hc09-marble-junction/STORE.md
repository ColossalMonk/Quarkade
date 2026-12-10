# Marble Junction — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art is in
`press/` (made with `?press=1` on the dev server; see `src/dev/press.ts`).

> **Name check (2026-12-10):**
> - **Exact name:** no game called "Marble Junction" turned up.
> - **Taken or close:**
>   - "Marble Switch" (VIVID Games: rotate a turntable so marbles don't collide)
>   - "Marble on Rails", and many "Marble Run / Rush / Sort" titles (Marble Run Ultimate Race ASMR, Marble Rush!, Marble Sort Run, Marble Match: Color Sort)
>   - train track-switch games such as Choozy, Railsort and Conduct THIS!
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision (2026-12-10): "Marble Junction"** (your choice). On app stores, use a subtitle such as **"Marble Junction: Track Switch Puzzle"**. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update:
> - `src/data/strings.ts` → `title` (and `title` in the 9 files in `src/data/i18n/`)
> - `index.html` → `<title>`
> - `src/dev/press.ts` → `TITLE`, then re-run the press render
> - `capacitor.config.json` → `appName`
> - `android/app/src/main/res/values/strings.xml`

## Short description (≤ 80 characters)
Flip the switches so every rolling marble lands in the cup of its colour!

## Long description
Marble Junction is a cosy real-time puzzle on a wooden marble run. Glass marbles drop from the hopper and roll down the chutes, clacking over the switches. Tap a switch to flip it, and send each marble into the cup of its colour. Flip it back for the next one, keep an eye on the marbles waiting in the hopper's tube, and don't let three marbles land in the wrong cup!

- **Satisfying marble-run fun:** wooden chutes, snapping levers, glossy marbles and bright plinks.
- **Fair, every time:** every run is checked so there's always time to flip a switch between two marbles.
- **New track pieces as you go:** flip-flop switches, a second hopper, paint pots for clear marbles, three-way turntables and lifts.
- **Build giant marble machines.** Every marble you sort powers the next piece: block towers, spirals, xylophone stairs, loop-the-loops. Six machines, from the Playroom Racer to the Starship Spiral.
- **Endless runs:** new levels keep coming, and they get faster as you get better.
- **Four handy power-ups:** Slow-Mo, Hold, Magnet and Catch Net.
- **A Daily Run** that's the same for everyone, with a streak and a calendar.
- **Make it yours:** table themes, marble sets (Glass, Cat's-Eye, Pearl, Galaxy) and track trims.
- **Friendly:** pause any time, and colour-blind patterns on every marble and cup.
- **Available in 10 languages.**

## How to play (portals ask for this)
Marbles drop from the hopper at the top and roll down the run. Tap a switch to flip it: a marble takes the way the switch points when it gets there. Send every marble into the cup of its colour. A wrong cup costs a heart, and you have three per level. Lose no hearts for 3 stars. On a keyboard, keys 1–9 flip switches 1–9, Space pauses, and Q/W/E/R use the power-ups.

## Tags and keywords
marble run, marble, switch, track, color sort, train switch, puzzle, reflex, satisfying, relaxing, casual, hypercasual, mobile

**App store keywords:** marble run, marble, track switch, color sort, satisfying, puzzle, reflex, ASMR

## Category
Puzzle (sub-genre: real-time routing / colour sort). Content: suitable for everyone, with no violence, chat or gambling.

## Assets by platform

| Platform | What it asks for (from its docs, checked 2026-11-12) | Files in `press/` |
|---|---|---|
| **CrazyGames** | Covers 1920×1080, 800×1200, 800×800. Plus 15–20 s videos (1080p 16:9 and 2:3, ≤ 50 MB, no sound) | `cover-1920x1080.png`, `portrait-800x1200.png`, `square-1024.png` (scale to 800). **Videos still to record** (this game is made for video: marbles rolling and landing) |
| **Poki** (not this game's route) | Square full-bleed thumbnail ≥ 628×628, **no text**. Plus an animated thumbnail | `icon-1024-notext.png` |
| **GameDistribution** | Not officially published; commonly 512×384, 512×512, 512×340, 1280×720, 1280×550 | `landscape-512x384.png`, `square-512.png`, `cover-1280x720.png`. Crop others from `cover-1920x1080.png` |
| **GamePix** | Icon + cover (sizes not public) | `square-512.png`, `cover-1280x720.png` |
| **GameMonetize** | Not documented; 512×384 is typical | `landscape-512x384.png` |
| **Playgama** | Optional covers, icons, screenshots and video. Description + how-to-play required | Any of the above |
| **YouTube Playables** | Thumbnails in several ratios, **no logos or branding**; exact sizes in the Developer Portal | `cover-1920x1080-notext.png`, `icon-1024-notext.png` |
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (Playroom, Garden, Funfair tables). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc09-marble-junction`. The zips are in `dist/zips/`.
- [ ] **CrazyGames:** upload `hc09-marble-junction-crazygames.zip`. Tick **"Progress Save"** so the SDK data module (cloud save) is on. Basic Launch first.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the out-of-hearts "+1 heart" needs them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads. Check the run pauses when the Playables host pauses the game.
- [ ] **GamePix:** test in a 640×480 iframe; check the switches are still easy to tap at that size.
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
  | `marble_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `marble_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `marble_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `marble_powerup_bundle` | consumable | 5 Slow-Mos + 3 Holds + 2 Magnets + 2 Catch Nets |
  | `marble_cosmetics_all` | non-consumable | Every table, marble set and track trim sold in the shop |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
