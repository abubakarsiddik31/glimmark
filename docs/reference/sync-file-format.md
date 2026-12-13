---
title: Sync file format
description: The files Glimmark writes to the sync folder, how they are named and how they are merged.
---

# Sync file format

This page is for people who want to read, back up or build on Glimmark's data.

## File names

```text
<fingerprint>.<deviceId>.glimmark.json
```

- `fingerprint` is the content fingerprint of the PDF.
- `deviceId` identifies the device that wrote the file.

Each device writes only its own file, so a file has one writer and sync services cannot make
conflicted copies.

## Library file

```text
library.<deviceId>.glimmark.json
```

One per device. It lists that device's PDFs so other devices can show what they are missing:

```ts
Catalog { version: 1, deviceId: string, entries: Record<fingerprint, {
  fingerprint: string, name: string, numPages: number, page: number, openedAt: number,
  file?: string  // the PDF's copy in the folder, when there is one
  tags?: string[], tagsAt?: number  // the reader's tags, and when they last changed
}> }
```

A device reads every other device's library file and ignores its own. `tags` is present whenever
`tagsAt` is, and may be empty (the tags were removed). The tags with the newest `tagsAt` win, and a
device takes them into its own library; older versions of Glimmark ignore both fields.

## PDF copies

```text
pdf.<pdf-fingerprint>.glimmark.pdf
```

The PDF's bytes, unchanged. One per PDF, shared by every device: the first device that has the PDF
writes it, and it is never rewritten. Fingerprints are letters, digits, `-` and `_` only, so the name
is always a plain file name. A device that cannot write binary files, or whose reader turned copies
off, uploads none but still reads the ones that are there. A copy that no library file has listed for
7 days is deleted.

## Merging and clocks

Edits carry a timestamp from a clock that is never earlier than any edit this device has seen, so a
device whose clock is wrong cannot lose to an older edit. Deleted marks are kept for 90 days and then
dropped; a device that stays offline for longer than that could bring a deleted mark back.

## Contents

Each file is a JSON document for one PDF.

```ts
GlimmarkDoc {
  version: 1
  fingerprint: string
  title?: string
  annotations: Record<id, Annotation>
  bookmarks: Record<id, Bookmark>
  readingPosition?: { page, offset, updatedAt, deviceId }
}

Annotation {
  id: string                       // UUID v4
  kind: 'highlight' | 'underline' | 'strike' | 'ink' | 'text'
  page: number                     // 1-based
  rects: { x, y, w, h }[]          // normalized to the page, 0 to 1
  color: string                    // yellow, green, blue, pink, orange or #hex
  quote: string                    // the selected text
  note?: string
  createdAt: number; updatedAt: number
  deviceId: string
  deleted?: boolean                // tombstone
}
```

All coordinates are fractions of the page at rotation 0, so a mark does not depend on zoom or
screen. Drawings and text boxes carry extra fields (`paths`, `text`, `fontSize`).

## How files are merged

To open a document, Glimmark reads every file that starts with `<fingerprint>.` and merges them:

- Each annotation is last-writer-wins on `(updatedAt, deviceId)`.
- A deletion is a tombstone, so it beats an older edit. Tombstones are pruned after 90 days.
- The reading position is last-writer-wins.

The merge gives the same result in any order, so devices can read and write at any time. Unreadable
or half-synced files are skipped and picked up on a later sync.

The authoritative description is in the [architecture](/architecture) document.
