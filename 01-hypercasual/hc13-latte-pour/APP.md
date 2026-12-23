# Latte Pour — Phone app build

The app is the same game wrapped with **Capacitor 8**. The `app` build uses forge's app driver (`forge/src/platform/drivers/app.ts`) for:
- AdMob ads, Google's consent form (UMP) and Apple's tracking prompt (ATT)
- saves through Capacitor Preferences
- phone vibration through Capacitor Haptics (soft ticks while pouring, a bump on a spill, a buzz when you serve a great cup)

It also adds `src/game/app-extras.ts` (on top of forge's shared `forge/src/app/app-extras.ts`) for in-app purchases (cordova-plugin-purchase) and the opt-in daily reminder (Local Notifications).

The Android project has been generated in `android/`. **It has not been compiled here:** this machine has no JDK or Android SDK.

## One-time setup
1. Install **Android Studio**. It includes a JDK and the Android SDK.
2. iOS needs a Mac with Xcode. Run `npx cap add ios` there.

## Build and run (Android)
From `Quarkade/`:

```bash
node forge/tools/build-all.ts 01-hypercasual/hc13-latte-pour app
```

```bash
cd 01-hypercasual/hc13-latte-pour && node ../../node_modules/@capacitor/cli/bin/capacitor sync android
```

Then open `01-hypercasual/hc13-latte-pour/android` in Android Studio and press Run.

**Levels:** no level packs. Every level (pouring its card and checking it with three shaky replays) is made in a worker on the phone, 0.2–1 s on a laptop, so allow a couple of seconds on a low-end phone; the next one is made while you play.

**App icon and splash** (source: `resources/icon.png`, 1024×1024, a copy of `press/icon-1024-notext.png`):

```bash
cd 01-hypercasual/hc13-latte-pour && npx @capacitor/assets generate --android --iconBackgroundColor "#c98a4b" --splashBackgroundColor "#f7e3c8"
```

## Before release
- **AdMob:**
  - Put your App ID in `android/app/src/main/AndroidManifest.xml`; it currently holds Google's test ID.
  - Build with `VITE_ADMOB_INTERSTITIAL=...` and `VITE_ADMOB_REWARDED=...`. Without them the app uses Google's test ad units.
- **In-app products:** create the product IDs listed in `STORE.md` in Play Console and App Store Connect.
- **App ID:** `com.quarkade.lattepour` in `capacitor.config.json`. Change it if you rename the game; it can't change after the first upload.
- **Privacy policy:** host `legal/privacy.html` and add its URL to the store listing.
- **Test on a real low-end Android phone:**
  - 60 fps while pouring a big rosetta (the milk model moves 20–30k particles per frame and re-uploads a 128² texture while the surface moves)
  - the jug pours just above the finger and the stream reads clearly; the pour ticks feel right
  - pull-throughs feel natural: a quick flick shouldn't spill, a whipped jug should (spill speed is `SPILL_SPEED` in `src/logic/pour.ts`)
  - a level is ready in under about 2 s when you reach it
  - the app pauses when it goes to the background and resumes cleanly
  - ads, the consent form, purchases (with test accounts) and the reminder
