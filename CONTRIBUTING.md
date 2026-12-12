# Contributing to Glimmark

Thanks for helping. Bug reports, ideas and pull requests are all welcome. For anything bigger than a
small fix, please open an issue first so we can agree on the approach.

## Set up

Requires Node.js 24 and pnpm 10.

```sh
pnpm install
pnpm dev        # web app at http://localhost:5173 (add ?test-folder to sync into browser storage)
```

Where things live is described in the [README](README.md#repository-layout) and
[docs/01-architecture.md](docs/01-architecture.md). Screens follow
[design-system/glimmark/MASTER.md](design-system/glimmark/MASTER.md).

## Before you open a pull request

```sh
pnpm format     # Prettier
pnpm check      # format:check, lint, typecheck, test
pnpm build      # CI also builds the web app
```

CI runs the same steps. New behavior with real logic (especially in `packages/core`) needs a test. If you
change the logo, edit `scripts/gen-logo.mjs` (it writes the SVGs in `assets/logo/`), then run
`node scripts/gen-logo.mjs && pnpm icons` and commit the regenerated files.

## Commit messages

This repository uses [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):

```text
type(scope): subject

Body that explains why the change was made, not what the diff already shows.
```

- **type:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci` or `chore`.
- **scope** (optional): the area touched, such as `web`, `app`, `viewer`, `core`, `brand` or `deps`.
- **subject:** imperative, lower case, no trailing period, about 72 characters or fewer.
- A breaking change adds `!` after the type or scope (`feat!: ...`) and a `BREAKING CHANGE:` footer.

Examples:

```text
feat(viewer): add find in document
fix(core): keep tombstones when merging an older device file
docs: explain the sync folder in the README
```

Keep each commit to one logical change, so history stays easy to read and to revert.

## Reporting bugs

Open a [GitHub issue](https://github.com/abubakarsiddik31/glimmark/issues) with the browser or OS, the
steps to reproduce, and what you expected. Please do not attach PDFs or sync-folder files that contain
private content.

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
