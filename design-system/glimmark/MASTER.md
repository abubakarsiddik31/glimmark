# Glimmark design system (MASTER)

Source of truth for all three apps. Page-level overrides go in `pages/<name>.md`.

## How this was chosen

- Generated with the `ui-ux-pro-max` skill (`.claude/skills/ui-ux-pro-max`). Its generic whole-product
  query returned a landing-page pattern and Neumorphism (high contrast risk), which don't fit a reader,
  so targeted queries were used instead:
  - product → **Book & Reading Tracker**: Swiss Modernism / Minimalism, secondary **E-Ink / Paper**, "warm paper white + ink + reading-progress green"
  - style → **E-Ink / Paper**: reading-focused, minimal chrome, calm, serif for reading
  - color → **Notes & Writing App**: warm ink + amber accent on cream
- Inspiration: Readwise Reader (reading surface that disappears, warm marker colors, margin notes,
  keyboard-first) and Apple Books (calm paper themes).

## Principles

1. **The page is the interface.** Chrome auto-hides while reading; tap/click the page to bring it back.
2. **Ink, not color.** UI is warm neutral; color is reserved for highlights and status.
3. **Highlights feel like markers.** Warm, muted, never neon.
4. **Touch first.** 48 dp targets on Android, 44 px minimum elsewhere, 8 px gaps.
5. **Honest status.** Sync state is always one glance away, never a modal.

## Color tokens

| Token          | Light     | Dark      | Use                            |
| -------------- | --------- | --------- | ------------------------------ |
| `--paper`      | `#FBF9F4` | `#171412` | App background                 |
| `--surface`    | `#FFFFFF` | `#211D1A` | Cards, bars, sheets            |
| `--ink`        | `#1C1917` | `#F5F1EA` | Primary text (≥ 15:1)          |
| `--ink-muted`  | `#57534E` | `#B5ADA3` | Secondary text (≥ 7:1)         |
| `--ink-subtle` | `#78716C` | `#928A80` | Metadata (≥ 4.5:1 on surface)  |
| `--line`       | `#E7E2D8` | `#353029` | Hairlines, card borders        |
| `--primary`    | `#292524` | `#F5F1EA` | Primary button fill            |
| `--on-primary` | `#FAFAF9` | `#171412` | Text on primary                |
| `--field-line` | `#8F8880` | `#756D64` | Text field borders (≥ 3:1)     |
| `--accent`     | `#B45309` | `#F59E0B` | Focus ring, active item, links |
| `--progress`   | `#2A7348` | `#6FCF97` | Reading progress, "synced"     |
| `--warn`       | `#92400E` | `#FBBF24` | "Changes waiting"              |
| `--danger`     | `#B91C1C` | `#F87171` | Errors, delete                 |

### Highlight colors (marker palette)

| Name                   | Hex       | Notes               |
| ---------------------- | --------- | ------------------- |
| Yellow                 | `#FBDA83` | default             |
| Green                  | `#B5D99C` |                     |
| Blue                   | `#8DBBFF` |                     |
| Coral (`pink` in data) | `#E4938E` | important / flagged |
| Orange                 | `#F2B880` |                     |

Rendered with `mix-blend-mode: multiply` on light paper and 45 % opacity in dark mode so the text underneath stays readable.

## Typography

- UI: system sans (`system-ui, "Segoe UI", Roboto`) — no web-font download, works offline.
- Quotes and notes in the highlights panel: `ui-serif, Georgia, "Iowan Old Style", serif`.
- Scale: 12 caption · 14 body-small · 16 body · 20 title · 28 display. Line height 1.5 body, 1.2 headings.
- Weights: 400 and 600 only.

## Shape, space, motion

- Radius: 8 (controls), 14 (cards), 999 (chips).
- Space scale: 4 · 8 · 12 · 16 · 24 · 32.
- Elevation: borders instead of shadows; one soft shadow only for floating toolbars.
- Motion: 150 ms ease-out for state, 220 ms for sheets; all disabled under `prefers-reduced-motion`.
- Icons: Lucide, 20 px, 1.75 stroke, always with an accessible label when icon-only. No emoji.

## Components

- **Top bar (reader):** back, title, contents, highlights, menu. Auto-hides.
- **Bottom bar (reader):** page indicator + slider, sync chip. Auto-hides.
- **Selection toolbar:** floating, 5 color dots (40 px hit area), note, copy, delete.
- **Library card:** cover, title, progress bar, highlight count, sync state.
- **Sync chip:** icon + short text (`Synced`, `3 changes waiting`, `Folder not connected`).
- **Highlights panel:** bottom sheet on phone, right margin panel ≥ 960 px.
- **Toast:** one message at a time at the bottom, 5 s (8 s with an action or an error), paused while hovered or focused. Errors use `role="alert"` and a red edge; "Undo" lives in the toast.
- **Dialog:** native modal, 8 px radius cards, title + close, actions right-aligned, primary last.
- **Menu:** opens from its button, arrow-key navigation, flips and slides to stay inside the window.

## Anti-patterns for this product

Neon highlights, gradients, glassmorphism, heavy shadows, color-only status, hover-only controls,
modal sync errors, full-width toolbars that cover the text being read.

## Checklist before shipping a screen

- [ ] Text contrast ≥ 4.5:1 in light and dark
- [ ] Every control reachable by keyboard with a visible focus ring
- [ ] Targets ≥ 44 px with ≥ 8 px gaps
- [ ] Works at 360, 768, 1024, 1440 px
- [ ] `prefers-reduced-motion` and `prefers-color-scheme` respected
- [ ] Status never conveyed by color alone
