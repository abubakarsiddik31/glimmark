---
title: How to contribute
description: Report bugs, suggest ideas and send pull requests to Glimmark.
---

# How to contribute

Bug reports, ideas and pull requests are welcome. For anything bigger than a small fix, open an
[issue](https://github.com/abubakarsiddik31/glimmark/issues) first so we can agree on the approach.

## Report a bug

Include the browser or operating system, the steps to reproduce and what you expected. Please do not
attach PDFs or sync files that contain private content.

## Send a change

1. [Set up the project](/contributing/development).
2. Make one logical change per commit.
3. Run `pnpm check` and `pnpm build`.
4. Open a pull request. CI runs the same checks.

New behavior with real logic, especially in `packages/core`, needs a test.

## Commit messages

The project uses [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```text
type(scope): subject
```

The type is one of `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci` or
`chore`. Write the subject in the imperative, in lower case, with no trailing period. Examples:

```text
feat(viewer): add find in document
fix(core): keep tombstones when merging an older device file
docs: explain the sync folder in the README
```
