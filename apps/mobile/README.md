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

## Status

The Capacitor config and web entry are scaffolded; the `android/` project has not been generated yet.
M5 adds native Google sign-in, secure token storage, the `.pdf` intent filter and WorkManager sync.
