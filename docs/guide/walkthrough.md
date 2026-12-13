---
title: Walkthrough
description: Install Glimmark, highlight your first PDF and sync your marks to your other devices, step by step. Takes about five minutes.
---

# Walkthrough

This takes about five minutes. You can stop after step 3 and still use everything on one device.

<DemoVideo />

## 1. Get Glimmark

Open the [home page](/) and press the big download button. It picks the right file for your device.

| Device  | You get            | What to do                                                                              |
| ------- | ------------------ | --------------------------------------------------------------------------------------- |
| Windows | `.exe` installer   | Run it. If Windows says "protected your PC", choose **More info**, then **Run anyway**. |
| Mac     | `.dmg` disk image  | Drag Glimmark to Applications. The first time, Control-click it and choose **Open**.    |
| Android | `.apk`             | Open it and allow installs from your browser when asked.                                |
| Any     | Nothing to install | [Open the web app](https://abubakarsiddik31.github.io/glimmark/app/) in Chrome or Edge. |

The apps are not code-signed yet, which is why the first launch asks for one extra click. The app is
safe to run; the code and the build are public on [GitHub](https://github.com/abubakarsiddik31/glimmark).

## 2. Highlight a PDF

1. Press **Add PDF**, or drop a PDF on the window.
2. Select some text. A small toolbar appears.
3. Pick a color. To add a note, click the highlight and type.

All your marks are listed in the Highlights panel (the speech-bubble button at the top right).

## 3. Sync to your other devices

**Before you start:** Glimmark saves your marks into a folder, and a sync app keeps that folder up to
date. Install one on each device first, and sign in:

- **Windows and Mac:** [Google Drive for desktop](https://www.google.com/drive/download/). Dropbox, OneDrive or Syncthing work too.
- **Android:** the Google Drive app.
- **iPhone and iPad:** no app yet, so these can't sync.

Skip this step if you only use one device.

1. On the library screen, press **Choose folder** in the Sync folder card.
2. Pick a folder inside Google Drive (any folder that your sync service keeps up to date also works).
3. Do the same on your other devices, choosing the same folder.

Open the same PDF on another device and your highlights are there. Glimmark never signs in to Google:
Google Drive for desktop (or the Drive app) does the syncing. Read more in [Sync folder](/guide/sync-folder).

## If something looks wrong

See [Troubleshooting](/guide/troubleshooting).
