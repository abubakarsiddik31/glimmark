---
title: Platform support
description: What works on the web, Windows, macOS and Android today, and what has been tested.
---

# Platform support

| Platform | Status      | What has been checked                                                                                                    |
| -------- | ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Web      | Works today | Hosted on GitHub Pages; the test suite runs in CI.                                                                       |
| Windows  | In testing  | Driven through its main flows on one Windows 11 PC. Not yet tried on a clean machine or with a real Google Drive folder. |
| Mac      | In testing  | Built and tried from source on one Apple Silicon Mac; CI builds an unsigned Apple Silicon `.dmg`.                        |
| Android  | In testing  | Written and unit-tested; CI builds a debug APK. Not yet run on a device.                                                 |

## Features by platform

| Feature                    | Web                      | Windows      | Mac              | Android      |
| -------------------------- | ------------------------ | ------------ | ---------------- | ------------ |
| Library, highlights, notes | Yes                      | Yes          | Yes              | Yes          |
| Draw, text, erase          | Yes                      | Yes          | Yes              | Yes          |
| Folder sync                | Chrome and Edge, desktop | Yes          | Yes              | Yes          |
| Open with Glimmark         | Installed web app only   | Yes          | Yes              | Yes          |
| Scanned PDFs               | Yes                      | Yes, offline | Yes, offline     | Yes, offline |
| Save, print                | Yes                      | Yes          | Yes, via Preview | Yes          |

The web app is [hosted](https://abubakarsiddik31.github.io/glimmark/app/). There are no Windows, Mac or Android downloads yet; those run from source
or from CI builds. The [roadmap](/roadmap) tracks what comes next.
