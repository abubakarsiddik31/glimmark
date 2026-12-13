# Glimmark for Android (Capacitor)

The Android app: the shared React app from `packages/app` in a Capacitor WebView, plus a small Kotlin
plugin for the things a WebView cannot do. Highlights sync through a Google Drive folder that you pick
in Android's own file picker. No sign-in, no API keys.

> **Status: written and unit-tested, not yet tested on a device.** Nothing here has been run on a
> phone or emulator yet, and the Kotlin has not been compiled locally (no Android SDK or JDK on the
> machine it was written on). The GitHub Actions workflow builds a debug APK, which is the first real
> compile. Treat the [device checklist](#testing-on-a-real-device) as the definition of done.

## What it does

- **Same reader as the web app:** library, highlights, notes, contents, find, draw, OCR for scanned
  PDFs (the Tesseract files are bundled in the APK, so it works offline), read aloud, and so on.
- **Drive folder sync:** pick a folder (for Drive, a folder inside the Google Drive app in the system
  picker). Glimmark keeps access across restarts and writes one
  `<fingerprint>.<deviceId>.glimmark.json` file per device per PDF, so Drive never makes a conflicted
  copy. It syncs when the app opens or resumes, when a connection returns, every few minutes, and (where
  the provider says so) when a file changes.
- **Follows you across devices:** each device also writes a small `library.<deviceId>.glimmark.json`
  listing what it has. Documents you opened on your PC show up under **On your other devices** with
  your page. Opening one downloads the copy of the PDF Glimmark keeps in the folder
  (`pdf.<fingerprint>.glimmark.pdf`) and opens it at the page you left off; without a copy it asks
  for the PDF. Edits keep their order even when the phone's clock is wrong, and
  deleted highlights are forgotten after 90 days.
- **Add PDFs:** the system picker (several at once), **Open with Glimmark** from Files, Drive, Gmail
  and browsers, and **Share to Glimmark**. A PDF opened while the app is running is added to the
  library without restarting it.
- **Save, print, export:** "Save with marks", the original, and the highlights list go through
  Android's save dialog (any provider, Drive included). Print uses Android's print framework.
- **Back button:** closes a dialog, then a menu, find bar or selection, then leaves the reader, and only
  then exits the app.

## Prerequisites

- Node.js 24 and pnpm 10 (see the root README)
- **JDK 21.** Capacitor 9's Gradle files compile with Java 21, so 17 is not enough
- [Android Studio](https://developer.android.com/studio) (includes the SDK, platform 37 and an emulator),
  with `ANDROID_HOME` set. Gradle downloads anything else it needs

## Build and run

```sh
pnpm install                              # once, from the repository root
pnpm --filter @glimmark/mobile android    # builds the web app, syncs it into android/, opens Android Studio
```

In Android Studio pick a device or emulator and press Run. Other commands:

| Command                                             | What                                                        |
| --------------------------------------------------- | ----------------------------------------------------------- |
| `pnpm --filter @glimmark/mobile build`              | Type-checks and builds the web app into `dist/`             |
| `pnpm --filter @glimmark/mobile cap:sync`           | Builds, then copies `dist/` and the plugins into `android/` |
| `pnpm --filter @glimmark/mobile test`               | Unit tests (the native plugin is mocked)                    |
| `pnpm --filter @glimmark/mobile dev`                | The app in a desktop browser, with browser file pickers     |
| `pnpm --filter @glimmark/mobile assets`             | Regenerates the Android icons from `resources/`             |
| `cd apps/mobile/android && ./gradlew assembleDebug` | Debug APK in `android/app/build/outputs/apk/debug/`         |

`cap sync` needs no Android SDK, so the web side can be checked anywhere. After changing anything in
`packages/`, run `cap:sync` again: the APK carries a copy of the built web app.

`resources/` holds the source icons, made by `pnpm icons` from `assets/logo/` at the repository root.
The generated launcher icons are committed; the splash screen is the paper color plus the launcher mark.

## How it is put together

```
apps/mobile/
├─ src/                          TypeScript: the Android PlatformAdapter
│  ├─ main.tsx, platform.ts      wires the adapter into <GlimmarkApp />
│  ├─ shell.ts                   back button and lifecycle listeners
│  ├─ backButton.ts              what back does (dialog, then Escape, then exit)
│  ├─ lifecycle.ts               resume and reconnect become the events the app syncs on
│  └─ saf/
│     ├─ api.ts                  the contract with the native plugin
│     ├─ safFolder.ts            FolderAdapter over the plugin (listing cache, id reads)
│     ├─ syncFolder.ts           pick, restore, forget; permission state; change signals
│     ├─ pdfFiles.ts, openFiles.ts, exporter.ts
│     └─ names.ts, base64.ts, errors.ts, changeGate.ts   small pure helpers, all tested
└─ android/                      the generated Capacitor project (committed, without build output)
   └─ app/src/main/java/dev/glimmark/app/
      ├─ MainActivity.kt         registers the plugin, edge to edge
      └─ saf/                    GlimmarkSafPlugin, SafStorage, PdfIntents, PdfPrintAdapter
```

The plugin is **our own** (`GlimmarkSaf`). The maintained Capacitor filesystem plugins cover app
storage and plain file paths, not tree URIs with a persisted grant, so they cannot write into a Drive
folder.

### Why the folder code looks defensive

The Drive app is a document provider with its own habits, and `SafStorage.kt` is written around them:

- A folder listing can be slow and arrive in parts. The provider says it is still loading in the cursor's
  extras and notifies when more is ready, so the listing waits for that (up to 20 s).
- Drive allows two files with one name. Reads take the newest; a write looks the name up first (and
  refuses to act on a listing that is still partial), so it replaces the file instead of adding another.
- Virtual files (Google Docs) are skipped. A cloud-only file downloads when opened, so a read can be slow
  or fail offline; the sync treats that as "not there yet" and tries again later.
- A provider may rename a new file; that is detected and refused, because Glimmark finds files by name.
- A provider that refuses the truncating write mode (`"wt"`) gets its file replaced instead.
- Android keeps only a limited number of folder grants per app, so the old one is given back when you
  choose another folder.

## Testing on a real device

The first thing to prove is the **Drive folder spike** (roadmap M0.5): that a Drive folder chosen in the
system picker really is writable and the file reaches another device.

### A. Drive folder (the spike)

1. Install the debug APK (download the `glimmark-debug-apk` artifact from the Android workflow, or run
   from Android Studio) on a phone that has the Google Drive app and is signed in.
2. Open Glimmark, add a PDF, and choose **Choose folder**. In the system picker open **Drive**
   (the menu at the top left), make or open a folder such as `Glimmark`, and press **Use this folder**.
   Check that the picker does not refuse Drive folders ("can't use this folder" would mean the fallback
   in `docs/01-architecture.md` is needed).
3. Highlight some text. The status chip should go to _synced_. In the Drive app (or drive.google.com)
   open the folder: a file named `<hash>.<device id>.glimmark.json` should appear within a minute or two.
4. On a PC with Google Drive for desktop (or the Glimmark web app on that folder) open the same PDF: the
   highlight should appear. Highlight something on the PC, and bring Glimmark to the front on the phone:
   the new highlight should appear after the Drive app has synced.
5. Check the folder has **one file per device per PDF** and no "conflicted copy" names after several
   edits on both devices.
6. Turn on airplane mode, highlight, turn it off: the change should reach Drive afterwards.
7. Force-stop the app and reopen it: the folder is still chosen and sync resumes with no prompt. Then
   revoke access (Android Settings > Apps > Glimmark > storage, or clear the Drive app's data): the
   folder card should ask to reconnect, and reconnecting reopens the picker.
8. Try a local folder (`Documents/Glimmark`) too, and a folder that is marked offline in Drive and one
   that is not.
9. Library across devices: open a PDF on the PC, wait for Drive, then open Glimmark on the phone. The
   PDF should be listed under **On your other devices** with the PC's page. Tap it, choose the same
   PDF, and it should open at that page with a short "continued from your other device" message.
   Check that `library.<device id>.glimmark.json` appears in the folder (one per device) and that
   removing an entry from the shelf (the dismiss button) keeps it gone until the PC opens it again.
10. Set the phone's clock an hour back (turn off automatic time), delete a highlight that was made on
    the PC, and check the PC still shows it deleted after both have synced (the clock never goes
    behind edits it has seen).

### B. Adding and opening PDFs

- **Add PDF** picks several at once; a 100 MB PDF imports without freezing the app or running out of
  memory.
- From Files, Drive and Gmail: **Open with > Glimmark** on a PDF. Do it once with Glimmark closed, once
  while it is open on the library, and once while it is open on a PDF. Each time the PDF is added to the
  library (and opens, when it is the only one).
- **Share** a PDF from another app to Glimmark, one and several.
- A PDF with no `.pdf` in its name (a mail attachment) is still accepted.

### C. Reading and touch

- Pinch to zoom (the page itself must not zoom); two-finger pan; double-tap; rotating the phone keeps the
  page and zoom.
- Tap the page to hide and show the bars. Long-press a word, drag the selection handles over several
  lines, and highlight with the toolbar. Check that the handles and the toolbar do not fight.
- A hardware keyboard or mouse can select text and the shortcuts (`?`) work.
- Edge to edge: nothing sits under the status bar, the gesture bar or a camera cutout, in portrait and
  landscape, and in dark mode (system dark mode switches the app and the status bar icons).
- The keyboard does not cover the find box or the note field.

### D. Back button and lifecycle

- Back: closes a dialog, then a menu, then the find bar, then the selection, then leaves the reader, and
  only on the library exits the app. Try it with the system back gesture and the three-button bar.
- Leave the app for a minute while a PDF is open, come back: sync runs (watch the chip). Turn Wi-Fi off
  and on: sync runs when it returns.

### E. Scanned PDFs (OCR)

- Open a scanned PDF in airplane mode: **Recognize text** works with no network, and the text can be
  selected and highlighted. (The Tesseract files must be in the APK: `android/app/src/main/assets/public/ocr/`
  after `cap:sync`.)

### F. Save and print

- **Save with highlights and drawings** opens the Android save dialog and the file opens in another PDF app with the
  highlights. Save to Drive and to local storage. **Print** shows Android's print preview. Export the
  highlights list as Markdown.

## Known gaps

- Not tested on a device yet (see the status note above).
- No keep-screen-on setting. It needs a setting in the shared app, which has no settings screen yet.
- Whether Drive's provider announces files as they arrive (`folderChanged`) is unverified. The periodic,
  resume and reconnect syncs do not depend on it.
- Highlights sync as fast as the Drive app does: seconds to minutes, and the Drive app may pause on
  battery saver.
- No release signing or Play Store setup yet. CI builds a debug APK only.

## Continuous integration

`.github/workflows/android.yml` runs on changes under `apps/mobile`, `packages` or the lockfile: it runs
the unit tests, builds the web app, runs `cap sync android`, builds the debug APK with Gradle (Java 21,
cached) and uploads it as the `glimmark-debug-apk` artifact.
