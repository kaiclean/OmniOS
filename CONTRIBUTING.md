# Contributing

OmniOS is a single-maintainer project. Issues and pull requests are welcome;
large changes are easier to land if you open an issue first and say what you
want to change and why.

## Before you start

Read these, in this order, before changing anything structural:

1. [`CLAUDE.md`](./CLAUDE.md) — the operating contract: the six invariants,
   where each kind of change belongs, and what the tests enforce. It is written
   for AI coding agents but applies to everyone.
2. [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — module map and the
   approval gates.
3. [`docs/DECISIONS.md`](./docs/DECISIONS.md) — why the architecture is the
   way it is.

A change that breaks one of the six invariants (scope isolation, nothing
applies itself, absence renders as an em dash, deterministic generation,
generated data is labelled, secret plaintext stays inside executors) is a
regression, not a refactor, and will not be merged.

## Setup

```bash
nvm use            # Node 22 (.nvmrc)
npm install
npm run dev        # http://localhost:3000
```

No API key is needed. Set `OMNIOS_DATA_DIR` to a scratch directory if you do
not want the sample workspace in the repo's `.omnios-data/` (it is git-ignored
either way).

## Checks

Run the same checks CI runs before opening a pull request:

```bash
npm run verify     # typecheck -> lint -> test -> build
npm run test -- tests/grants.test.ts   # one file while iterating
```

- Tests are vitest in a `node` environment under `tests/`. Any test that touches
  the store must point `OMNIOS_DATA_DIR` at an `mkdtemp` directory and remove it
  afterwards.
- `tests/boundaries.test.ts` reads source to enforce the import boundaries; if
  it fails, the fix is almost never to edit that test.
- Formatting: there is no Prettier; follow `.editorconfig` and the style of the
  surrounding code. ESLint (`eslint.config.mjs`) is the lint gate.
- Secrets: CI scans the full history with gitleaks (`.gitleaks.toml`). To catch
  a secret before it is committed, install the optional hook:
  `pipx install pre-commit && pre-commit install`.
- If your change touches layout, run the app and look at it. Several layout
  bugs in this repo's history passed typechecking and were obvious on screen.

## Pull requests

- One logical change per pull request, with a description of what changed and
  how you verified it (the template asks for this).
- Mutations are Server Actions in `lib/actions/`, validated at the boundary.
- When you change a module's behaviour, update its header comment and, if it is
  user-visible, add a line under `[Unreleased]` in `CHANGELOG.md`.

## Security issues

Do not open a public issue. See [`SECURITY.md`](./SECURITY.md).

## Repository notes

- `.claude/launch.json` is a dev-server preset for Claude Code's preview pane.
  It holds no credentials and can be ignored by other editors.
- `docs/strategy/` holds dated planning notes; they are a record of intent at
  the time, not a description of current behaviour.

By contributing you agree that your contribution is licensed under the
[MIT License](./LICENSE).
