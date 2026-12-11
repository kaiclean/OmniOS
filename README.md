# OmniOS

A workspace for one founder who runs more than one thing. Companies, the
capabilities they share and personal life sit in one app, and one assistant
answers questions from the records in it.

![OmniOS home screen with the sample workspace](./docs/screenshots/home.png)

**Status:** working prototype for a single user on one machine. There is no
hosted version and no multi-user model. Everything in the screenshots is the
sample workspace that ships with the app, not real business data.

## What it does

- **One place for several companies and your own life.** Each company and the
  personal space is a separate scope with its own records: tasks, ledger, CRM,
  roadmap, risks.
- **An assistant that works from your records.** Ask "what should I do today?"
  and it ranks the open work across every space. The answer lists which records
  it read and which of its 25 specialists it consulted.
- **It runs without an API key.** With no model configured, the analysis is
  computed locally from the records and labelled as such. Adding a key for
  Anthropic, OpenAI or a local Ollama model changes the wording of the answer,
  not where the numbers come from.
- **Nothing acts on its own.** A tool call that deletes something or reaches
  outside the app stops and waits until a person has approved it. The approval
  is stored before the call runs.
- **A command center for my other projects.** `/command-center` shows the
  health of connected systems such as Etsy Autopilot. A system that is not
  connected shows labelled demo data instead of an empty page.

| Command center | Approvals |
| --- | --- |
| ![Command center with module health](./docs/screenshots/command-center.png) | ![Approvals inbox](./docs/screenshots/approvals.png) |

## Try it

You need Node 22.

```bash
nvm use
npm install
npm run dev        # http://localhost:3000
```

The first start creates a sample workspace with two demo companies and a demo
personal space, so there is something to look at. Generated records are marked
in the data and in the interface. Settings has a reset to an empty workspace.

Your data stays on your machine in `.omnios-data/`, one JSON file per scope.
Set `OMNIOS_STORE=sqlite` to keep it in a single SQLite file instead.
`.env.example` lists every setting.

## How it stays under control

I built this around one rule: anything that goes outward or cannot be undone
needs a person's OK. In the code that rule has three parts.

1. A proposed upgrade can be found, sandboxed and measured automatically. It
   stops at `awaiting-approval` and cannot reach `applied` without a recorded
   decision.
2. An automation with an outward step refuses to run and records
   `awaiting-approval` instead.
3. A tool runs only if its risk level does not require approval. Destructive
   and external tools always do.

Agent code also cannot read across companies. Every read names a scope, and the
one file that aggregates across scopes is off limits to everything under
`lib/ai/`. A test reads the source and fails the build if that import appears
(`tests/boundaries.test.ts`).

## Limits

- **One founder, one process.** Data is local files or one SQLite file. The
  login rate limiter lives in memory.
- **Access control is opt-in.** Without `OMNIOS_ACCESS_KEY` the app is open on
  localhost. Set the key before any remote use.
- **The vault key sits next to the vault** unless you set `OMNIOS_SECRET_KEY`.
  Set it before you sync or back up the data folder.
- **Finance, creative and news-feed providers are not connected.** The settings
  exist, the integrations do not.
- **Choosing a model provider sends data to it.** Prompts and the records used
  as context go to that provider. The built-in MCP server is read-only.

## How it is built

Next.js 16 (App Router), React 19, strict TypeScript, Zod at form boundaries and
plain CSS with design tokens. Server Components by default, every change goes
through a Server Action, and storage sits behind one interface with a JSON and a
SQLite adapter.

```bash
npm run verify     # typecheck, lint, tests, production build
```

CI runs the same command on every push and pull request.

I build OmniOS with AI coding agents. I write the spec, split the work into
pull requests and decide what gets merged. The tests and the boundary check
are what I rely on, not the agent's word.

## More

- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md): request flow, modules,
  boundaries and gates
- [`docs/DECISIONS.md`](./docs/DECISIONS.md): why the repo is shaped this way,
  and how it relates to OmniDash and HermesClaw
- [`docs/DESIGN.md`](./docs/DESIGN.md): design decisions, the visual language
  and the folder layout
- [`docs/MASTER_COMMAND_CENTER.md`](./docs/MASTER_COMMAND_CENTER.md): how the
  command center connects other systems
- [`AI_OPERATING_SYSTEM_PRD.md`](./AI_OPERATING_SYSTEM_PRD.md): the product
  definition
- [`SECURITY.md`](./SECURITY.md): how to report a vulnerability

## Licence

Apache-2.0, see [`LICENSE`](./LICENSE). Copyright 2026 Kai Lienhard.
