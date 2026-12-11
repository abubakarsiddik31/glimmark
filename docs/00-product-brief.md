# Glimmark — Product Brief

> Highlight a PDF on your phone, see it on your PC. Your highlights live in a folder in **your** Google Drive. No accounts, no API keys, free.

## Name

**Glimmark** = _glimmer_ + _mark_. Short, brandable, no "Drive" in the name (Google's branding rules
forbid third-party apps using it), npm scope `@glimmark` is free. Android package id: `app.glimmark`.
Candidates rejected: Driftmark / Marginalia / Inkdrift (taken on npm), Markdrive (uses "Drive").

## Problem

Existing readers either keep annotations inside the PDF (conflicts when two devices edit the same
file, other apps don't see them), or lock them into a vendor cloud and an account. People who already
keep papers, books and notes in Google Drive have no simple, free reader that just uses a Drive folder.

## Principles

1. **A folder is the backend.** No Glimmark server, no accounts, no sign-in, no Google API or keys, no analytics. The Google Drive app already on the device does the syncing, so it is free for everyone.
2. **Least access.** Glimmark touches only the one folder the user picks.
3. **Never corrupt the PDF.** The original file is never rewritten unless the user exports.
4. **Offline first.** Everything works with no network; sync is eventually consistent.
5. **Conflict-free.** Two devices editing offline always merge without asking the user.
6. **Reading comes first.** Annotating must never get in the way of reading.

## Target user

A student/researcher/avid reader with an Android phone or tablet and a Windows PC who keeps PDFs in
Google Drive and wants highlights and reading position to follow them.

## Feature map (end to end)

Priority: **P0** = MVP, **P1** = v1.0, **P2** = later.

### 1. Setup (no account)

| Feature                                                                               | Pri |
| ------------------------------------------------------------------------------------- | --- |
| Pick a sync folder once (e.g. a folder in Google Drive); works with any synced folder | P0  |
| Plain-language explainer: "Install Google Drive, pick a folder, done"                 | P0  |
| Change folder, or delete all Glimmark files from it                                   | P1  |

### 2. Library

| Feature                                                                                                            | Pri |
| ------------------------------------------------------------------------------------------------------------------ | --- |
| Add PDFs: from the device or from the Drive folder via the system file picker, "Open with Glimmark" / share-to-app | P0  |
| Grid and list view, cover thumbnail, title, last opened, progress ring                                             | P0  |
| "Continue reading" row (synced across devices)                                                                     | P0  |
| Per-document sync badge: synced / syncing / offline-pending / error                                                | P0  |
| Sort (recent, title, most highlights), filter (has notes, unread)                                                  | P1  |
| Collections and tags                                                                                               | P1  |
| Full-text search of titles; **search across all highlights and notes**                                             | P1  |
| Remove from library (keeps Drive file untouched)                                                                   | P0  |

### 3. Reader

| Feature                                                                        | Pri |
| ------------------------------------------------------------------------------ | --- |
| Continuous scroll and single-page modes, pinch/ctrl+wheel zoom, fit width/page | P0  |
| Remember and sync last position (page + offset)                                | P0  |
| Text selection that works on touch (long-press, drag handles) and mouse        | P0  |
| Table of contents, thumbnails, go to page                                      | P1  |
| Search in document with hit navigation                                         | P1  |
| Themes: light, sepia, dark (invert-aware), brightness lock                     | P1  |
| Text reflow / reader mode                                                      | P2  |
| Scanned PDFs: on-device OCR so they can be highlighted                         | P2  |

### 4. Annotation

| Feature                                                    | Pri |
| ---------------------------------------------------------- | --- |
| Highlight in 5 colors, change color, delete, undo/redo     | P0  |
| Attach a note to a highlight                               | P0  |
| Underline and strikethrough                                | P1  |
| Tags on highlights                                         | P1  |
| Bookmarks                                                  | P1  |
| Freehand ink and stylus support (pressure, palm rejection) | P2  |
| Free-standing text notes / shapes                          | P2  |

### 5. Annotation panel ("Highlights")

| Feature                                                        | Pri |
| -------------------------------------------------------------- | --- |
| List of all highlights for the document with page, quote, note | P0  |
| Tap to jump to location, edit note, delete                     | P0  |
| Filter by color/tag, search within                             | P1  |
| Copy quote with citation (page number)                         | P1  |

### 6. Sync (the core)

| Feature                                                                                                           | Pri |
| ----------------------------------------------------------------------------------------------------------------- | --- |
| Automatic sync on open, on change (debounced), on resume, periodic; works through the Drive app already installed | P0  |
| Offline queue, resumes when connection returns                                                                    | P0  |
| Deterministic conflict-free merge (per-highlight last-writer-wins + tombstones)                                   | P0  |
| Highlights follow the PDF by content fingerprint, not by file name or Drive path                                  | P0  |
| Manual "Sync now", last-synced time, error details                                                                | P1  |
| Recover: restore from the Drive app's file version history                                                        | P2  |
| Optional end-to-end encryption of annotation data                                                                 | P2  |

### 7. Export and interoperability

| Feature                                                              | Pri |
| -------------------------------------------------------------------- | --- |
| Export annotated PDF (standard PDF annotations, opens in any viewer) | P1  |
| Export highlights as Markdown / CSV / JSON                           | P1  |
| Share a single highlight as an image card                            | P2  |
| Import existing annotations already embedded in a PDF                | P1  |

### 8. Settings and data control

| Feature                                                        | Pri |
| -------------------------------------------------------------- | --- |
| Theme, default highlight color, sync on Wi-Fi only, cache size | P1  |
| Clear local cache, view storage used in Drive                  | P1  |
| Open-source licenses, privacy policy page                      | P1  |

### 9. Platform-specific

| Platform       | Features                                                                                                        | Pri     |
| -------------- | --------------------------------------------------------------------------------------------------------------- | ------- |
| Android        | Open `.pdf` from any app (intent filter), share sheet, pick a Drive folder via the system picker, periodic sync | P0      |
| Android tablet | Two-pane layout, stylus                                                                                         | P1 / P2 |
| Windows        | Set as default `.pdf` handler, drag-and-drop, keyboard shortcuts, multi-window                                  | P1      |
| Web (PWA)      | Installable, works offline; folder sync on desktop Chromium only                                                | P0      |

## Non-goals (for now)

PDF editing or form filling, collaboration/sharing with other users, EPUB, a Glimmark-hosted cloud,
iOS-native app (the PWA covers iOS).

## Success criteria for MVP

- A highlight made on Android appears on Windows as soon as the Drive apps have synced the file (typically under a minute).
- Two devices highlighting the same PDF offline merge with zero lost highlights.
- Glimmark works with no sign-in and no network access of its own; deleting the sync folder removes all Glimmark data.
