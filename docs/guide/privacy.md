---
title: Privacy and security
description: What Glimmark stores, where it goes, and what it never does.
---

# Privacy and security

## What Glimmark does not do

- It has no account, no sign-in and no server.
- It never talks to Google or any other online service.
- It does not upload your PDFs. Text recognition runs on your device.

## What it stores

- **On the device:** your PDFs and marks, in the app's own storage.
- **In your sync folder:** only small `*.glimmark.json` files. They hold your marks, notes, quoted
  text and reading position for each PDF, identified by a hash of its contents. They do not hold the PDF.

## Who can read your marks

Whoever can read the sync folder. Glimmark adds no access control of its own, so protect the folder
with your Drive sharing settings and account security. Quoted text from your PDFs is stored in those
files as plain text.

## The Windows and Mac apps

The page inside the app can only ask for files by bare name in the one sync folder, never by path.
Release builds run with a strict content security policy and no developer tools.

## Reporting a problem

Open a [GitHub issue](https://github.com/abubakarsiddik31/glimmark/issues). Please do not attach PDFs
or sync files that contain private content.
