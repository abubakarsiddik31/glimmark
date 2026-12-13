---
title: Development setup
description: Set up the Glimmark repository, run the web app and run the checks CI runs.
---

# Development setup

You need [Node.js](https://nodejs.org) 24 and [pnpm](https://pnpm.io) 10.

```sh
git clone https://github.com/abubakarsiddik31/glimmark.git
cd glimmark
pnpm install
pnpm dev
```

The web app runs at `http://localhost:5173`. Add `?test-folder` to sync into browser storage.

## Layout

| Path              | What                                              |
| ----------------- | ------------------------------------------------- |
| `apps/web`        | Web app and PWA, the reference host               |
| `apps/mobile`     | Android shell (Capacitor)                         |
| `apps/windows`    | Desktop shell for Windows and macOS (Tauri 2)     |
| `packages/core`   | Data model, merge, sync engine, folder storage    |
| `packages/viewer` | PDF.js rendering, fingerprints, highlight overlay |
| `packages/app`    | Shared React UI used by all three apps            |
| `design-system/`  | Design tokens and rules                           |
| `docs/`           | This site and the project documents               |

How the pieces fit is described in the [architecture](/architecture).

## Checks

```sh
pnpm format     # Prettier
pnpm check      # format:check, lint, typecheck, test
pnpm build      # CI also builds the web app
```

## Other apps

- Windows and macOS: see the [desktop app README](https://github.com/abubakarsiddik31/glimmark/blob/main/apps/windows/README.md).
- Android: see the [Android README](https://github.com/abubakarsiddik31/glimmark/blob/main/apps/mobile/README.md).
