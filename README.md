<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo/glimmark-wordmark-dark.svg" />
    <img src="assets/logo/glimmark-wordmark.svg" alt="Glimmark" width="360" />
  </picture>
</h1>

<p align="center">
  Highlight PDFs on your phone, see them on your PC. Highlights sync through a folder in your Google Drive. No accounts, no API keys.
</p>

<p align="center">
  <a href="https://github.com/abubakarsiddik31/glimmark/actions/workflows/ci.yml"><img src="https://github.com/abubakarsiddik31/glimmark/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license" /></a>
</p>

> **Status: early development.** The web app works today and is hosted:
> **[Open the web app](https://abubakarsiddik31.github.io/glimmark/app/)** (folder sync needs desktop
> Chrome or Edge; reading and highlighting work in any modern browser). The Windows, Mac and Android apps
> are built by CI but not released yet: Windows has been tested on one PC, the Mac app on one Apple
> Silicon Mac, Android not yet on a phone. You can also run it from source (see [Quick start](#quick-start)).

<p align="center">
  <a href="https://abubakarsiddik31.github.io/glimmark/#demo">
    <img src="docs/public/demo-poster.jpg" alt="Watch the 60-second Glimmark demo" width="720" />
  </a><br />
  <a href="https://abubakarsiddik31.github.io/glimmark/#demo">Watch the 60-second demo</a> · <a href="https://abubakarsiddik31.github.io/glimmark/guide/walkthrough">Step-by-step walkthrough</a>
</p>

![Glimmark reader with colored highlights and the selection toolbar](docs/images/reader.png)

## Why Glimmark

Most PDF readers either write your highlights into the PDF (two devices edit one file, and you get
conflicted copies) or lock them in a vendor's cloud behind an account. If your papers and books already
live in Google Drive, you shouldn't need either.

Glimmark keeps the PDF untouched and saves your highlights, notes and reading position as small files in
**a folder you pick**. The Google Drive app you already have syncs that folder. Glimmark itself has no
server, no sign-in and no Google API keys, so there is nothing to host and nothing to pay for.

## How it works

1. You pick one folder, for example `My Drive/Glimmark`, once per device.
2. Each device writes **only its own file per PDF**: `<pdf-fingerprint>.<device-id>.glimmark.json`.
   Since every file has exactly one writer, your sync service never creates "conflicted copy" files.
3. When you open a PDF, Glimmark reads every device's file for it and merges them. The merge is
   conflict-free: the same set of files always gives the same result, in any order, so two devices
   highlighting offline never lose anything and you are never asked to resolve anything.
4. PDFs are identified by a hash of their content, not by name or location, so renaming or moving a file
   keeps its highlights. Your original PDFs are never rewritten unless you save.
5. Each device also writes a small `library.<device-id>.glimmark.json` listing its PDFs (name, page count,
   where you are). Your other devices show these under **On your other devices**, so a new device knows
   what you have, and opening a PDF there continues from the page you stopped on.
6. Glimmark also keeps one copy of each PDF in the folder, `pdf.<pdf-fingerprint>.glimmark.pdf`, so a
   device that never had the PDF can open it from there. Every device agrees on the name, so each PDF is
   uploaded once. Turn this off on the sync card if you would rather keep PDFs out of the folder.

The same idea works with any folder-syncing service (Dropbox, OneDrive, Syncthing), because Glimmark only
needs a folder. Details: [docs/01-architecture.md](docs/01-architecture.md).

## Features

Works today in the web app:

- **Library:** add several PDFs at once with the picker or by dropping them on the page, search and
  sort them, tag them, rename or remove one (with undo), and see each one's cover, reading progress and
  highlight count. The search also finds words in every document's highlights and notes. Password-protected PDFs ask for the password; damaged or non-PDF files say so.
- **Highlights:** five marker colors, plus underline and strikethrough, a note on any mark, and a
  highlights panel that jumps to each one. Bookmark pages with `B`; bookmarks sync too.
- **Edge-style PDF tools:** contents and page thumbnails, zoom and fit, rotate, one or two page views,
  find in document, draw, add text, erase, full screen.
- **Read aloud:** uses the voices your browser provides.
- **Save and print with your marks:** writes highlights and drawings into a copy of the PDF as standard
  annotations, so other apps can read them. Your original is never changed. Highlights also download
  as Markdown, CSV or JSON, one document at a time or the whole library.
- **Folder sync:** the flow above, on desktop Chrome and Edge. Other browsers can read and highlight
  locally but cannot pick a sync folder yet.
- **Scanned PDFs:** on-device text recognition makes them searchable, selectable and highlightable.
- **Keyboard:** page, zoom, rotate and tool shortcuts; press `?` in the reader for the full list.
- **Offline first:** everything is stored on the device, and the installed web app opens documents you
  have already added without a network; sync catches up when the folder is reachable.

Status by platform:

| Platform | Status                                                                                                                                                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web      | Works today.                                                                                                                                                                                                                                                                       |
| Android  | Written and unit-tested (Capacitor app, a native Drive-folder plugin, Open with Glimmark, OCR bundled), **not yet tested on a device**. CI builds a debug APK; the [device checklist](apps/mobile/README.md) is next.                                                              |
| Windows  | Tauri 2 app with a native sync folder, Open with Glimmark and an NSIS installer. Built, unit-tested, and driven through its main flows on one Windows 11 PC; **not yet tried on a clean machine or with a real Google Drive folder**. See the [checklist](apps/windows/README.md). |
| macOS    | The same Tauri app built for the Mac: a native sync folder in Google Drive, Open With in Finder, printing through Preview. CI builds an unsigned Apple Silicon `.dmg` ([how to open it](apps/windows/README.md#install-on-a-mac)); tried from source on one Mac.                   |

What comes next is on the [roadmap](docs/02-roadmap.md).

| Library and sync folder                                                      | Highlights panel                                                          |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![Library with the sync-folder card and three PDFs](docs/images/library.png) | ![Highlights panel listing marks with a note](docs/images/highlights.png) |

## Quick start

Requires [Node.js](https://nodejs.org) 24 and [pnpm](https://pnpm.io) 10.

```sh
git clone https://github.com/abubakarsiddik31/glimmark.git
cd glimmark
pnpm install
pnpm dev
```

Open <http://localhost:5173>, choose **Add PDF**, and select some text. To try folder sync, choose a
folder in your Google Drive for desktop (or any local folder) in desktop Chrome or Edge.

Before sending a change, run the full check (formatting, lint, types, tests):

```sh
pnpm check
```

## Repository layout

| Path              | What                                                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`        | Web app and PWA, the reference host                                                                                                            |
| `apps/mobile`     | Android shell ([Capacitor](apps/mobile/README.md)), not yet device-tested                                                                      |
| `apps/windows`    | Desktop shell for Windows and macOS ([Tauri 2](apps/windows/README.md)), installer and `.dmg` build, not yet tested on a clean machine         |
| `packages/core`   | Data model, conflict-free merge, sync engine, folder storage (pure TypeScript, tested)                                                         |
| `packages/viewer` | PDF.js rendering, content fingerprints, highlight overlay                                                                                      |
| `packages/app`    | Shared React UI used by every app                                                                                                              |
| `design-system/`  | Design tokens and rules                                                                                                                        |
| `docs/`           | [Product brief](docs/00-product-brief.md), [architecture](docs/01-architecture.md), [roadmap](docs/02-roadmap.md), [design](docs/03-design.md) |
| `assets/logo/`    | Logo SVGs, generated by `scripts/gen-logo.mjs`. `pnpm icons` regenerates every app icon and favicon from them                                  |

## Contributing

Issues and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md): it covers setup,
`pnpm check`, and the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) format used
for commit messages. Use [GitHub Issues](https://github.com/abubakarsiddik31/glimmark/issues) for bugs
and ideas.

## License

[MIT](LICENSE) © Abu Bakar Siddik
