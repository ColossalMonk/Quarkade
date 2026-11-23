# Harbor Hustle — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art is in
`press/` (made with `?press=1` on the dev server; see `src/dev/press.ts`).

> **Name check (2026-11-19):**
> - **Exact name:** no game called "Harbor Hustle" turned up.
> - **Taken or close:**
>   - "Harbour Hustlers" (a small itch.io game)
>   - "Harbor Master" and "Harbor Captain"
>   - boat-jam titles such as "Boat Stop Jam", "Car Ferry Jam" and "Ship Mania: Boat Parking Jam"
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision (2026-11-19): "Harbor Hustle"** (your choice). On app stores, use a subtitle such as **"Harbor Hustle: Ferry Jam Puzzle"**. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update:
> - `src/data/strings.ts` → `title` (and `title` in the 9 files in `src/data/i18n/`)
> - `index.html` → `<title>`
> - `src/dev/press.ts` → `TITLE`, then re-run the press render
> - `capacitor.config.json` → `appName`
> - `android/app/src/main/res/values/strings.xml`

## Short description (≤ 80 characters)
Cast off the right ferries so every passenger gets aboard, before the harbour jams!

## Long description
Harbor Hustle is a cheerful ferry puzzle in a busy little harbour. Ferries wait in rows along the piers. Tap a pier to cast off the ferry at its open end into a free berth at the dock. Passengers in matching colours board on their own, and full ferries sail away with a toot. Plan ahead: when every berth is full and nobody at the front of the queue can board, the harbour jams!

- **Think a few ferries ahead.** Only the ferry at a pier's open end can leave, so dig out the right colour in time.
- **Big and small ferries:** 3 seats or 6, with seats that fill up as passengers walk aboard.
- **Harbour twists:** mystery ferries under tarpaulins, ferries chained with a coloured padlock, tug pairs that leave together, double piers open at both ends, and families who need two seats side by side.
- **Build island towns.** Every passenger is a visitor. Put up the Bait Shop, the Harbour Café, the Old Lighthouse and more, then open a new ferry route on the Sea Chart to the next island, from Fisher's Cove to Sunset Isle.
- **3,000+ checked harbours,** plus endless ones after that. Every harbour can be cleared.
- **Four handy power-ups:** Compass, Extra Berth, Crane and Megaphone.
- **A Daily Regatta** that's the same for everyone, with a streak and a calendar.
- **Make it yours:** harbour themes, ferry paints and wakes.
- **Friendly:** no timers, gentle seaside music, and colour-blind symbols on every ferry and passenger.
- **Available in 10 languages.**

## How to play (portals ask for this)
Tap a pier to cast off the ferry at its open end (the top; a double pier opens at the bottom too). It sails into a free berth, and passengers of its colour board from the front of the queue. A full ferry sails away and frees its berth. If every berth is full and the passenger at the front can't board, the harbour jams. Clear every ferry to win. Play without undos for 3 stars. Keys 1–9 cast off from piers 1–9, Z undoes, and Q/W/E/R use the power-ups.

## Tags and keywords
puzzle, ferry, boat, harbour, bus jam, parking jam, color sort, logic, relaxing, casual, brain, hypercasual, mobile

**App store keywords:** ferry jam, boat jam, bus jam, harbour, color sort, parking puzzle, relaxing, logic

## Category
Puzzle (sub-genre: jam / colour sort). Content: suitable for everyone, with no violence, chat or gambling.

## Assets by platform

| Platform | What it asks for (from its docs, checked 2026-11-12) | Files in `press/` |
|---|---|---|
| **CrazyGames** | Covers 1920×1080, 800×1200, 800×800. Plus 15–20 s videos (1080p 16:9 and 2:3, ≤ 50 MB, no sound) | `cover-1920x1080.png`, `portrait-800x1200.png`, `square-1024.png` (scale to 800). **Videos still to record** |
| **Poki** (not this game's route) | Square full-bleed thumbnail ≥ 628×628, **no text**. Plus an animated thumbnail | `icon-1024-notext.png` |
| **GameDistribution** | Not officially published; commonly 512×384, 512×512, 512×340, 1280×720, 1280×550 | `landscape-512x384.png`, `square-512.png`, `cover-1280x720.png`. Crop others from `cover-1920x1080.png` |
| **GamePix** | Icon + cover (sizes not public) | `square-512.png`, `cover-1280x720.png` |
| **GameMonetize** | Not documented; 512×384 is typical | `landscape-512x384.png` |
| **Playgama** | Optional covers, icons, screenshots and video. Description + how-to-play required | Any of the above |
| **YouTube Playables** | Thumbnails in several ratios, **no logos or branding**; exact sizes in the Developer Portal | `cover-1920x1080-notext.png`, `icon-1024-notext.png` |
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (Fisher's Cove, Festival Pier, Sunset Isle). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc07-harbor-hustle`. The zips are in `dist/zips/`.
- [ ] **CrazyGames:** upload `hc07-harbor-hustle-crazygames.zip`. Tick **"Progress Save"** so the SDK data module (cloud save) is on. Basic Launch first.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the jam screen's "+1 berth" needs them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads.
- [ ] **GamePix:** test in a 640×480 iframe; check that 6-pier Regatta harbours are still tappable at that size.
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
  | `harbor_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `harbor_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `harbor_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `harbor_powerup_bundle` | consumable | 5 Compasses + 3 Extra Berths + 2 Cranes + 2 Megaphones |
  | `harbor_cosmetics_all` | non-consumable | Every harbour theme, ferry paint and wake sold in the shop |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
