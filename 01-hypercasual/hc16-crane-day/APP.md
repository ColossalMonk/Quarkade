# Crane Day — Phone app build

The app is the same game wrapped with **Capacitor 8**. The `app` build uses forge's app driver (`forge/src/platform/drivers/app.ts`) for:
- AdMob ads, Google's consent form (UMP) and Apple's tracking prompt (ATT)
- saves through Capacitor Preferences
- phone vibration through Capacitor Haptics (a tick on a drop, a bump when a load lands or a hard hat goes, a success buzz)

It also adds `src/game/app-extras.ts` (on top of forge's shared `forge/src/app/app-extras.ts`) for in-app purchases (cordova-plugin-purchase) and the opt-in daily reminder (Local Notifications).

The Android project has been generated in `android/`. **It has not been compiled here:** this machine has no JDK or Android SDK.

## One-time setup
1. Install **Android Studio**. It includes a JDK and the Android SDK.
2. iOS needs a Mac with Xcode. Run `npx cap add ios` there.

## Build and run (Android)
From `Quarkade/`:

```bash
node forge/tools/build-all.ts 01-hypercasual/hc16-crane-day app
```

```bash
cd 01-hypercasual/hc16-crane-day && node ../../node_modules/@capacitor/cli/bin/capacitor sync android
```

Then open `01-hypercasual/hc16-crane-day/android` in Android Studio and press Run.

**Levels:** no level packs. Every level (played by the bot first) is made in a worker on the phone; the next one is made while you play. On this PC it usually takes 0.3 to 1.5 s and 4 s at worst, so time it on a slow phone.

**App icon and splash** (source: `resources/icon.png`, 1024×1024, a copy of `press/icon-1024-notext.png`):

```bash
cd 01-hypercasual/hc16-crane-day && npx @capacitor/assets generate --android --iconBackgroundColor "#e8553f" --splashBackgroundColor "#2f9ef2"
```

## Before release
- **AdMob:**
  - Put your App ID in `android/app/src/main/AndroidManifest.xml`; it currently holds Google's test ID.
  - Build with `VITE_ADMOB_INTERSTITIAL=...` and `VITE_ADMOB_REWARDED=...`. Without them the app uses Google's test ad units.
- **In-app products:** create the product IDs listed in `STORE.md` in Play Console and App Store Connect.
- **App ID:** `com.quarkade.craneday` in `capacitor.config.json`. Change it if you rename the game; it can't change after the first upload.
- **Privacy policy:** host `legal/privacy.html` and add its URL to the store listing.
- **Test on a real low-end Android phone:**
  - 60 fps on a Skyscraper (12 loads), above all in the second or so after a load lands, when the sweet spot is worked out (about 4 ms a frame on this PC)
  - a tap drops the load at once, with no felt delay; the swing speed feels fair
  - the next tower is ready without a wait; the app pauses in the background and resumes cleanly
  - ads, the consent form, purchases (with test accounts) and the reminder
