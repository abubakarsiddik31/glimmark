# Glimmark — Architecture

## Repository layout

```
glimmark/
├─ apps/
│  ├─ web/        Vite + React PWA (the reference host)
│  ├─ mobile/     Capacitor shell → Android (APK/AAB)
│  └─ windows/    Tauri 2 shell → Windows installer (MSI/NSIS)
├─ packages/
│  ├─ core/       Pure TypeScript: data model, merge, sync engine, Drive client. No DOM, no React.
│  ├─ viewer/     PDF.js wrapper: render pages, text layer, highlight overlay, fingerprinting
│  └─ app/        Shared React UI: library, reader, highlights panel, settings; talks to a PlatformAdapter
├─ tsconfig.base.json   Shared TypeScript settings
└─ docs/
```

All three apps are thin **shells**. Each provides a `PlatformAdapter` (sign-in, file open/pick,
secure token storage, background hooks) and mounts the shared `<GlimmarkApp />` from `packages/app`.
This keeps one UI and one sync implementation; platform code is limited to the adapters.

Dependency direction: `apps/* → packages/app → packages/viewer, packages/core`; `core` depends on nothing.

## Why this stack

| Choice | Reason |
|---|---|
| TypeScript everywhere | One language for model, sync, UI; `core` is unit-testable in Node. |
| React + Vite | Fast, mainstream, great PWA tooling. |
| PDF.js | Only mature open-source renderer with a real text layer for accurate highlight rects. |
| Capacitor (Android) | Reuses the web UI in a native shell, gives native intents, file access, plugins. |
| Tauri 2 (Windows) | ~10 MB installer vs ~150 MB for Electron; uses system WebView2; Rust side for file association and secure token storage. |
| pnpm + Turborepo | Fast workspaces, cached `build`/`test`/`typecheck` across packages. |

