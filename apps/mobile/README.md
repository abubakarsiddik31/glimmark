# Glimmark for Android (Capacitor)

Thin Capacitor shell around the shared React app in `packages/app`.

## Prerequisites

- Android Studio (includes the SDK) and JDK 21
- `ANDROID_HOME` set

## First run

```powershell
pnpm --filter @glimmark/mobile cap:add      # one time: generates apps/mobile/android
pnpm --filter @glimmark/mobile android      # builds web assets, syncs, opens Android Studio
```

## Icons

`resources/` holds the source icons (`icon-only.png`, adaptive `icon-foreground.png` and `icon-background.png`),
generated from `assets/logo/*.svg` by `pnpm icons` (repo root). After `cap:add`, turn them into the Android
mipmaps with `npx @capacitor/assets generate --android`.

## Status

The Capacitor config and web entry are scaffolded; the `android/` project has not been generated yet.
M5 adds a Storage Access Framework folder adapter (pick a Google Drive folder in the system picker), the `.pdf` intent filter and the share target. No sign-in or API keys are involved. Spike M0.5 verifies that Drive folders are writable first.
