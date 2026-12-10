# Catnap Shuffle — Phone app build

The app is the same game wrapped with **Capacitor 8**. The `app` build uses forge's app driver (`forge/src/platform/drivers/app.ts`) for:
- AdMob ads, Google's consent form (UMP) and Apple's tracking prompt (ATT)
- saves through Capacitor Preferences
- phone vibration through Capacitor Haptics (a tick for every tile a dragged cat crosses)

It also adds `src/game/app-extras.ts` (on top of forge's shared `forge/src/app/app-extras.ts`) for in-app purchases (cordova-plugin-purchase) and the opt-in daily reminder (Local Notifications).

The Android project has been generated in `android/`. **It has not been compiled here:** this machine has no JDK or Android SDK.

## One-time setup
1. Install **Android Studio**. It includes a JDK and the Android SDK.
2. iOS needs a Mac with Xcode. Run `npx cap add ios` there.

## Build and run (Android)
From `Quarkade/`:

```bash
node forge/tools/build-all.ts 01-hypercasual/hc10-catnap-shuffle app
```

```bash
cd 01-hypercasual/hc10-catnap-shuffle && node ../../node_modules/@capacitor/cli/bin/capacitor sync android
```

Then open `01-hypercasual/hc10-catnap-shuffle/android` in Android Studio and press Run.

**Level packs:** the app ships whatever is in `public/packs/` at build time. Build after `pack-0.json`, `pack-1.json` and `daily.json` are all there; past level 1020 the app builds each level on the phone while you play the one before.

**App icon and splash** (source: `resources/icon.png`, 1024×1024, a copy of `press/icon-1024-notext.png`):

```bash
cd 01-hypercasual/hc10-catnap-shuffle && npx @capacitor/assets generate --android --iconBackgroundColor "#3f9a8c" --splashBackgroundColor "#fbe9d4"
```

## Before release
- **AdMob:**
  - Put your App ID in `android/app/src/main/AndroidManifest.xml`; it currently holds Google's test ID.
  - Build with `VITE_ADMOB_INTERSTITIAL=...` and `VITE_ADMOB_REWARDED=...`. Without them the app uses Google's test ad units.
- **In-app products:** create the product IDs listed in `STORE.md` in Play Console and App Store Connect.
- **App ID:** `com.quarkade.catnapshuffle` in `capacitor.config.json`. Change it if you rename the game; it can't change after the first upload.
- **Privacy policy:** host `legal/privacy.html` and add its URL to the store listing.
- **Test on a real low-end Android phone:**
  - 60 fps on the biggest late-game room (a Big Nap: 7×7 with 11–12 cats, Zzz drifting from each)
  - a level past 1020 builds in under about 15 s on the phone (it builds in a worker while you play the one before)
  - drags follow the finger closely and the tile ticks feel right
  - the app pauses when it goes to the background and resumes cleanly
  - ads, the consent form, purchases (with test accounts) and the reminder
