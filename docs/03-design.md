# Glimmark — Design

Mockups were drafted in the Claude session that created this repo (Android library, Android reader
with selection toolbar, Windows reader with highlights panel). This doc is the source of truth for
the decisions in them.

## Principles

1. **The page is the hero.** Chrome is quiet, white/neutral; the PDF and the highlights carry the color.
2. **One accent.** Indigo for actions and identity, gold only for progress and focus rings.
3. **Sync is visible but calm.** A small status chip, never a modal. Errors say what happened and what to do.
4. **Touch first, mouse friendly.** 44 px minimum targets, long-press selection on touch, hover and keyboard on desktop.

## Tokens (implemented in `packages/app/src/styles.css`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--gm-paper` | `#FAF8F4` | `#14171C` | App background |
| `--gm-surface` | `#FFFFFF` | `#1C2027` | Bars, cards |
| `--gm-ink` | `#1F2328` | `#E8E6E1` | Text |
| `--gm-ink-muted` | `#5B6270` | `#9AA1AD` | Secondary text |
| `--gm-line` | `#E6E1D8` | `#2C323C` | Hairlines |
| `--gm-brand` | `#2B3A67` | `#8FA4E8` | Primary actions, brand |
| `--gm-gold` | `#F5B700` | same | Progress, focus ring |

Highlight colors (same in both themes; in dark mode they render at 55% opacity so text stays readable):

| Name | Hex |
|---|---|
| Yellow | `#FFE066` |
| Green | `#A8E6A1` |
| Blue | `#A5D8FF` |
| Pink | `#FFB3C7` |
| Orange | `#FFC38A` |

Type: system UI font for chrome; reading surfaces keep the PDF's own fonts. Sentence case everywhere;
verb-first buttons ("Add PDF", "Sync now"); no "please", no "successfully".

## Screens

| # | Screen | Platforms | Key elements |
|---|---|---|---|
| 1 | Welcome / sign-in | all | One-line value prop, "Sign in with Google", "Use without signing in", permissions explainer |
| 2 | Library | all | Continue-reading card with progress, grid/list, per-document sync badge (synced / pending / error), search, "Add PDF" |
| 3 | Reader | all | Page canvas, selection toolbar (5 colors, note, delete), page indicator, sync chip, theme toggle |
| 4 | Highlights panel | bottom sheet on phone, right sidebar ≥ 900 px | List by page, color filter, tap to jump, edit note, copy quote |
| 5 | Note editor | all | Inline sheet attached to a highlight, autosaves |
| 6 | Search | all | Within document; across all highlights from the library |
| 7 | Export | all | Annotated PDF, Markdown, CSV, JSON |
| 8 | Settings | all | Account, theme, default color, Wi-Fi only, cache size, delete my data |
| 9 | Sync detail | all | Last synced, queued changes, error with retry |

## Key interactions

- **Create highlight (touch):** long-press a word → drag handles → toolbar appears above selection →
  tap a color. Last-used color is remembered; double tap on the color applies it as default.
- **Create highlight (mouse):** select text → toolbar appears; keys `1`–`5` apply a color, `N` adds a note.
- **Change or delete:** tap a highlight → same toolbar with the active color ringed and a delete button.
  Delete shows an Undo snackbar (6 s).
- **Navigate:** swipe/scroll continuous; tap edge zones for next/previous page in single-page mode;
  `←/→`, `PgUp/PgDn`, `Ctrl +/−/0` on desktop.
- **Offline:** everything works; the chip reads "3 changes waiting" and turns to "Synced" when online.
- **Conflicts:** never shown to the user (merge is automatic).

## Accessibility

- Contrast ≥ 4.5:1 for text; highlight colors are always paired with the quote text in the panel so color is never the only signal.
- Visible focus ring (gold, 3 px) on every control; full keyboard operation on desktop.
- Screen reader labels on icon-only buttons; highlights panel is a real list, so users can read all annotations without the canvas.
- Respect `prefers-color-scheme` and `prefers-reduced-motion`.

## Empty and error copy (samples)

| State | Copy |
|---|---|
| Empty library | **Start your library** — Add a PDF from your device or Google Drive. [Add PDF] |
| No highlights | **No highlights yet** — Select text in the page to mark it. |
| Offline, pending | 3 changes waiting. They'll sync when you're back online. |
| Sync error | Couldn't reach Google Drive. Your highlights are safe on this device. [Try again] |
| Access revoked | Glimmark lost access to your Drive. Sign in again to keep syncing. [Sign in] |
