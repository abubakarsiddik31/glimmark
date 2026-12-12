---
title: Troubleshooting
description: Fixes for the most common problems, such as marks not appearing, folder access lost or a PDF that will not open.
---

# Troubleshooting

## Marks do not appear on my other device

1. Check that both devices use the **same folder** in the same Drive account.
2. Open the folder in your file manager and look for `*.glimmark.json` files from both devices. If
   the other device's file is missing, your sync service has not moved it yet.
3. In streaming mode on Windows, make the folder **available offline**.
4. Open the PDF again. Glimmark merges the folder when a document opens.

The PDF must be the same file. A re-exported or edited copy has different contents and so a
different fingerprint.

## Glimmark asks me to reconnect to the folder

Browsers can revoke folder access, for example after a long time or a browser update. Choose
**Reconnect** and pick the folder again. Your marks stay on the device in the meantime.

## There is no sync folder option in my browser

Folder access needs desktop Chrome or Edge. Use the Windows or Android app on other platforms.

## A PDF will not open

- **Password asked:** enter the password.
- **"Not a PDF" or "damaged":** the file is not a valid PDF. Try opening it in another viewer.

## Still stuck

Open a [GitHub issue](https://github.com/abubakarsiddik31/glimmark/issues) with your browser or OS,
the steps to reproduce and what you expected.
