# Glimmark — Roadmap

Each milestone ends with something demoable. Estimates assume one developer, part time.

| #    | Milestone                                  | Scope                                                                                                                                                                                                                                        | Exit criteria                                                                             | Est.   |
| ---- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------ |
| M0   | **Foundations** _(done)_                   | Monorepo, `core` merge + folder sync with tests, PDF.js viewer, three app shells, docs, design system, redesigned library/reader shell                                                                                                       | `pnpm typecheck && pnpm test` green; web app opens a local PDF and a folder can be picked | done   |
| M0.5 | **Android spike**                          | On a real phone: can an app write a file into a Google Drive folder chosen in the system file picker (Storage Access Framework), and does it reach Windows via Drive for desktop? Also: touch text selection in PDF.js in an Android WebView | Written findings in `docs/spikes/`; decide folder sync vs. save-into-PDF fallback         | 2 d    |
| M1   | **Reader** _(in progress)_                 | Continuous scroll, page virtualization, pinch zoom, contents, search, themes, reading position stored locally in IndexedDB                                                                                                                   | Comfortable to read a 300-page PDF on phone and PC                                        | 1 wk   |
| M2   | **Highlighting**                           | Selection → overlay, 5 marker colors, notes, highlights panel/margin, undo, IndexedDB persistence                                                                                                                                            | Highlights survive reload and are correct at any zoom                                     | 1.5 wk |
| M3   | **Folder sync (web/Windows)** _(web done)_ | Wire `FolderRemoteStore` to the UI, persisted folder handle, triggers, status chip, error states                                                                                                                                             | Two browser profiles on one folder converge                                               | 1 wk   |
| M4   | **Windows app**                            | Tauri build, file association, window state, installer                                                                                                                                                                                       | Install MSI, double-click a PDF, highlights sync via Drive for desktop                    | 1 wk   |
| M5   | **Android app**                            | Capacitor, Storage Access Framework `FolderAdapter`, `.pdf` intent filter, share target, back button                                                                                                                                         | Install APK; highlight on phone, see it on PC                                             | 1.5 wk |
| M6   | **Export + polish**                        | Annotated PDF and Markdown export, library search, tags, bookmarks, settings, empty/error states, accessibility pass                                                                                                                         | v1.0 release candidate                                                                    | 2 wk   |
| M7   | **Later**                                  | Ink/stylus, OCR, optional encryption, fuzzy re-anchoring                                                                                                                                                                                     | —                                                                                         | —      |

## Risks

| Risk                                                            | Impact                   | Mitigation                                                                        |
| --------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------- |
| Android can't write into a Drive folder through the file picker | Core sync story on phone | Spike M0.5 first; fallback is highlights saved inside the PDF                     |
| Drive apps sync slowly or pause on battery saver                | Highlights appear late   | Show "last changed" per device; document the setting; nothing is ever lost        |
| Touch text selection in WebView is flaky                        | Core UX                  | Spike early; custom selection handles if needed                                   |
| Large PDFs (500+ pages) slow on phones                          | Reader feels bad         | Virtualized pages, render only visible ± 1, cap canvas scale                      |
| Drive for desktop "streams" files and a folder is offline       | Reads fail               | Ask users to mark the folder "available offline"; skip unreadable files and retry |
| Windows Tauri build needs MSVC + WebView2                       | Setup friction           | Documented in `apps/windows/README.md`                                            |

## Definition of done (every milestone)

Typecheck, lint and tests pass in CI; new behavior has tests where logic is non-trivial; docs updated;
new screens pass the checklist in `design-system/glimmark/MASTER.md`.
