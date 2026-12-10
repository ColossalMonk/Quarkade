# Catnap Shuffle — Store and portal listing kit

Everything needed to fill in each portal's submission form and the app store listings. Art is in
`press/` (made with `?press=1` on the dev server; see `src/dev/press.ts`).

> **Name check (2026-12-10):**
> - **Exact name:** no game called "Catnap Shuffle" turned up.
> - **Close:**
>   - "cat nap" (an itch.io prototype), Snuggle Puzzle, Nekograms
>   - cat sliding-block reskins: Cat Block Slide Puzzle, Unblock Cat, Neko Sliding, Cat Block
>   - cats sliding out of a grid: Cat Escape! / Cat Away Jam, Meow Away
> - **Trademark:** no search done (USPTO and EUIPO weren't checked).
>
> **Decision (2026-12-10): "Catnap Shuffle"** (your choice, kept from the catalog). On app stores, use a subtitle such as **"Catnap Shuffle: Cat Slide Puzzle"**. Check the name again, and search the trademark registries, before the app-store launch.
>
> If it ever needs renaming, update:
> - `src/data/strings.ts` → `title` (and `title` in the 9 files in `src/data/i18n/`)
> - `index.html` → `<title>`
> - `src/dev/press.ts` → `TITLE`, then re-run the press render
> - `capacitor.config.json` → `appName`
> - `android/app/src/main/res/values/strings.xml`

## Short description (≤ 80 characters)
Slide the sleepy cats so the mouse can sneak home, but don't wake them up!

## Long description
Catnap Shuffle is a cosy sliding puzzle on a living-room rug. Long, sleepy cats are curled up across the floor, and a little mouse needs a clear path to its hole. Slide the cats along their length to open the way, but be gentle: every cat can be moved twice, and a third slide wakes it up!

- **A sliding puzzle with a twist:** the classic slide-the-blocks idea, where every move matters because the cats are trying to sleep.
- **Plan ahead:** a cat on its last slide shows a "!", kittens wake after a single slide, and cushions let a cat settle back into a deep sleep.
- **New surprises as you go:** kittens, comfy cushions, two mice at once, big fluffy cats two tiles wide, and a robot vacuum that bumbles back and forth.
- **Collect 48 cat breeds.** New breeds join your rooms as you play: from the House Cats (Tabby, Ginger, Tuxedo, Calico…) to Shorthairs, Fluffy Friends, Curious Coats, World Travellers and the Legends. Six album pages to fill.
- **Endless rooms, every one solvable:** the game solves each room before you see it, so there's always a way through without waking a cat.
- **Four handy power-ups:** Whisker Hint, Lullaby, Basket and Cheese Lure.
- **A Daily Nap** that's the same for everyone, with a streak.
- **Make it yours:** room themes, mouse hats and Zzz styles.
- **Relaxed:** no timer, free undo, and slides-left numbers on every cat if you like.
- **Available in 10 languages.**

## How to play (portals ask for this)
Drag a cat along its length to slide it. Clear a path so the mouse can run straight to its hole. Each cat can be slid twice (a kitten once) before it wakes up; a cat lying on a cushion settles back to sleep. Solve the room in close to the fewest slides for 3 stars. Tap a cat to see how many slides it has left. On a keyboard, Tab picks a cat, the arrow keys slide it, Z undoes, and Q/W/E/R use the power-ups.

## Tags and keywords
cat, cats, kitten, sliding puzzle, slide, unblock, block puzzle, logic, brain, cosy, cute, relaxing, casual, hypercasual, mobile

**App store keywords:** cat puzzle, sliding puzzle, unblock, cute cats, cozy, logic, brain teaser, relaxing

## Category
Puzzle (sub-genre: sliding block / logic). Content: suitable for everyone, with no violence, chat or gambling.

## Assets by platform

| Platform | What it asks for (from its docs, checked 2026-11-12) | Files in `press/` |
|---|---|---|
| **CrazyGames** | Covers 1920×1080, 800×1200, 800×800. Plus 15–20 s videos (1080p 16:9 and 2:3, ≤ 50 MB, no sound) | `cover-1920x1080.png`, `portrait-800x1200.png`, `square-1024.png` (scale to 800). **Videos still to record** (a room solved in a few slides, with the mouse running home) |
| **Poki** (not this game's route) | Square full-bleed thumbnail ≥ 628×628, **no text**. Plus an animated thumbnail | `icon-1024-notext.png` |
| **GameDistribution** | Not officially published; commonly 512×384, 512×512, 512×340, 1280×720, 1280×550 | `landscape-512x384.png`, `square-512.png`, `cover-1280x720.png`. Crop others from `cover-1920x1080.png` |
| **GamePix** | Icon + cover (sizes not public) | `square-512.png`, `cover-1280x720.png` |
| **GameMonetize** | Not documented; 512×384 is typical | `landscape-512x384.png` |
| **Playgama** | Optional covers, icons, screenshots and video. Description + how-to-play required | Any of the above |
| **YouTube Playables** | Thumbnails in several ratios, **no logos or branding**; exact sizes in the Developer Portal | `cover-1920x1080-notext.png`, `icon-1024-notext.png` |
| **Google Play / App Store** | Icon 512 (Play) / 1024 (Apple). Phone screenshots, feature graphic 1024×500 (Play) | `icon-1024-notext.png`, `screenshot-*-1080x1920.png` (House, Moonlit and Cabin rooms). Feature graphic: crop from `cover-1920x1080.png` |

The press art has no HUD. Store screenshots with the real UI should be taken on a phone or emulator.

## Portal submission checklist
- [ ] Build: `node forge/tools/build-all.ts 01-hypercasual/hc10-catnap-shuffle`. The zips are in `dist/zips/`.
- [ ] **Level packs:** check `public/packs/` holds `pack-0.json`, `pack-1.json` and `daily.json` before zipping. Without them the game still works, but builds each level in the browser (3–12 s).
- [ ] **CrazyGames:** upload `hc10-catnap-shuffle-crazygames.zip`. Tick **"Progress Save"** so the SDK data module (cloud save) is on. Basic Launch first.
- [ ] **GameDistribution:**
  - set `VITE_GD_GAME_ID` before building
  - switch on rewarded ads in the dashboard (the "calm the cat" and power-up ads need them)
  - watch one full pre-roll from the admin iframe to activate
- [ ] **GameMonetize:** set `VITE_GM_GAME_ID` before building.
- [ ] **Playgama:** `playgama-bridge-config.json` is written into the build automatically. Add your GameDistribution game ID under `platforms.game_distribution` if you distribute through it.
- [ ] **YouTube Playables:** run Google's bundle analyzer on `dist/youtube`, and enable ads in the Developer Portal for the rewarded ads.
- [ ] **GamePix:** test in a 640×480 iframe; check the cats are still easy to drag at that size.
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
  | `catnap_remove_ads` | non-consumable | Interstitials off; rewarded ads stay |
  | `catnap_starter_pack` | non-consumable | 2,000 coins + 3 of each power-up |
  | `catnap_coins_small` / `_medium` / `_large` | consumable | 1,000 / 3,000 / 8,000 coins |
  | `catnap_powerup_bundle` | consumable | 5 Whisker Hints + 3 Lullabies + 2 Baskets + 2 Cheese Lures |
  | `catnap_cosmetics_all` | non-consumable | Every room theme, mouse hat and Zzz style sold in the shop |

- **AdMob setup:**
  - Replace the test App ID in `android/app/src/main/AndroidManifest.xml`.
  - Build with `VITE_ADMOB_INTERSTITIAL` and `VITE_ADMOB_REWARDED` set to your ad unit IDs. Without them, Google's test units are used.
- **Privacy policy URL:** your hosted `legal/privacy.html`.
