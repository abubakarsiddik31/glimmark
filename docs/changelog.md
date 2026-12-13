---
title: Changelog
description: What has changed in Glimmark, release by release.
---

# Changelog

## 0.1.0

The first release. Downloads for Windows (installer), macOS (Apple Silicon disk image) and Android (APK) are on the [releases page](https://github.com/abubakarsiddik31/glimmark/releases/latest) and on the home page, which picks the right one for your device. None of the builds is code-signed yet. What it contains:

**Web app**

- Library with search, sort, tags, rename and remove, covers, reading progress and highlight counts.
  The search also finds words in every document's highlights and notes, and opens a result at that
  highlight.
- Highlights in five colors, underline and strikethrough, notes, and a Highlights panel.
- Bookmarks (`B`), named and listed in the sidebar.
- Contents, thumbnails, zoom, rotate, one or two pages, find, draw, add text, erase, read aloud and full screen.
- Folder sync with one file per device and a conflict-free merge. Highlights, bookmarks, reading
  position and tags sync; a **Stop syncing** button disconnects the folder.
- A copy of each PDF in the sync folder (uploaded in the background, with progress), so another device
  can open a document it never had. Copies nobody lists any more are cleaned up.
- Text recognition for scanned PDFs, on the device.
- Save and print with your marks. Highlights export as Markdown, CSV or JSON, for one document or the
  whole library.

**Windows app**

- Native sync folder, Open with Glimmark, a remembered window and an NSIS installer.

**Mac app**

- The Windows app's Tauri shell built for macOS: a native sync folder that opens on Google Drive for
  desktop, Open With in Finder, printing through Preview, and an unsigned Apple Silicon `.dmg` from CI.

**Android app**

- Drive folder sync through the system file picker, Open with and Share to Glimmark, bundled text recognition.

What comes next is on the [roadmap](/roadmap).
