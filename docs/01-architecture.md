---
title: Architecture
description: "How Glimmark works inside: the three app shells, the folder that stands in for a server, the data model, merge and sync, storage and text recognition."
---

# Glimmark — Architecture

## Repository layout

```
glimmark/
├─ apps/
│  ├─ web/        Vite + React PWA (the reference host)
│  ├─ mobile/     Capacitor shell → Android (APK/AAB)
│  └─ windows/    Tauri 2 shell → Windows installer (NSIS) and macOS .app/.dmg
├─ packages/
│  ├─ core/       Pure TypeScript: data model, merge, sync engine, folder storage. No React.
│  ├─ viewer/     PDF.js wrapper: render pages, text layer, highlight overlay, fingerprinting
│  └─ app/        Shared React UI: library, reader, highlights panel; talks to a PlatformAdapter
├─ design-system/ Design tokens and rules (MASTER.md is the source of truth)
├─ tsconfig.base.json
└─ docs/
```

All three apps are thin **shells**. Each provides a `PlatformAdapter` (open a PDF, pick the sync folder,
platform hooks) and mounts the shared `<GlimmarkApp />` from `packages/app`. One UI, one sync
implementation; platform code is limited to the adapters.

Dependency direction: `apps/* → packages/app → packages/viewer, packages/core`; `core` depends on nothing.

## No accounts, no API keys, no cost (ADR-001)

Glimmark never talks to Google. It reads and writes **plain files in a folder**, and the Google Drive
apps that users already have do the syncing:

| Device                 | How the Drive folder is reached                                                            | Setup for the user                                            |
| ---------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| Windows                | Google Drive for desktop mounts Drive as a drive letter (e.g. `G:\My Drive\Glimmark`)      | Install Drive for desktop (free), pick the folder in Glimmark |
| macOS                  | Google Drive for desktop is a File Provider under `~/Library/CloudStorage/GoogleDrive-…`   | Install Drive for desktop (free), pick the folder in Glimmark |
| Android                | The Drive app is a _document provider_ in Android's file picker (Storage Access Framework) | Pick a Drive folder in the system picker                      |
| Web (desktop Chromium) | File System Access API on the Drive-for-desktop folder                                     | Pick the folder                                               |

There is no Google Cloud project, OAuth client, consent screen, token storage or Picker. The same design
works with any folder-syncing service (Dropbox, OneDrive, Syncthing, a USB stick) because Glimmark only
needs a folder.

**Consequences, accepted:**

- Sync latency is whatever the Drive app provides (typically seconds to a few minutes), not instant.
- Android must be able to write into a Drive folder through the file picker. **This is the first thing to
  verify (spike M0.5).** Fallback: save highlights inside the PDF file itself (see "Fallback" below).
- Browsers without the File System Access API (Firefox, Safari, Android Chrome) can read and highlight
  locally but can't pick a sync folder; use the Android or Windows app for sync.

## Storage abstraction

```ts
interface FolderAdapter {
  list(): Promise<string[]>;
  read(name: string): Promise<string | undefined>;
  write(name: string, content: string): Promise<void>;
}
```

Implementations: `FileSystemAccessFolder` (web), a native folder behind Tauri commands (Windows and macOS,
`apps/windows`: the path is remembered, nothing is asked after a restart, writes are atomic), a Storage Access Framework adapter
(Android, `apps/mobile/src/saf`, written and unit-tested but not yet run on a device), and in-memory fakes
for tests.

## Data model

All coordinates are **normalized to the page** (0..1 of width/height at rotation 0) so highlights are
independent of zoom, DPI and device.

