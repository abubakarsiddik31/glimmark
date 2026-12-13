---
title: Windows app
description: The Glimmark Windows app, with a native sync folder, Open with Glimmark and an installer.
---

# Windows app

A [Tauri](https://tauri.app) shell around the same reader as the web app, with a native sync
folder that never asks for permission again.

::: warning Status
The installer builds and the app has been driven through its main flows on one Windows 11 PC. It has
not been tried on a clean machine or with a real Google Drive folder, and the installer is not
code-signed, so Windows SmartScreen may say "unknown publisher".
:::

## What it adds to the web app

- A native folder dialog that opens on Google Drive for desktop, and a remembered folder.
- A live watcher, so marks from another device merge within about a second of arriving.
- Open with Glimmark for `.pdf` files. It does not become your default PDF app.
- A window that remembers its size and position, and follows the Windows light or dark setting.
- Safe writes: each file is written to a temporary file and renamed, so a half-written file is never read.

## Set up Google Drive sync

1. Install [Google Drive for desktop](https://www.google.com/drive/download/) and sign in.
2. In File Explorer, create a folder such as `My Drive\Glimmark`. In streaming mode, right-click it
   and choose **Offline access, Available offline**.
3. In Glimmark, choose the sync folder card and pick that folder. Repeat on your other devices.

Extra shortcuts: `Ctrl` `O` opens a file, `Ctrl` `W` returns to the library and `F11` toggles full screen.

The same app also runs on a Mac: see the [Mac app](./macos).

Build instructions are in the [Windows README](https://github.com/abubakarsiddik31/glimmark/blob/main/apps/windows/README.md).
