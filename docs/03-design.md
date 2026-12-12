---
title: Design
description: "How Glimmark's screens look and behave: the reader's tools, each screen, key interactions, accessibility and the words it uses."
---

# Glimmark — Design

Tokens, components and the shipping checklist live in
[`design-system/glimmark/MASTER.md`](https://github.com/abubakarsiddik31/glimmark/blob/main/design-system/glimmark/MASTER.md).
This doc covers screens and
interactions. The design was shaped with the `ui-ux-pro-max` skill (installed in `.claude/skills/`)
and inspired by Readwise Reader and Apple Books.

## Direction in one line

Warm paper, ink-colored UI, marker-colored highlights. The page is the interface; chrome hides while reading.

## Edge PDF viewer parity

The reader follows the toolbar of Microsoft Edge's built-in PDF viewer.

| Edge feature                                 | Glimmark    | Notes                                                                                                                             |
| -------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Table of contents                            | Done        | Left sidebar, Contents tab                                                                                                        |
| Page thumbnails                              | Done        | Left sidebar, Pages tab                                                                                                           |
| Page number box and total                    | Done        | `Ctrl G` focuses it                                                                                                               |
| Zoom out / in, percent menu                  | Done        | Presets 50–400 %, `Ctrl +/−/0`, `Ctrl`+wheel, pinch                                                                               |
| Fit to width / fit to page                   | Done        | Default is fit to width, remembered                                                                                               |
| Rotate                                       | Done        | `Ctrl [` and `Ctrl ]`; highlights turn with the page                                                                              |
| Page view: one page / two pages / cover page | Done        | Remembered                                                                                                                        |
| Find in document, match case                 | Done        | `Ctrl F`; all matches marked, current one emphasised                                                                              |
| Highlight (color menu)                       | Done        | Select text; marks as soon as you release                                                                                         |
| Draw (color, thickness)                      | Done        | Pen on the page, stored as strokes that sync                                                                                      |
| Add text (color, size)                       | Done        | Click the page; drag to move; click to edit                                                                                       |
| Erase                                        | Done        | Click or drag over any mark                                                                                                       |
| Read aloud (voice, speed)                    | Done        | Browser speech voices; follows page by page                                                                                       |
| Save, Save as                                | Done        | Writes highlights and drawings into a copy of the PDF; `Ctrl S`                                                                   |
| Print                                        | Done        | Prints the copy with marks; `Ctrl P`                                                                                              |
| Full screen                                  | Done        | Focus mode hides the bars                                                                                                         |
| Underline, strikethrough                     | Extra       | On the selection toolbar                                                                                                          |
| Notes on highlights, margin list             | Extra       | Highlights panel                                                                                                                  |
| Scanned PDFs (OCR)                           | Extra       | Banner offers "Recognize text"; selection, highlight, find and read aloud then work on scanned pages. Runs on the device, offline |
| Ask Copilot                                  | Not planned | Needs an AI service and account                                                                                                   |
| Forms and signatures                         | Later       | Fill form fields, sign                                                                                                            |

## Screens

| #   | Screen            | Platforms                                          | Key elements                                                                                                                                                                                                  |
| --- | ----------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Library           | all                                                | Sync-folder card, search and sort, grid of first-page covers with progress, page and highlight count, a card menu (rename, remove with undo), "Add PDF" or drop files; empty state invites adding a first PDF |
| 2   | Reader            | all                                                | Edge-style toolbar (always visible; focus mode hides it), tool options row, find bar, contents/pages sidebar, highlights panel, bottom bar with page slider and sync chip                                     |
| 3   | Selection toolbar | all                                                | Floating, five marker colors, note, copy, delete (M2)                                                                                                                                                         |
| 4   | Highlights        | phone: bottom sheet · ≥ 960 px: right margin panel | List by page with serif quote, color filter, tap to jump, note editing (M2)                                                                                                                                   |
| 5   | Sync folder setup | all                                                | One screen: what a sync folder is, "Choose folder", status and last change per device                                                                                                                         |
| 6   | Search            | all                                                | In document; later across all highlights                                                                                                                                                                      |
| 7   | Export            | all                                                | Annotated PDF, Markdown, CSV, JSON                                                                                                                                                                            |
| 8   | Settings          | all                                                | Theme, default color, cache size, delete Glimmark files                                                                                                                                                       |

Screens 1, 2 and the folder card of 5 are implemented in `packages/app`.

## Key interactions

- **Reading:** the toolbar stays visible; focus mode (full screen) hides it and any click on the page brings it back. On a touch screen a tap on the page hides or shows the bars. Keys work wherever focus is: `←/→`, `PgUp/PgDn`, `Home/End` pages; `Ctrl` + `F` find, `Ctrl` + `G` go to page, `+`/`−`/`0` zoom, `R` (`Shift` + `R`) rotate, `H` `D` `T` `E` highlight, draw, text and erase tools, `Ctrl` + `S` save, `Ctrl` + `P` print, `?` the shortcut list; `Esc` closes find, leaves a tool, or goes back. Zoom, page layout and rotation are remembered per document, and the exact spot on the page is restored when it is reopened.
- **Adding documents:** the picker accepts several PDFs; files can also be dropped anywhere on the page or opened with the installed app. A protected PDF asks for its password (never stored), and each file that fails says why and what to do.
- **Removing:** "Remove from library" hides the card at once and offers Undo; the file is deleted when the message goes away. Highlights are kept, so adding the same PDF again brings them back.
- **Create highlight (touch):** long-press a word → drag handles → toolbar above the selection → tap a color. Last color is remembered.
- **Create highlight (mouse):** select text → toolbar appears; keys `1`–`5` pick a color, `N` adds a note.
- **Change or delete:** tap a highlight → same toolbar with the active color ringed. Delete shows an Undo snackbar.
- **Offline / syncing:** everything works without a network; the chip says `Folder: Glimmark` or `3 changes waiting`.
- **Conflicts:** never shown; merging is automatic.

## Accessibility

- Text contrast ≥ 4.5:1 in light and dark; status is never color-only (icon + text).
- Visible focus ring (3 px amber) on every control; full keyboard use on desktop. Menus open with `↓`, move with the arrow keys, `Home` and `End`, close with `Esc` and return focus to their button.
- Form field borders meet 3:1; dialogs are native modals (focus trapped, `Esc` closes).
- 44 px minimum targets, 8 px gaps; 48 dp on Android.
- Highlights panel is a real list so annotations can be read without the canvas.
- Respects `prefers-color-scheme` and `prefers-reduced-motion`.

## Copy

Sentence case, verb-first buttons, no "please", no exclamation marks.

| State              | Copy                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| Empty library      | **Start your library** — Add a PDF from this device. Select text to highlight it. [Add PDF]                     |
| No folder yet      | **Sync folder** — Pick a folder in Google Drive and your highlights follow you between devices. [Choose folder] |
| No highlights      | **No highlights yet** — Select text in the page to mark it.                                                     |
| Waiting            | 3 changes waiting. They'll sync when the folder is available.                                                   |
| Folder unavailable | Can't reach your sync folder. Your highlights are safe on this device. [Choose folder]                          |
| Access revoked     | **Reconnect** _folder_ — Allow access to keep syncing. Your highlights are safe on this device. [Reconnect]     |
| Protected PDF      | **Password needed** — "_name_" is protected. Enter its password to open it. Glimmark doesn't keep the password. |
| Not a PDF          | "_name_" isn't a PDF, so Glimmark can't open it.                                                                |
| Damaged PDF        | "_name_" looks damaged or incomplete. Try downloading or exporting it again. [Remove]                           |
| Device full        | This device is out of storage space. Remove documents you no longer read, or free up space, then try again.     |
| Reader crashed     | **This document stopped responding** — Your highlights are saved. [Try again] [Back to library]                 |
