# Rinse Reveal — Phone app build

The app is the same game wrapped with **Capacitor 8**. The `app` build uses forge's app driver (`forge/src/platform/drivers/app.ts`) for:
- AdMob ads, Google's consent form (UMP) and Apple's tracking prompt (ATT)
- saves through Capacitor Preferences
- phone vibration through Capacitor Haptics (light ticks while grime comes off, nothing on clean areas, a bump when a sticker chips, a buzz at the reveal)

It also adds `src/game/app-extras.ts` (on top of forge's shared `forge/src/app/app-extras.ts`) for in-app purchases (cordova-plugin-purchase) and the opt-in daily reminder (Local Notifications).

The Android project has been generated in `android/`. **It has not been compiled here:** this machine has no JDK or Android SDK.

## One-time setup
1. Install **Android Studio**. It includes a JDK and the Android SDK.
2. iOS needs a Mac with Xcode. Run `npx cap add ios` there.

## Build and run (Android)
From `Quarkade/`:

```bash
node forge/tools/build-all.ts 01-hypercasual/hc12-rinse-reveal app
```

```bash
cd 01-hypercasual/hc12-rinse-reveal && node ../../node_modules/@capacitor/cli/bin/capacitor sync android
```

Then open `01-hypercasual/hc12-rinse-reveal/android` in Android Studio and press Run.

**Levels:** no level packs. Every level is made in a worker on the phone, including sizing its tank with the washing bot (200–600 ms on a laptop, so allow a second or two on a low-end phone), and the next one is made while you play.

**App icon and splash** (source: `resources/icon.png`, 1024×1024, a copy of `press/icon-1024-notext.png`):

```bash
cd 01-hypercasual/hc12-rinse-reveal && npx @capacitor/assets generate --android --iconBackgroundColor "#2f9fd8" --splashBackgroundColor "#bfe6ff"
```

## Before release
- **AdMob:**
  - Put your App ID in `android/app/src/main/AndroidManifest.xml`; it currently holds Google's test ID.
  - Build with `VITE_ADMOB_INTERSTITIAL=...` and `VITE_ADMOB_REWARDED=...`. Without them the app uses Google's test ad units.
- **In-app products:** create the product IDs listed in `STORE.md` in Play Console and App Store Connect.
- **App ID:** `com.quarkade.rinsereveal` in `capacitor.config.json`. Change it if you rename the game; it can't change after the first upload.
- **Privacy policy:** host `legal/privacy.html` and add its URL to the store listing.
- **Test on a real low-end Android phone:**
  - 60 fps while spraying a Big Wash (a 140 × 172 grid; its textures are re-uploaded every frame you spray)
  - the nozzle aims just above the finger and the spray reads clearly; the tick haptics feel right
  - a two-sided object flips cleanly
  - a level is ready in under about 2 s when you reach it
  - the app pauses when it goes to the background and resumes cleanly
  - ads, the consent form, purchases (with test accounts) and the reminder
