---
title: Writing the docs
description: How this site is built, how to run it and how to add a page.
---

# Writing the docs

This site is built with [VitePress](https://vitepress.dev) from the `docs` folder and published to
GitHub Pages when `main` changes.

## Run it

```sh
pnpm --filter @glimmark/docs dev
pnpm --filter @glimmark/docs build
```

## Add a page

1. Create a Markdown file under `docs/guide`, `docs/reference` or `docs/contributing`.
2. Start it with front matter that has a `title` and a one-sentence `description`.
3. Add it to the sidebar in `docs/.vitepress/config.ts`.

## Style

- Write for the person using the app. Say what to do, in the order they do it.
- Use sentence case for headings and plain words.
- Say what has and has not been tested. Do not describe a feature that does not exist yet.
- The home page is built from `docs/.vitepress/theme/Home.vue`. The design kit files in
  `docs/public/assets` are copied unchanged, so do not edit them.
