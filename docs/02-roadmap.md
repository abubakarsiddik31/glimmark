# Glimmark — Roadmap

Each milestone ends with something demoable. Estimates assume one developer, part time.

| # | Milestone | Scope | Exit criteria | Est. |
|---|---|---|---|---|
| M0 | **Foundations** *(this scaffold)* | Monorepo, `core` merge + sync engine with tests, PDF.js viewer stub, three app shells, docs, design | `pnpm typecheck && pnpm test` green; web app opens a local PDF | done |
| M0.5 | **Spikes** | (a) Google Cloud project + 3 OAuth clients; (b) verify `drive.file` grant works across clients; (c) touch text selection in PDF.js on Android WebView | Written findings in `docs/spikes/` | 3 d |
| M1 | **Reader MVP** | Open local PDF, continuous scroll, zoom, page nav, themes, reading position stored locally | Comfortable to read a 300-page PDF on phone and PC | 1 wk |
| M2 | **Highlighting** | Selection → highlight overlay, 5 colors, notes, highlights panel, undo/redo, IndexedDB persistence | Highlights survive reload; correct at any zoom | 1.5 wk |
| M3 | **Drive auth + Picker** | Google sign-in on web, Picker, open PDF from Drive, library | Open a Drive PDF on web | 1 wk |
| M4 | **Sync** | `DriveRemoteStore`, triggers, offline queue, sync badges, error UI | Android↔Windows demo (success criteria in brief) | 1.5 wk |
| M5 | **Android shell** | Capacitor, native sign-in, `.pdf` intent filter, share target, back button, WorkManager sync | Install APK, highlight, see it on web | 1 wk |
| M6 | **Windows shell** | Tauri, PKCE loopback sign-in, Credential Manager, file association, installer | Install MSI, open PDF by double-click | 1 wk |
| M7 | **Export + polish** | Annotated PDF/Markdown export, search, tags, bookmarks, settings, empty/error states, a11y pass | v1.0 release candidate | 2 wk |
| M8 | **Later** | Ink/stylus, OCR, E2E encryption, revision restore, fuzzy re-anchoring | — | — |

## Risks

| Risk | Impact | Mitigation |
|---|---|---|
| `drive.file` grants don't carry across OAuth clients | Per-device re-pick of PDFs | Spike M0.5; fallback described in architecture doc |
| Touch text selection in WebView is flaky | Core UX | Spike early; custom selection handles if needed |
| Large PDFs (500+ pages) slow on phones | Reader feels bad | Virtualized pages, render only visible ± 1, cap canvas scale |
| Two-device overwrite race on Drive | Delayed convergence | Self-healing merge; covered by tests |
| Google OAuth consent screen in "testing" limits users to 100 and expires refresh tokens after 7 days | Personal use annoyance | Publish app (non-sensitive scopes, no review needed) |
| Windows Tauri build needs MSVC + WebView2 | Setup friction | Documented in `apps/windows/README.md` |

## Definition of done (every milestone)

Typecheck, lint and tests pass in CI; new behavior has tests where logic is non-trivial; docs updated.
