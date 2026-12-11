# Glimmark

Highlight PDFs on your phone, see them on your PC. Highlights, notes and reading position sync
through **your own Google Drive** — no Glimmark server, no account, no tracking.

## Layout

| Path | What |
|---|---|
| `apps/web` | PWA (reference host, works anywhere) |
| `apps/mobile` | Android app (Capacitor) |
| `apps/windows` | Windows app (Tauri 2) |
| `packages/core` | Data model, conflict-free merge, sync engine, Drive client (pure TypeScript, tested) |
| `packages/viewer` | PDF.js rendering, fingerprinting, highlight overlay |
| `packages/app` | Shared React UI used by all three apps |
| `docs/` | Product brief, architecture, roadmap, design |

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

M0 (foundations) is done: monorepo, tested merge/sync engine, Drive client, single-page PDF viewer.
Highlighting, Google sign-in and the native shells are next; see the roadmap.
