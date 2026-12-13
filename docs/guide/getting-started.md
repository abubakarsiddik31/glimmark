---
title: Getting started
description: Run Glimmark, add your first PDF, mark some text and, if you want, set up folder sync.
---

# Getting started

Glimmark is an open-source PDF reader for highlighting and taking notes. It keeps your PDF untouched
and saves your marks as small files in a folder you choose, so any device that can see that folder
shows the same marks.

## The quickest start

1. **Get the app.** Open the [Glimmark home page](/) and press the download button. It picks the right
   file for your device. Or skip the install and [open the web app](https://abubakarsiddik31.github.io/glimmark/app/).
2. **Add a PDF**, select some text and pick a color.
3. **Sync** (optional): install [Google Drive for desktop](https://www.google.com/drive/download/) (or the
   Drive app on Android), then choose a folder inside it. Your other devices show the same marks.

Want a guided tour? Watch the demo or follow the [step-by-step walkthrough](/guide/walkthrough).

## Run the web app

The quickest way is the [hosted web app](https://abubakarsiddik31.github.io/glimmark/app/). To run it from source instead, you need [Node.js](https://nodejs.org) 24 and [pnpm](https://pnpm.io) 10.

```sh
git clone https://github.com/abubakarsiddik31/glimmark.git
cd glimmark
pnpm install
pnpm dev
```

Open `http://localhost:5173`.

## Add a PDF and mark it

1. Choose **Add PDF**, or drop one or more PDFs on the page.
2. Open a document from the [library](/guide/library).
3. Select some text. A toolbar appears over it: pick a color, or underline, strike through or add a note.

Your marks are saved on this device straight away. Press `?` in the reader to see every
[keyboard shortcut](/reference/keyboard-shortcuts).

## Sync to your other devices

Marks stay on one device until you pick a sync folder. In desktop Chrome or Edge, choose a folder
inside Google Drive for desktop, such as `My Drive/Glimmark`, in the library. Repeat on each device
you read on. The full steps are in [Sync folder](/guide/sync-folder).

## Next

- [Highlighting and notes](/guide/highlighting)
- [Reading tools](/guide/reading-tools)
- [Privacy and security](/guide/privacy)
