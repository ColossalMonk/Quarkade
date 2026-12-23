# Latte Pour — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art is in
`press/` (made with `?press=1` on the dev server; see `src/dev/press.ts`).

> **Name check (2026-12-17):**
> - **Exact name:** no game called "Latte Pour" turned up.
> - **Close:** Latte Throwdown (a board game), Latte Rush (a game-jam game), Latte Art Game (iPad), Coffee Latte Art, Perfect Coffee 3D, Pour Decisions (Steam), Coffee Game (a browser espresso bar).
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision (2026-12-17): "Latte Pour"** (your choice, kept from the catalog). On app stores, use a subtitle such as **"Latte Pour: Coffee Art"**. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update:
> - `src/data/strings.ts` → `title` (and `title` in the 9 files in `src/data/i18n/`)
> - `index.html` → `<title>`
> - `src/dev/press.ts` → `TITLE`, then re-run the press render
> - `capacitor.config.json` → `appName`
> - `android/app/src/main/res/values/strings.xml`

## Short description (≤ 80 characters)
Pour steamed milk, steer the stream and match the latte art your regulars order!

## Long description
Latte Pour is a cosy, satisfying café game about the pour itself. A regular hands you their order card: a heart, a tulip, a rosetta. Hold to pour steamed milk into the espresso and steer the stream. The milk really flows: keep still and it blooms, pour again behind it and the first bloom folds into a crescent, wiggle and leaves ripple out, swipe through and a heart snaps into shape.

- **Real flowing milk:** every design comes from how you pour, not from tracing a stencil.
- **Match the card:** your cup is scored against the order. 90% match for three stars.
- **A steady hand:** the cup only holds so much, and pouring at the rim or whipping the jug spills. Three spills and it's a fresh cup.
- **13 designs:** hearts, tulips, rosettas, stacked hearts, winged tulips, a swan, twin hearts in big bowls, and etched flowers and feathers with a toothpick.
- **Coloured milks:** matcha, ube and golden milk for two-tone art.
- **Six cafés and 48 regulars:** from a Corner Café to a Tokyo kissaten and a rooftop garden. Win them over and they join your album.
- **Four handy power-ups:** Ghost Guide, Slow Pour, Spoon and Rich Foam.
- **A Daily Pour** that's the same for everyone, with a streak.
- **Make it yours:** cups and saucers, copper and gold jugs, marble and terrazzo counters, rainy-window and night light.
- **Endless orders,** each one checked by a shaky "human" pour so it can always be matched.
- **Available in 10 languages.**

## How to play (portals ask for this)
Hold on the coffee to pour milk; drag to steer the stream (on touch screens the jug pours just above your finger). Keep still to bloom a circle. Let go and pour again just behind it to stack a tulip. Swipe quickly through the foam to pull a heart's point. Wiggle side to side while drifting back for a rosetta. Tap Serve when your cup looks like the order card (or it's served when full). Stay clear of the dashed rim band and don't whip the jug: three spills ruin the cup. On etching levels, tap Etch and drag the toothpick through the foam. J switches jugs, Enter serves, Q/W/E/R use the power-ups.

## Tags and keywords
latte art, coffee, barista, cafe, pour, satisfying, relaxing, asmr, drawing, casual, hypercasual, mobile

**App store keywords:** latte art, coffee, barista, café, pour, satisfying, relaxing, asmr

## Category
Casual (sub-genre: satisfying / café). Content: suitable for everyone, with no violence, chat or gambling.

## Assets by platform

| Platform | What it asks for (from its docs, checked 2026-11-12) | Files in `press/` |
|---|---|---|
| **CrazyGames** | Covers 1920×1080, 800×1200, 800×800. Plus 15–20 s videos (1080p 16:9 and 2:3, ≤ 50 MB, no sound) | `cover-1920x1080.png`, `portrait-800x1200.png`, `square-1024.png` (scale to 800). **Videos still to record** (a heart's pull-through, a rosetta wiggle, a golden tulip) |
| **Poki** (not this game's route) | Square full-bleed thumbnail ≥ 628×628, **no text**. Plus an animated thumbnail | `icon-1024-notext.png` |
| **GameDistribution** | Not officially published; commonly 512×384, 512×512, 512×340, 1280×720, 1280×550 | `landscape-512x384.png`, `square-512.png`, `cover-1280x720.png`. Crop others from `cover-1920x1080.png` |
| **GamePix** | Icon + cover (sizes not public) | `square-512.png`, `cover-1280x720.png` |
| **GameMonetize** | Not documented; 512×384 is typical | `landscape-512x384.png` |
| **Playgama** | Optional covers, icons, screenshots and video. Description + how-to-play required | Any of the above |
| **YouTube Playables** | Thumbnails in several ratios, **no logos or branding**; exact sizes in the Developer Portal | `cover-1920x1080-notext.png`, `icon-1024-notext.png` |
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (a tulip at the Corner Café, a golden tulip at the Paris Bistro, matcha stacked hearts in Tokyo). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc13-latte-pour`. The zips are in `dist/zips/`. (No level packs: levels are made in a worker in a few hundred milliseconds.)
- [ ] **CrazyGames:** upload `hc13-latte-pour-crazygames.zip`. Tick **"Progress Save"** so the SDK data module (cloud save) is on. Basic Launch first.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the fresh-cup and power-up ads need them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads.
- [ ] **GamePix:** test in a 640×480 iframe; check the order card, the gauges and the Serve button still fit at that size.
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
  | `latte_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `latte_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `latte_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `latte_powerup_bundle` | consumable | 5 Ghost Guides + 3 Slow Pours + 2 Spoons + 2 Rich Foams |
  | `latte_cosmetics_all` | non-consumable | Every cup, jug, counter and light |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
