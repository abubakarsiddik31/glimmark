---
title: Getting started
description: Run Glimmark, add your first PDF, mark some text and, if you want, set up folder sync.
---

# Getting started

Glimmark is an open-source PDF reader for highlighting and taking notes. It keeps your PDF untouched
and saves your marks as small files in a folder you choose, so any device that can see that folder
shows the same marks.

::: info Where things stand
The web app works today. The Windows and Android apps are built but still being tested, and nothing
is hosted yet, so for now you run Glimmark from source. See [platform support](/reference/platform-support).
:::

## Run the web app

You need [Node.js](https://nodejs.org) 24 and [pnpm](https://pnpm.io) 10.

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
