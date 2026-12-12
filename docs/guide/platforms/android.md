---
title: Android app
description: The Glimmark Android app, with Drive folder sync through the system file picker and offline text recognition.
---

# Android app

The shared reader in a [Capacitor](https://capacitorjs.com) shell, plus a small native plugin for the
things a web view cannot do.

::: warning Status
The app is written and unit-tested, and CI builds a debug APK, but it has not yet been run on a phone
or emulator.
:::

## What it does

- Picks a sync folder in Android's own file picker. For Drive, that is a folder in the Google Drive app.
- Keeps access to the folder across restarts and syncs when you open the app, when a connection
  returns and every few minutes.
- Adds PDFs from the picker, **Open with Glimmark** and **Share to Glimmark**.
- Recognizes scanned text offline, because the recognition files are bundled in the app.
- Saves and prints through Android's own dialogs.
- Handles the back button the way you expect: it closes a dialog, then a menu, then leaves the reader.

Build instructions are in the [Android README](https://github.com/abubakarsiddik31/glimmark/blob/main/apps/mobile/README.md).
