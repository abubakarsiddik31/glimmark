# Glimmark for Windows (Tauri 2)

Thin Tauri shell around the shared React app in `packages/app`.

## Prerequisites

- Rust (stable) — `rustup`
- Visual Studio Build Tools with the "Desktop development with C++" workload
- WebView2 runtime (preinstalled on Windows 11)
- Google Drive for desktop (free), to sync the folder you pick

## First run

```powershell
pnpm --filter @glimmark/windows tauri:dev     # run
pnpm --filter @glimmark/windows tauri:build   # MSI + NSIS installer
```

## Icons

`src-tauri/icons/` holds the icons `tauri.conf.json` lists. They are generated from `assets/logo/*.svg` by
`pnpm icons` (repo root). For the full Tauri set (Store logos, macOS `.icns`), run
`pnpm --filter @glimmark/windows tauri icon ../../assets/icon-1024.png`.

## Status

The Rust side and `tauri.conf.json` are scaffolded but **not yet compiled**. M4 adds opening a PDF
passed on the command line (file association). Sync uses a Google Drive for desktop folder through the
web File System Access API, so there is no sign-in or API key.