```ts
Annotation {
  id: string            // UUID v4, generated client-side
  kind: 'highlight' | 'underline' | 'strike' | 'ink' | 'text'
  page: number          // 1-based
  rects: { x, y, w, h }[]   // normalized, one per text line
  color: string         // marker name (yellow, green, blue, pink, orange) or a #hex color
  paths?: Point[][]     // ink: one polyline per stroke (normalized)
  strokeWidth?: number  // ink: fraction of page width
  text?: string         // text box content
  fontSize?: number     // text box: fraction of page height
  quote: string         // selected text, for display, search and re-anchoring
  prefix?: string; suffix?: string   // ~32 chars of context for re-anchoring
  note?: string
  tags: string[]
  createdAt: number; updatedAt: number
  deviceId: string
  deleted?: boolean     // tombstone
}

GlimmarkDoc {
  version: 1
  fingerprint: string   // PDF.js document fingerprint (content hash)
  title?: string
  annotations: Record<id, Annotation>
  bookmarks: Record<id, Bookmark>
  readingPosition?: { page, offset, updatedAt, deviceId }
}
```

The PDF is identified by its **content fingerprint**, so renaming, moving, or re-uploading the same file
still matches its highlights.

## Files in the sync folder (ADR-002)

One file **per device per PDF**: `<fingerprint>.<deviceId>.glimmark.json`.

Why: file-sync services create "conflicted copy" files when two devices write the same file. If every
device writes only its own file, each file has exactly one writer and conflicts cannot occur. To read a
document, Glimmark merges every file that starts with `<fingerprint>.`, which is safe because merging is
commutative, associative and idempotent. Unreadable or half-synced files are skipped and picked up on a
later sync. Stray conflict copies still merge correctly.

A copy of each PDF can sit in the folder too, as `pdf.<fingerprint>.glimmark.pdf` (`pdfCopies.ts`).
It is how a device that never had a PDF opens it from **On your other devices**. The name comes from
the fingerprint, so every device agrees on it, the first device to have the PDF uploads it, and a copy
that exists is never rewritten. It does not start with `<fingerprint>.` or `library.`, so neither the
highlight store nor the catalog reads it, but it contains `.glimmark`, so every host's file rules
cover it. Binary access is optional on `FolderAdapter` (`readBytes`, `writeBytes`): a host without it
still syncs highlights. Each sync records the copies that exist in the catalog's `file` field and
starts a separate upload loop for missing ones, so a large upload never waits in front of a highlight
sync; a round that uploads anything republishes the catalog. The reader can turn uploading off;
copies already there are still listed. A copy that no device's catalog has listed for 7 days is
deleted (`orphanedCopies`, with the first-seen times kept on the device), because a sync service can
deliver a copy before the catalog that lists it. Hosts can declare a lower size limit
(`maxBinaryBytes`): Android uses 100 MB, since every byte crosses the bridge as base64.

## Merge and sync algorithm (ADR-003)

Each `GlimmarkDoc` is a state-based CRDT:

- **Per-annotation last-writer-wins** on `(updatedAt, deviceId)`.
- Deletes are tombstones so a delete beats an older edit and isn't resurrected; pruned after 90 days.
- `readingPosition` is last-writer-wins.

`syncDocument(fingerprint, local, remote)`:

1. Load the local doc; read and merge all device files from the folder.
2. `merged = merge(local, remote)`; save locally if it changed.
3. If `merged` differs from what the folder holds, write this device's file.

When every device has seen everything, no device writes, so sync goes quiet. Triggers: document open,
2 s after a local change, app resume, folder change notification where available, every few minutes
while open, and an Android periodic job.

## Authentication

None. Whoever can read and write the folder can use the data. Access control is the user's Drive
sharing and account security. Optional end-to-end encryption of the JSON files is a later feature.

## Offline and local storage

- IndexedDB (via `idb`) holds: library entries, `GlimmarkDoc`s, cached PDF blobs (LRU, user-set cap),
  first-page cover images, recognized text, the folder handle, a stable random `deviceId`, and settings.
  Per-document view settings (zoom, layout, rotation) are kept in `localStorage`.
- A failed write (for example a full device) is reported to the reader; edits stay in memory and the
  save is retried. PDF.js, the reader and pdf-lib load only when needed, so the first script is small.
