# Glimmark

Highlight PDFs on your phone, see them on your PC. Highlights, notes and reading position are saved
in a **folder you pick in your Google Drive** and synced by the Drive app you already have — no
Glimmark server, no account, no API keys, no cost.

## Layout

| Path              | What                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------- |
| `apps/web`        | PWA (reference host, works anywhere)                                                   |
| `apps/mobile`     | Android app (Capacitor)                                                                |
| `apps/windows`    | Windows app (Tauri 2)                                                                  |
| `packages/core`   | Data model, conflict-free merge, sync engine, folder storage (pure TypeScript, tested) |
| `packages/viewer` | PDF.js rendering, fingerprinting, highlight overlay                                    |
| `packages/app`    | Shared React UI used by all three apps                                                 |
| `design-system/`  | Design tokens and rules                                                                |
| `docs/`           | Product brief, architecture, roadmap, design                                           |

## Quick start

Requires Node 22+ and pnpm.

```powershell
pnpm install
pnpm dev          # web app at http://localhost:5173
pnpm typecheck
pnpm test
```

Android and Windows shells have their own setup notes: [apps/mobile](apps/mobile/README.md),
[apps/windows](apps/windows/README.md).

## Docs

1. [Product brief and feature map](docs/00-product-brief.md)
2. [Architecture](docs/01-architecture.md)
3. [Roadmap](docs/02-roadmap.md)
4. [Design](docs/03-design.md)

## Status

M0 (foundations) is done: monorepo, tested merge/sync engine and folder storage, redesigned library and
reader shell. Next: an Android spike to confirm Drive folders are writable from the file picker, then
highlighting; see the roadmap.