Rejected: React Native (can't reuse PDF.js text layer), Flutter (no good PDF text-selection story),
Electron (size).

## Data model

All coordinates are **normalized to the page** (0..1 of width/height at rotation 0) so highlights are
independent of zoom, DPI and device.

```ts
Annotation {
  id: string            // UUID v4, generated client-side
  kind: 'highlight' | 'underline' | 'strike'
  page: number          // 1-based
  rects: { x, y, w, h }[]   // normalized, one per text line
  color: 'yellow' | 'green' | 'blue' | 'pink' | 'orange'
  quote: string         // selected text, for display, search and re-anchoring
  prefix?: string; suffix?: string   // ~32 chars of context for re-anchoring
  note?: string
  tags: string[]
  createdAt: number; updatedAt: number   // ms since epoch
  deviceId: string      // tie-break + audit
  deleted?: boolean     // tombstone
}

GlimmarkDoc {
  version: 1
  fingerprint: string   // PDF.js document fingerprint (content hash)
  title?: string
  annotations: Record<id, Annotation>
  readingPosition?: { page, offset, updatedAt, deviceId }
  bookmarks: Record<id, Bookmark>
}
```

The PDF is identified by its **content fingerprint**, so renaming, moving, or re-uploading the same file
still matches its highlights.

## Where data lives in Google Drive (ADR-001)

- **Annotations** → Drive `appDataFolder`, one JSON file per PDF: `<fingerprint>.glimmark.json`,
  plus `library.glimmark.json` (library index, reading positions summary).
- **PDFs** → stay wherever the user keeps them. Opened via the Google Picker (grants per-file
  access under `drive.file`).
- Scopes: `drive.file` + `drive.appdata` — both non-sensitive, so no Google security review needed.

Why `appDataFolder` rather than a sidecar next to the PDF: works regardless of which folder the PDF
is in, no clutter in the user's Drive, immune to renames/moves, and writable without access to the
PDF's parent folder (under `drive.file` we often cannot write next to the PDF).
Trade-off: the files are hidden from the Drive UI (mitigated by Markdown/JSON export and a "storage used" view).

**Open risk to validate in M0:** that `drive.file` access to a PDF granted on one device (via Picker)
is honoured on another device that uses a different OAuth client ID (web / Android / Windows) in the
same Google Cloud project. If not, fall back to storing a Drive `fileId` list in the library index and
re-prompting the Picker once per device.

## Sync algorithm (ADR-002)

Each `GlimmarkDoc` is a state-based CRDT:

- Merge is **per-annotation last-writer-wins** on `(updatedAt, deviceId)`.
- Deletes are tombstones (`deleted: true`) so a delete beats an older edit and isn't resurrected.
- `readingPosition` is last-writer-wins.
- `merge(a, b)` is **commutative, associative and idempotent** → order and duplication of syncs never matter.
  This is covered by property-style tests in `packages/core`.

Per document, `syncDocument()`:

1. Load local doc, pull remote doc (if any).
2. `merged = merge(local, remote)`.
3. Save `merged` locally.
4. If `merged` differs from remote, push it.

Drive has no compare-and-swap on media uploads, so two devices pushing at the same instant can
overwrite each other. This **self-heals**: the loser still holds its changes locally, its next sync
sees remote lacks them, merges and pushes again. Tombstones are pruned after 90 days.

Triggers: document open, 2 s after a local change (debounced), app resume/foreground, network regained,
every 5 min while open, Android WorkManager periodic job (15 min).

## Authentication per platform (ADR-003)

| Platform | Flow | Token storage |
|---|---|---|
| Web | Google Identity Services token client (implicit, short-lived access tokens, silent refresh) | memory only |
| Android | Native Google sign-in plugin → access token for the Drive scopes | Android Keystore (secure storage plugin) |
| Windows | OAuth 2.0 + PKCE in system browser, loopback redirect `http://127.0.0.1:<port>`; refresh token kept by Rust side | Windows Credential Manager |

No client secret is ever shipped; PKCE is used wherever a refresh token exists.

## Offline and local storage

- IndexedDB (via `idb`) holds: library entries, `GlimmarkDoc`s, cached PDF blobs (LRU, user-set cap),
  a `dirty` flag per doc, and settings.
- The service worker (web) caches the app shell. Capacitor/Tauri bundle the app locally.
- Local state is the source of truth for the UI; sync is a background reconciliation.

## Highlight rendering and anchoring

1. User selects text → map DOM `Range` in PDF.js text layer to per-line rects → normalize.
2. Store rects + `quote/prefix/suffix`.
3. Render as an absolutely-positioned overlay above the canvas (SVG), recomputed from normalized rects
   on zoom. The overlay is independent of the text layer, so highlights show even before text loads.
4. If a re-uploaded PDF has the same fingerprint, rects are exact. If the fingerprint differs (edited
   file), `quote+prefix+suffix` are used to attempt fuzzy re-anchoring (P2).

## Export

- **Annotated PDF:** write standard `/Highlight` annotations with QuadPoints using `pdf-lib`;
  only on explicit export, never auto-modifying the user's PDF.
- **Markdown/CSV/JSON:** generated from `GlimmarkDoc`.

## Security and privacy

- No backend, no telemetry. Network calls go only to `googleapis.com` / `accounts.google.com`.
- Strict CSP (no `unsafe-eval`); PDF.js v6 no longer needs eval.
- Tokens never logged; web tokens stay in memory.
- "Delete my data" removes everything under `appDataFolder` and revokes the token.

## Testing strategy

| Layer | Tool |
|---|---|
| `core` merge/sync | Vitest, property-style tests, in-memory fake remote |
| Drive client | Vitest with mocked `fetch`; manual test against a dev Google project |
| UI components | Vitest + Testing Library |
| E2E (web) | Playwright with fake Drive server |
| Android/Windows | Manual smoke checklist per release + Playwright on the Tauri webview later |

## CI/CD

GitHub Actions: `pnpm install` → `turbo typecheck lint test build`. Release workflows:
web → static hosting (Cloudflare Pages / GitHub Pages), Android → signed AAB artifact,
Windows → `tauri build` MSI/NSIS artifact.
