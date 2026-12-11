# Glimmark for Windows (Tauri 2)

Thin Tauri shell around the shared React app in `packages/app`.

## Prerequisites

- Rust (stable) — `rustup`
- Visual Studio Build Tools with the "Desktop development with C++" workload
- WebView2 runtime (preinstalled on Windows 11)

## First run

```powershell
# from the repo root: create the Windows icon set from the 1024 px source
pnpm --filter @glimmark/windows tauri icon ../../assets/icon-1024.png

pnpm --filter @glimmark/windows tauri:dev     # run
pnpm --filter @glimmark/windows tauri:build   # MSI + NSIS installer
```

## Status

The Rust side and `tauri.conf.json` are scaffolded but **not yet compiled**. M6 adds PKCE loopback
sign-in, Credential Manager token storage and opening a PDF passed on the command line (file association).
