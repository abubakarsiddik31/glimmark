---
title: Web app
description: What the Glimmark web app can do in each browser, and how to install it.
---

# Web app

The web app is the reference version of Glimmark, and the one that works today. [Open the hosted web
app](https://abubakarsiddik31.github.io/glimmark/app/), or run it from source with the steps in [Getting started](/guide/getting-started).

## Browsers

| Feature                        | Chrome and Edge (desktop) | Other browsers |
| ------------------------------ | ------------------------- | -------------- |
| Reading, marks, notes, drawing | Yes                       | Yes            |
| Sync folder                    | Yes                       | Not yet        |

Browsers without folder access (Firefox, Safari and Chrome on Android) can read and highlight
locally. For sync on a phone, use the Android app.

## Install it

In Chrome or Edge, use the install button in the address bar. The installed app opens documents you
have already added without a network connection, and sync catches up when the folder is reachable.

## Try sync without a real folder

Add `?test-folder` to the address (`http://localhost:5173/?test-folder`) and sync writes into
browser storage instead of a folder. It is meant for trying things out.
