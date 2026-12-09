# Untwine — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art is in
`press/` (made with `?press=1` on the dev server; see `src/dev/press.ts`).

> **Name check (2026-12-09):**
> - **Exact name:** no game called "Untwine" turned up.
> - **Taken or close:**
>   - "UnTwist" (a small itch.io prototype), "Untangle" (Simon Tatham's puzzle and others), "Tangled"
>   - rope games such as "Twisted Tangle" (Rollic), "Tangle Master 3D" and "Rope Escape Master"
>   - "Twisted Lights" (a wire-matching holiday puzzle on the App Store)
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision (2026-12-09): "Untwine"** (your choice). On app stores, use a subtitle such as **"Untwine: Tangled Lights Puzzle"**. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update:
> - `src/data/strings.ts` → `title` (and `title` in the 9 files in `src/data/i18n/`)
> - `index.html` → `<title>`
> - `src/dev/press.ts` → `TITLE`, then re-run the press render
> - `capacitor.config.json` → `appName`
> - `android/app/src/main/res/values/strings.xml`

## Short description (≤ 80 characters)
Untangle the festival lights: free a string and watch it glow and float away!

## Long description
Untwine is a cosy puzzle of tangled festival lights. Strings of bulbs hang between brass hooks on a wooden board. Drag a hook to an empty hole: when a string crosses nothing, every bulb switches on and it floats up into the night sky. Free one, and the next might come loose too. Light every string before your moves run out!

- **See the knot.** Few empty holes and a move limit mean every move counts.
- **Cascades:** freeing one string can free the next, and the next.
- **Twists:** garlands with a middle hook, nailed hooks, lamp posts, shared hooks and padlocked hooks.
- **Light up a festival town.** Every string you free goes up in the town: shop lights in Lantern Lane, gondolas on the Canal Bridge, the big wheel at the Hilltop Fair, six places in all.
- **3,000+ checked boards,** plus endless ones after that. Every board can be solved within its moves.
- **Four handy power-ups:** Spark, Extra Moves, Scissors and Swap.
- **A Daily Glow** that's the same for everyone, with a streak and a calendar.
- **Make it yours:** night themes, bulb styles and float-away trails.
- **Calm and friendly:** no timers, a warm festival-night tune, drag or tap to move, and colour-blind symbols on every string.
- **Available in 10 languages.**

## How to play (portals ask for this)
Drag a hook to an empty hole (or tap a hook, then tap a hole). That's one move. A string that crosses nothing lights up and floats away, freeing its holes. Light every string before the moves run out. Play without undos for 3 stars. Z undoes, and Q/W/E/R use the power-ups.

## Tags and keywords
puzzle, untangle, tangle, rope, lights, knot, logic, relaxing, calm, casual, brain, hypercasual, mobile

**App store keywords:** untangle, tangle, rope puzzle, knot, lights, relaxing, logic, brain

## Category
Puzzle (sub-genre: untangle / logic). Content: suitable for everyone, with no violence, chat or gambling.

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
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (Lantern Lane, Canal Bridge, Hilltop Fair). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc08-untwine`. The zips are in `dist/zips/`.
- [ ] **CrazyGames:** upload `hc08-untwine-crazygames.zip`. Tick **"Progress Save"** so the SDK data module (cloud save) is on. Basic Launch first.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the out-of-moves "+5 moves" needs them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads.
- [ ] **GamePix:** test in a 640×480 iframe; check that the 6 × 8 boards are still draggable at that size.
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
  | `untwine_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `untwine_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `untwine_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `untwine_powerup_bundle` | consumable | 5 Sparks + 3 Extra Moves + 2 Scissors + 2 Swaps |
  | `untwine_cosmetics_all` | non-consumable | Every night theme, bulb style and trail sold in the shop |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
