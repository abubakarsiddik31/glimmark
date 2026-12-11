# Glimmark — Design

Tokens, components and the shipping checklist live in
[`design-system/glimmark/MASTER.md`](../design-system/glimmark/MASTER.md). This doc covers screens and
interactions. The design was shaped with the `ui-ux-pro-max` skill (installed in `.claude/skills/`)
and inspired by Readwise Reader and Apple Books.

## Direction in one line

Warm paper, ink-colored UI, marker-colored highlights. The page is the interface; chrome hides while reading.

## Screens

| #   | Screen            | Platforms                                          | Key elements                                                                                                                                  |
| --- | ----------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Library           | all                                                | Sync-folder card, "Recent" grid with cover, progress bar and page, "Add PDF"; empty state invites adding a first PDF                          |
| 2   | Reader            | all                                                | Page fills the screen; top bar (back, title, zoom) and bottom bar (page slider, folder/sync chip) hide after a moment and toggle on tap/click |
| 3   | Selection toolbar | all                                                | Floating, five marker colors, note, copy, delete (M2)                                                                                         |
| 4   | Highlights        | phone: bottom sheet · ≥ 960 px: right margin panel | List by page with serif quote, color filter, tap to jump, note editing (M2)                                                                   |
| 5   | Sync folder setup | all                                                | One screen: what a sync folder is, "Choose folder", status and last change per device                                                         |
| 6   | Search            | all                                                | In document; later across all highlights                                                                                                      |
| 7   | Export            | all                                                | Annotated PDF, Markdown, CSV, JSON                                                                                                            |
| 8   | Settings          | all                                                | Theme, default color, cache size, delete Glimmark files                                                                                       |

Screens 1, 2 and the folder card of 5 are implemented in `packages/app`.

## Key interactions

- **Reading:** click/tap the page toggles the bars. Keys: `←/→` or `PgUp/PgDn` page, `+/−` zoom, `Esc` back.
- **Create highlight (touch):** long-press a word → drag handles → toolbar above the selection → tap a color. Last color is remembered.
- **Create highlight (mouse):** select text → toolbar appears; keys `1`–`5` pick a color, `N` adds a note.
- **Change or delete:** tap a highlight → same toolbar with the active color ringed. Delete shows an Undo snackbar.
- **Offline / syncing:** everything works without a network; the chip says `Folder: Glimmark` or `3 changes waiting`.
- **Conflicts:** never shown; merging is automatic.

## Accessibility

- Text contrast ≥ 4.5:1 in light and dark; status is never color-only (icon + text).
- Visible focus ring (3 px amber) on every control; full keyboard use on desktop.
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
