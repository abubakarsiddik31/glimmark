# Glimmark for Windows and macOS

A [Tauri 2](https://tauri.app) shell around the shared React app in `packages/app`. One app builds for
Windows (an NSIS installer) and macOS (a `.app` in a `.dmg`); the folder is still called `apps/windows`
because Windows came first. Most of this page describes Windows; the differences on a Mac are in
[macOS](#macos). It is the same reader
as the web app, plus the things a desktop app should do: a native sync folder that never asks for
permission again, native open and save dialogs, "Open with Glimmark", one window that remembers where it
was, and a real installer. There is no account, no server and no API key.

## What the shell adds

| Feature              | How                                                                                                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Sync folder**      | Picked with the native folder dialog, which opens on Google Drive for desktop (`G:\My Drive`, or `%USERPROFILE%\Google Drive`) when it is installed. The path is remembered, so nothing is asked again after a restart.                                      |
| **Safe file access** | The page never gets a file system handle. It can only ask the shell for a file by bare name (`<fingerprint>.<device>.glimmark.json`) in that one folder; paths, `..`, drive letters and Windows device names are refused (`names.rs`, tested on both sides). |
| **Safe writes**      | Each write goes to a hidden temp file, is flushed, then renamed over the target, so a reader (or Drive) never sees half a file. Locked files (the Drive client scanning them) are retried with backoff for about 2.7 s.                                      |
| **Live merge**       | A native watcher (`notify`) tells the app when another device's file lands, so highlights merge within about a second instead of at the next periodic sync. If the drive does not report changes, periodic sync still runs.                                  |
| **Open PDFs**        | The native "Open PDF" dialog (several files), bytes read only when needed. Files dropped on the window work as in the web app.                                                                                                                               |
| **Open with**        | Installed as an "Open with" choice for `.pdf` (it does **not** become the default). A PDF passed on the command line opens in the app. Starting a second copy focuses the running window and hands it the files.                                             |
| **Window**           | Size and position are remembered. Title bar follows the Windows light or dark setting. The title shows the open document. Minimum size 480 x 480.                                                                                                            |
| **Shortcuts**        | Same as the web reader, plus `Ctrl+O` open, `Ctrl+W` back to the library, `F11` full screen.                                                                                                                                                                 |
| **Save**             | "Save", "Download original" and "Download highlights" use the native Save As dialog.                                                                                                                                                                         |
| **Print**            | `Ctrl+P` prints the PDF with your marks through the Windows (WebView2) print preview: pick a printer or "Microsoft Print to PDF".                                                                                                                            |
| **Links**            | Web and mail links open in the default browser. The window never navigates away from the app.                                                                                                                                                                |
| **Offline OCR**      | Text recognition files are served from the app itself (`/ocr/...`), nothing is downloaded.                                                                                                                                                                   |
| **Hardening**        | A strict content security policy, no DevTools or browser shortcuts (`F5`, `Ctrl+R`, ...) in release builds, and a capability file that lists exactly the commands the page may call.                                                                         |

## Install

Download `Glimmark_<version>_x64-setup.exe` from the build artifacts, run it, and follow the wizard. It
installs for the current user, so it does not ask for administrator rights. The installer shows the MIT
license. Uninstalling removes the app and its "Open with" entries; your PDFs and sync folder are left alone.

Windows 11 includes the WebView2 runtime. On Windows 10 the installer downloads it if it is missing.

The installer is not code-signed yet, so Windows SmartScreen may say "unknown publisher": choose
**More info**, then **Run anyway**.

## Set up Google Drive sync

1. Install [Google Drive for desktop](https://www.google.com/drive/download/) (free) and sign in.
2. In Drive for desktop, check that "My Drive" is available. It is a drive letter (usually `G:`) in
   streaming mode, or a folder in your profile in mirroring mode.
3. In File Explorer, create a folder such as `My Drive\Glimmark`. In streaming mode, right-click it and
   choose **Offline access, Available offline**, so Glimmark can always read it.
4. In Glimmark, choose **Choose folder** in the library and pick that folder. Do the same on your other
   computers, and on your phone with the Android app.

Glimmark only reads and writes its own files in that folder: the `*.glimmark.json` sync files, and one
`pdf.<fingerprint>.glimmark.pdf` copy of each PDF so your other devices can open it (untick **Keep a
copy of each PDF here** to stop that).

## Develop

Requirements: Node 24, pnpm 10, Rust (stable), WebView2, and the C++ build tools for your Rust target.
The usual setup is the MSVC toolchain with the **Visual Studio Build Tools** ("Desktop development with
C++" workload). The GNU toolchain also works if `windres` can find a C preprocessor (see Troubleshooting).

```sh
pnpm install
pnpm --filter @glimmark/windows tauri dev       # run with hot reload
pnpm --filter @glimmark/windows tauri build     # NSIS installer in src-tauri/target/release/bundle/nsis
pnpm --filter @glimmark/windows tauri build --debug   # faster, unoptimized, DevTools enabled
```

On a Mac the same commands build `Glimmark.app` and a `.dmg` in `src-tauri/target/release/bundle/` (see
[macOS](#macos)).

Checks for this app:

```sh
pnpm --filter @glimmark/windows test            # TypeScript: names, folder adapter, files, shortcuts
cd apps/windows/src-tauri && cargo test         # Rust: names, atomic writes, retries, args, watcher
cd apps/windows/src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings
```

CI builds the Windows installer (`.github/workflows/windows.yml`) and the macOS `.dmg`
(`.github/workflows/macos.yml`) on every change to this app or the shared packages, and uploads them as
artifacts.

### Layout

| Path                              | What                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------- |
| `src/`                            | Web side: the desktop `PlatformAdapter`. Talks to the shell only through `native.ts`. |
| `src-tauri/src/folder.rs`         | Sync folder: dialog, remembered path, list, read, write by name                       |
| `src-tauri/src/fsio.rs`           | Atomic write, retries with backoff, reads                                             |
| `src-tauri/src/names.rs`          | Which file names are accepted                                                         |
| `src-tauri/src/watch.rs`          | Folder watcher                                                                        |
| `src-tauri/src/pdfs.rs`           | Open dialog, command-line files, which PDFs the page may read                         |
| `src-tauri/src/export.rs`         | Save As, printing through Preview on macOS                                            |
| `src-tauri/src/links.rs`          | External links, navigation guard                                                      |
| `src-tauri/capabilities/`         | What the window may call                                                              |
| `src-tauri/installer-hooks.nsh`   | "Open with" registration (Windows)                                                    |
| `src-tauri/tauri.macos.conf.json` | macOS bundle: `.app` and `.dmg`, icon, Finder "Open With" for PDFs                    |
| `../../scripts/windows-cdp.mjs`   | Dev aid: drive the running window over the DevTools protocol                          |

### Icons

`src-tauri/icons/` is generated from `assets/logo/*.svg` by `pnpm icons` (repo root). The same run copies the favicon to `public/`.

### Troubleshooting

- **`windres` fails with "gcc is not recognized"** (GNU toolchain without MinGW's `gcc`). `windres` only
  uses `gcc -E` to preprocess the small resource file Tauri generates. Any `gcc` on `PATH` fixes it; so
  does installing the MSVC toolchain, which is the supported setup.
- **A blank window in `tauri dev`**: the dev server must be on port 1420 (`strictPort`).
- **The app starts but says `WebView2Loader.dll` is missing** (GNU toolchain builds only): the DLL must sit
  next to `glimmark.exe`. The installer ships it; for a bare `target
elease` build, copy it from there.
- **`error calling dlltool 'dlltool.exe': program not found`** (GNU toolchain): the build needs MinGW's
  `dlltool` on `PATH`. Install the MSVC toolchain instead (`rustup default stable-x86_64-pc-windows-msvc`
  with the Visual Studio Build Tools), which is what CI uses.
- **The first `tauri build` is slow**: it compiles Tauri and embeds the app (about 15 MB of it is OCR data).
  Later builds are incremental. The NSIS tools are downloaded once by Tauri on first use.

## macOS

The same app, built on a Mac. Everything in the table above applies, except:

| Feature         | On macOS                                                                                                                                                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sync folder** | The folder dialog opens on Google Drive for desktop: `~/Library/CloudStorage/GoogleDrive-<account>/My Drive` (or an older `/Volumes/GoogleDrive/My Drive` or `~/Google Drive`), and on an existing `Glimmark` folder inside it. |
| **Safe writes** | macOS has no mandatory file locks, so only busy, interrupted and timed-out operations are retried (a timeout can happen while Drive downloads a file that is only in the cloud). "Permission denied" is reported straight away. |
| **Live merge**  | The watcher uses FSEvents. If Drive's File Provider does not report a change, periodic sync still runs.                                                                                                                         |
| **Open with**   | Finder lists Glimmark under **Open With** for PDFs (`LSHandlerRank` Alternate, so it does not become the default). PDFs dropped on the Dock icon open too; they arrive as an Apple event, not on the command line.              |
| **Shortcuts**   | `Cmd` instead of `Ctrl`. Copy, paste, Quit and full screen come from the standard app menu.                                                                                                                                     |
| **Print**       | WKWebView ignores `print()` in a page, so `Cmd+P` writes the PDF with your marks to the app's cache and opens it in Preview, where you print it or save it as a PDF.                                                            |

### Install on a Mac

Download `glimmark-macos-dmg` from a [macOS build](https://github.com/abubakarsiddik31/glimmark/actions/workflows/macos.yml),
unzip it, open the `.dmg` and drag Glimmark to Applications. The build is for Apple Silicon.

The app is not signed with an Apple developer certificate or notarised (it has an ad-hoc signature
only), so the first start is blocked: choose **Done**, then **System Settings, Privacy & Security,
Open Anyway**. On macOS 14 and earlier, right-click the app and choose **Open** instead. If macOS says
the app "is damaged", remove the quarantine flag:

```sh
xattr -dr com.apple.quarantine /Applications/Glimmark.app
```

### Build on a Mac

Requirements: Node 24, pnpm 10, Rust (stable) and the Xcode Command Line Tools (`xcode-select --install`).

```sh
pnpm install
pnpm --filter @glimmark/windows tauri dev       # run with hot reload
pnpm --filter @glimmark/windows tauri build     # Glimmark.app and a .dmg for this Mac's architecture
```

For an Intel Mac, build on it, or add the target and build for it from Apple Silicon:
`rustup target add x86_64-apple-darwin && pnpm --filter @glimmark/windows tauri build --target x86_64-apple-darwin`.

### What has been verified on macOS

On one Apple Silicon Mac (macOS 27): 52 Rust tests and 75 TypeScript tests for this app pass, clippy is clean for
both the macOS and the Windows target, and a release build produces an ad-hoc signed `Glimmark.app`
(11 MiB) and `.dmg` (9 MiB) whose Info.plist lists Glimmark as an alternate PDF viewer. Running that
app with a remembered sync folder restored it at start and wrote the library file; opening a PDF with
`open -a Glimmark.app paper.pdf` (the Finder "Open With" path) added it to the library and wrote its
`<fingerprint>.<device>.glimmark.json` file and a byte-identical `pdf.<fingerprint>.glimmark.pdf` copy to
the folder, with no `.tmp` left.

Not exercised yet: clicking through the UI (highlighting, the folder dialog, printing through Preview),
a real Google Drive for desktop folder, the FSEvents watcher on Drive's File Provider, and the CI-built
`.dmg` on a second Mac.

## Manual test checklist

Run these on a clean Windows 11 account before a release.

**Install**

- [ ] The installer runs without administrator rights and shows the MIT license.
- [ ] A Start menu entry and an uninstaller exist; the app starts from the Start menu.
- [ ] In Settings, Apps, Default apps, Glimmark is listed for `.pdf`, and your default PDF app did not change.

**Window**

- [ ] Resize and move the window, close it, start it again: same size and position.
- [ ] Switch Windows between light and dark: the title bar follows.
- [ ] The window cannot be made smaller than 480 x 480. `F11` toggles full screen.
- [ ] Opening a document puts its name in the title bar.

**PDFs**

- [ ] `Ctrl+O` and **Add PDF** open the native dialog and accept several files.
- [ ] Drag two PDFs from Explorer onto the window: both are added. Drag a `.txt`: it is reported as skipped.
- [ ] Right-click a PDF, **Open with, Glimmark**: it opens (or is added to the library when several arrive).
- [ ] With Glimmark already open, run `glimmark.exe other.pdf` in a terminal: no new window opens, the
      existing one comes forward and shows the file.
- [ ] `Ctrl+W` returns from the reader to the library.

**Sync**

- [ ] **Choose folder** opens on `G:\My Drive` (or your Google Drive folder) when Drive for desktop is installed.
- [ ] Restart the app: the folder is still connected and no permission prompt appears.
- [ ] Highlight something. A `<fingerprint>.<device>.glimmark.json` file appears in the folder, and no `.tmp` file stays.
- [ ] On a second device, highlight the same PDF; while it is open here, the highlight appears within a few seconds.
- [ ] Disconnect Drive (or rename the folder): the sync chip reports it cannot find the folder, and it recovers when the folder returns.

**Save, print, links**

- [ ] `Ctrl+S` opens the Save As dialog; the saved PDF shows your highlights in another PDF app.
- [ ] **Download highlights** saves a `.md` file; **Download original** saves the PDF.
- [ ] `Ctrl+P` opens the print preview showing your PDF with its highlights; printing to "Microsoft Print to PDF" works.
- [ ] A link to a web page (for example in a PDF) opens in the default browser, not inside Glimmark.
- [ ] In a release build, `F5`, `Ctrl+R` and `Ctrl+Shift+I` do nothing.

**Scanned PDFs**

- [ ] Open a scanned PDF with the network off: text recognition runs and text becomes selectable.

## What has been verified

Built and exercised on Windows 11 with the GNU Rust toolchain (the MSVC toolchain is what CI uses and is
the supported setup; it has not been run locally).

- **Automated:** 47 Rust tests (`cargo test`) and 59 TypeScript tests pass.
- **Built:** `tauri dev`, a debug build, and a release build with the NSIS installer (8.6 MiB, per user).
- **Installer:** a silent install into a temporary folder created the files, the uninstall entry
  (publisher, version), the Start menu shortcut and the "Open with" keys, left the `.pdf` default alone,
  and the uninstaller removed all of it.
- **Exercised in the running app** (driven through the WebView2 DevTools protocol, see
  `scripts/windows-cdp.mjs`): the remembered folder is restored at start with no prompt; list, read and
  write work, a highlight appears as a `<fingerprint>.<device>.glimmark.json` file with no `.tmp` left; a
  file from another device shows up as a highlight in the open document within seconds; paths, `..`,
  other file names, files not handed out by the shell and the fs and dialog plugin commands are all
  refused; the native Open, Choose folder and Save As dialogs open (Save As wrote a file with an accented,
  sanitized name); a PDF given on the command line opens, and a second start forwards its PDF to the
  running window; the print preview shows the PDF; window size and position come back after a restart;
  the title bar follows the dark theme and the window title follows the document; scanned-PDF text
  recognition runs offline from the app's own origin; `Ctrl+W` and `F11` work.
- **CI-built installer (MSVC toolchain):** installed per user into a temporary folder; the "On your
  other devices" shelf listed a document from another device's library file, then it was uninstalled.

**Not exercised in the desktop app:** reading-position sync end to end (resuming at another device's
page). That code is shared with the web app, was run against a real Google Drive for desktop folder
(`G:\My Drive`) from the browser build, and is covered by two-device tests on disk. Also not exercised:
a clean-machine install, an actual Google Drive for desktop folder in the CDP-driven runs (a plain local
folder was used), dragging files from Explorer onto the window, "Open with" from Explorer's menu, the
`Ctrl+O` and `F5` keys from a physical keyboard, whether the native watcher gets events on a Drive
virtual drive, a local MSVC build, and `cargo fmt` and `clippy` (not installed on the build machine).

## Not done yet

- The installer is unsigned (no code-signing certificate).
- No automatic updates.
- No MSI package. The installer is NSIS, which supports per-user installs and the "Open with" entries.
