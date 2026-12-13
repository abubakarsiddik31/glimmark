---
title: Sync folder
description: How Glimmark syncs highlights through a folder in your own Google Drive, and how to set it up on each device.
---

# Sync folder

Glimmark has no server and never talks to Google. It reads and writes plain files in one folder, and
the sync app you already use (Google Drive for desktop, the Drive app on Android) moves them between
your devices.

## Set it up

Do this once on each device.

1. **Pick or make a folder** that your sync service keeps current, such as `My Drive/Glimmark`.
2. In the library, choose the sync folder card and pick that folder.
3. Open a PDF. Glimmark merges the marks already in the folder with the ones on this device.

| Device  | How the folder is reached                                                           |
| ------- | ----------------------------------------------------------------------------------- |
| Windows | Google Drive for desktop appears as a drive letter, such as `G:\My Drive\Glimmark`. |
| Mac     | Google Drive for desktop appears under Google Drive in Finder's sidebar.            |
| Android | The Drive app is a provider in Android's file picker.                               |
| Web     | Desktop Chrome and Edge only, using the browser's folder access.                    |

Other services work the same way, because Glimmark only needs a folder: Dropbox, OneDrive, Syncthing,
or a USB stick you carry around.

## What is in the folder

One small file per device for each PDF:

```text
<pdf-fingerprint>.<device-id>.glimmark.json
```

Because each file has a single writer, sync services never create "conflicted copy" files. Each device
also lists its PDFs in the folder, so on your other devices they appear under **On your other
devices**: choose **Open** and your highlights and place are already waiting. See the
[file format](/reference/sync-file-format).

## Copies of your PDFs

To make **Open** work on a device that never had the PDF, Glimmark keeps one copy of each PDF in the
folder, named `pdf.<pdf-fingerprint>.glimmark.pdf`. The first device that has a PDF uploads it; the
others see it is already there. Uploads run in the background, so they never hold up your highlights;
the sync card shows how many are left, and a PDF that has no copy yet says **Only on this device**.
PDFs over 200 MB (100 MB on Android) stay on the device they were added on.

The copies use space in your Google Drive. To keep PDFs out of the folder, untick **Keep a copy of
each PDF here** on the sync card: nothing new is uploaded, copies already there stay, and on your
other devices **Open** becomes **Add PDF** for documents without a copy.

When you remove a PDF from your library on every device, its copy is deleted from the folder a week
later. The wait is there because a sync service can deliver a new copy before the list that says which
device it belongs to.

## When it syncs

Glimmark syncs when you open a document, shortly after you change a mark, when the app comes back to
the front and every few minutes while it is open. How fast marks arrive on another device depends on
how fast your sync service moves the files, usually seconds to a few minutes.

## Working offline

Everything is stored on the device first. Marks made offline are written to the folder when it is
reachable and merged on the other devices when they next read it. Two devices that highlight offline
lose nothing.

## Stop syncing

Choose **Stop syncing** on the sync card. Your PDFs and marks stay on this device, and the folder keeps
what was already synced, so you can choose it again later and carry on.

## If your browser asks again

Browsers can revoke access to a folder. Glimmark asks you to reconnect and keeps your marks on the
device until you do. See [Troubleshooting](/guide/troubleshooting).
