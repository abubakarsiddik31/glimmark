---
title: Mac app
description: The Glimmark Mac app, with a native sync folder in Google Drive and Open With in Finder.
---

# Mac app

The same [Tauri](https://tauri.app) desktop app as the [Windows app](./windows), built for macOS. It
has the reader of the web app, plus a native sync folder that never asks for permission again.

::: warning Status
Built and tried from source on one Apple Silicon Mac. CI builds an Apple Silicon `.dmg`, which is not
signed with an Apple developer certificate or notarised, so macOS warns about it the first time (see
below). There is no Intel build yet; Intel Macs can build it from source.
:::

## Install

1. Download the `glimmark-macos-dmg` artifact from the latest
   [macOS build](https://github.com/abubakarsiddik31/glimmark/actions/workflows/macos.yml) and unzip it.
2. Open `Glimmark_<version>_aarch64.dmg` and drag **Glimmark** to **Applications**.
3. Open Glimmark. macOS says it cannot check the app for malicious software. Choose **Done**, then open
   **System Settings, Privacy & Security**, scroll down and choose **Open Anyway** next to Glimmark.
   On macOS 14 and earlier you can instead right-click (or Control-click) the app and choose **Open**.

If macOS says the app "is damaged", the download was quarantined. Run this once in Terminal:

```sh
xattr -dr com.apple.quarantine /Applications/Glimmark.app
```

## What it adds to the web app

- A native folder dialog that opens on Google Drive for desktop, and a remembered folder.
- A live watcher, so marks from another device merge within about a second of arriving.
- **Open With, Glimmark** in Finder for `.pdf` files, and PDFs dropped on the Dock icon. It does not
  become your default PDF app.
- Printing opens the PDF with your marks in Preview, where you print it (or save it as a PDF).
- A window that remembers its size and position.

## Set up Google Drive sync

1. Install [Google Drive for desktop](https://www.google.com/drive/download/) and sign in. Your files
   appear under **Google Drive** in the Finder sidebar
   (`~/Library/CloudStorage/GoogleDrive-<your account>/My Drive`).
2. In Finder, create a folder such as `My Drive/Glimmark`. If Drive streams your files, Control-click
   the folder and choose **Make available offline**, so Glimmark can always read it.
3. In Glimmark, choose the sync folder card and pick that folder. The first time, macOS may ask whether
   Glimmark may access files in Google Drive: allow it. Repeat on your other devices.

Shortcuts use `Cmd` where Windows uses `Ctrl`: `Cmd` `O` opens a file and `Cmd` `W` returns to the
library. Full screen is in the **Window** menu (or `Ctrl` `Cmd` `F`).

Build instructions are in the
[desktop app README](https://github.com/abubakarsiddik31/glimmark/blob/main/apps/windows/README.md#macos).