- Android, Windows and macOS bundle the app locally; the web build uses a service worker for the app shell.
- Local state is the source of truth for the UI; sync is a background reconciliation.

## Highlight rendering and anchoring

1. User selects text → map the DOM `Range` in the PDF.js text layer to per-line rects → normalize.
2. Store rects + `quote/prefix/suffix`.
3. Render as an absolutely-positioned overlay above the canvas, recomputed from normalized rects on
   zoom. The overlay is independent of the text layer, so highlights show even before text loads.
4. If a re-saved PDF has the same fingerprint, rects are exact. If the fingerprint differs (edited
   file), `quote+prefix+suffix` are used to attempt fuzzy re-anchoring (later).

## Scanned PDFs (OCR)

A PDF without a text layer is detected by sampling pages (images, no text). The reader then offers
"Recognize text", which runs [tesseract.js](https://github.com/naptha/tesseract.js) in a Web Worker,
lazy-loaded so it never touches the initial bundle. The worker, wasm core and English model are
served from the app's own origin (`glimmarkOcrAssets` Vite plugin, `/ocr/`), so it works offline and
contacts no third party.

- **Engine behind an interface.** `OcrEngine` (viewer package) takes a page bitmap and returns words with
  boxes normalized to the page. A shell can supply another engine through `PlatformAdapter.createOcrEngine`.
- **Same text everywhere.** Recognized words live in `LoadedPdf.ocr`. `getPageText` and `findInPdf`
  return them for recognized pages, and the page view draws them as an invisible, selectable layer
  laid out in page orientation and turned with the page, so selection, highlight, find and read
  aloud behave as on a normal page. Highlights keep the normalized-rect model and are unchanged.
- **Progressive.** Pages nearest the reader are recognized first; a progress notice has Cancel.
- **Local only.** Results are cached per fingerprint and page in IndexedDB (`ocr` store) and are
  never written to the sync folder. Highlights made on recognized text still sync and merge as usual.

## Fallback if Android can't write to Drive folders

Write highlights into the PDF as standard annotations and save the PDF back through the file picker
(the way Xodo works). Highlights then appear in any PDF app, but two devices editing one file can
conflict, so merging gets harder. Decide after spike M0.5.

## Rotation and saving

All coordinates are stored in the page's own orientation, so turning the page only changes how they
are drawn (`rotateRect`, `rotatePoint`) and highlights stay correct at any rotation.

Saving writes a copy of the PDF with `pdf-lib` (`exportAnnotatedPdf`): highlights, underlines,
strike-throughs and drawings become standard PDF annotations other apps can read; text boxes are drawn
onto the page. The original file is never changed. Print uses the same copy.

## Export

- **Annotated PDF:** standard `/Highlight` annotations via `pdf-lib`, only on explicit export.
- **Markdown/CSV/JSON:** generated from `GlimmarkDoc`.

## Security and privacy

- No backend, no network calls at all: the app makes no requests except to load itself (web).
- Strict CSP (no `unsafe-eval`).
- Only the folder the user picked is accessed.
- "Delete my data" removes Glimmark's files from the folder.

## Testing strategy

| Layer                              | Tool                                                                 |
| ---------------------------------- | -------------------------------------------------------------------- |
| `core` merge, sync, folder storage | Vitest, convergence tests over many orderings, in-memory fake folder |
| UI components                      | Vitest + Testing Library                                             |
| E2E (web)                          | Playwright                                                           |
| Android / Windows / macOS          | Manual smoke checklist per release                                   |

## CI/CD

GitHub Actions: `pnpm install` → `typecheck`, `test`, web `build`. Release workflows later:
web → static hosting, Android → signed AAB artifact, Windows → `tauri build` NSIS artifact (`.github/workflows/windows.yml`), macOS → `tauri build` `.dmg` artifact (`.github/workflows/macos.yml`).
