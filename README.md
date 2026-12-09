# OmniOS

[![verify](https://github.com/kaiclean/OmniOS/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/kaiclean/OmniOS/actions/workflows/verify.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
![Node 22](https://img.shields.io/badge/node-22-339933.svg)

**A local-first, single-user "operating system" for a founder, built with
Next.js and TypeScript.** Companies, reusable capabilities and private life live
in one workspace, with one AI Executive Assistant that answers from your actual
records. Its tool calls that delete something or reach outside the app stop
until a human approval is recorded.

- **Runs locally with no API key.** The assistant's analysis is computed from
  workspace records; a model provider (Anthropic, OpenAI-compatible, Ollama) is
  optional and only rephrases that analysis.
- **Starts with a sample workspace.** Two demo companies and a demo personal
  life are generated on first launch and labelled as generated. Nothing in the
  screenshots below is real business data.
- **No live demo.** There is no hosted instance; run it locally (below). The
  app stores data on the local disk and is built for one trusted machine.

![OmniOS home: overview strip, ranked work across spaces, and the docked assistant](./docs/screenshots/01-home.png)

| | |
| --- | --- |
| ![Company headquarters generated from the capability registry](./docs/screenshots/02-company-hq.png) | ![Assistant answering from local records with no model configured](./docs/screenshots/04-assistant-answer.png) |
| Company HQ, generated from the capability registry (sample company) | Assistant answer with no model configured: evidence and specialist shown |
| ![Safe Upgrade Pipeline stopped at awaiting approval](./docs/screenshots/05-upgrade-awaiting-approval.png) | ![Brain: the workspace as a 3D graph of records](./docs/screenshots/06-brain.png) |
| Safe Upgrade Pipeline: stops at "awaiting approval" (sample candidates) | Brain: every workspace record as a node in a 3D graph |

Screenshots: production build on a local machine, fresh sample workspace, no
model key set (`docs/screenshots/`, more in [`03-personal-hq.png`](./docs/screenshots/03-personal-hq.png)).

## Why

Not an assistant, not a dashboard, not a productivity app. A founder running
several companies does not fail for lack of a task list; they fail because the
trade-offs that matter — *this launch versus that recovery week, this hire versus
that runway, this company's momentum versus a relationship going quiet* — are
invisible to every tool they own, because each tool sees one slice.

> **The test:** if a decision needs something from a company *and* something from
> the founder's life, no other tool can make it and OmniOS can.

Full product definition: [`AI_OPERATING_SYSTEM_PRD.md`](./AI_OPERATING_SYSTEM_PRD.md).
Repository decisions and their reasoning: [`docs/DECISIONS.md`](./docs/DECISIONS.md).

---

## Run it

```bash
nvm use            # Node 22
npm install
npm run dev        # http://localhost:3000
```

First launch seeds a **sample workspace** — two demo companies and a populated
personal life — because an operating system with nothing in it cannot show what
it is. Everything generated is marked as such in the data model and in the
interface, and Settings has a one-click reset to an empty workspace once your
real spaces exist.

**No API key is needed.** With no model configured, the Executive Assistant runs
a local reasoning engine over your actual records: it reads the ledger, ranks
work against your energy budget, finds stale pipeline, computes recovery trends.
That is a real answer, and it is labelled as locally generated. Setting
`ANTHROPIC_API_KEY` adds a model that phrases the same grounded analysis — it is
never handed a blank prompt, which is the arrangement least likely to invent a
number.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` | Production build (`next build`) |
| `npm run start:local` | Serve the production build on `127.0.0.1:3000` only |
| `npm run typecheck` | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`) |
| `npm run lint` | ESLint (`eslint.config.mjs`) |
| `npm run test` | Vitest suite in `tests/` (logic layer, node environment) |
| `npm run verify` | typecheck → lint → test → build, the same stages CI runs |

### Things to try

| Where | Try |
| --- | --- |
| Assistant (right-hand pane or `/assistant`) | "What should I focus on this week?", "How is cash flow across everything?" — the answer lists the records it used |
| Composer slash commands | `/` shows the available commands; each one maps to a registered tool |
| `/companies/new` | Create a company; its headquarters is generated deterministically from the name |
| `/intelligence/upgrades` | A sample upgrade that stopped at "awaiting approval" and waits for your decision |
| `/approvals` | Where gated tool calls wait; approving records who decided before the call runs |
| `/settings` | Reset to an empty workspace; `/settings/data` edits records directly |

Your workspace lives in `.omnios-data/` as plain JSON, one file per scope. It is
git-ignored. Point `OMNIOS_DATA_DIR` at a synced folder to carry it between
machines, or set `OMNIOS_STORE=sqlite` to keep the same workspace in a single
SQLite file instead — an existing JSON workspace is imported automatically the
first time, and the JSON files are left in place so you can switch back. Every
record is also editable directly at Settings → Data editor. See `.env.example`
for every seam an integration can plug into.

---

## Status and limits

Stated plainly, so nothing here is read as more than it is.

**Stage:** v0.1.0, an early personal project with one user (the author). It is
not deployed anywhere and has no hosted demo.

**What works end to end, locally**

- Creating companies, editing records, the capability pages, search and the
  command palette, all persisted to local JSON or SQLite.
- The assistant's no-key path: routing to specialists, ranking work against an
  energy budget, finding stale pipeline — computed from records, with the
  evidence listed under each answer.
- Model providers when you supply a key (Anthropic, OpenAI-compatible, Ollama).
- The approval gate for tool calls, standing grants for MCP tools, and MCP
  connections to servers you configure.
- The encrypted secret vault, the optional access key, and Telegram approvals
  once a bot token and webhook secret are configured.

**What is sample data or simulated (and labelled as such in the UI)**

- The sample workspace: both demo companies, the demo personal life, and the
  money figures in the overview strip ("incl. simulated").
- The Intelligence feed and the candidates in the Safe Upgrade Pipeline,
  including their sandbox measurements (`lib/generation/intelligence.ts`).
- Automation runs: they record what *would* have happened; no model or external
  system is called (`lib/actions/automations.ts`).
- Creative Studio assets: prompts are composed and stored; no image model runs.

**Known limits**

- **Single founder, single process.** The workspace is local files (or one SQLite
  file); the login rate limiter is in-process state (`lib/auth/rate-limit.ts`).
  There is no multi-user model.
- **Access control is opt-in.** With no `OMNIOS_ACCESS_KEY` the app is open on
  localhost; the key is required for any remote use (`proxy.ts`, `ops/tunnel`).
- **The vault shares a disk with its key** unless `OMNIOS_SECRET_KEY` is set. The
  generated key is stored next to the ciphertext in the data directory
  (`.secret-key`), so the vault protects a `secrets.json` that leaks on its own,
  but not a synced or backed-up copy of the whole data directory, and not someone
  holding your unlocked machine. Set `OMNIOS_SECRET_KEY` before pointing
  `OMNIOS_DATA_DIR` at a synced folder (`lib/secrets/vault.ts`).
- **Finance, creative and intelligence-feed providers are not implemented.**
  `OMNIOS_FINANCE_PROVIDER`, `OMNIOS_CREATIVE_PROVIDER` and
  `OMNIOS_INTEL_FEED_URL` are reserved names in `.env.example`; no code reads
  them yet, so setting them changes nothing.
- **No browser or end-to-end tests.** The vitest suite covers the logic layer
  (`tests/`); UI is checked by running the app.
- **Vercel Analytics and Speed Insights** components are included in
  `app/layout.tsx`; they only report when the app is hosted on Vercel.
- **No tool acts outward without a recorded human decision.** The MCP server in
  `lib/mcp/serve.ts` is read-only by design. Configuring a model provider is
  itself the decision to send prompts and record-derived context to that
  provider (`lib/ai/providers.ts`).
- Why this repo exists next to OmniClaw, OmniDash and HermesClaw:
  [`docs/DECISIONS.md`](./docs/DECISIONS.md).
- Module map and approval gates: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md). Reporting a vulnerability: [`SECURITY.md`](./SECURITY.md).

---

## What is in it

| | |
| --- | --- |
| **Companies** | A create form produces a complete headquarters: DNA, brand, competitors, KPIs, roadmap, ledger, CRM, SOPs, automations, risks, recommendations |
| **Company HQ** | Executive Overview plus 13 capability pages, all registry-driven |
| **Personal HQ** | Personal DNA, Life Overview, Health & Performance, Relationships, Learning, Life Admin |
| **Capabilities** | 13 reusable company platforms granted to every company automatically, plus 4 for personal life, viewable per space or across all of them |
| **Assistant** | One surface, ~25 specialists behind it, with the delegation plan and evidence always inspectable |
| **Brain** | Three memory scopes with a gated promotion path into shared knowledge |
| **Intelligence** | Discovery feed with relevance scoring, and a Safe Upgrade Pipeline that never applies itself |
| **Studio · Factory · Finance · Automations** | Creative briefs and assets, idea-to-product-plan, separated company/personal money, automations with an approval gate |

---

## How it is built

Next.js 16 App Router · React 19 · TypeScript strict with
`noUncheckedIndexedAccess` · Zod at form boundaries · Geist, self-hosted · plain
CSS with design tokens. No UI framework — a founder-grade product should not look
like its component library.

Server Components by default. Every mutation is a Server Action. Persistence is
JSON on disk behind a one-interface port, so Postgres or Supabase is a single
adapter away.

### Five decisions worth knowing

**1. Capabilities, not companies.** The unit of construction is a Capability,
defined once in `lib/capabilities/registry.ts` and granted to every space.
Creating a company creates a *record*, not code — the registry already knows how
to render its headquarters. Adding a capability is a registry edit; it appears in
navigation, routing, HQ generation, the command palette and the specialist router
without another file changing.

**2. Panels are scope-agnostic.** A panel asks for "tasks in this scope", never
"this company's tasks". That is why one capability definition serves a company
*and* a life with no branch.

**3. Isolation is structural.** There is no `readEverything()`. Every store read
names a scope, and scopes are separate files on disk. Cross-space aggregation
exists — the founder owns all of it — but lives in one quarantined file that
agent code does not import. A company conversation cannot reach another company
or your health data, because there is no API shape that would let it.

**4. The system never upgrades itself.** It discovers, analyses, sandboxes,
measures and recommends — then stops. `applied` is unreachable without a recorded
human decision.

**5. Absence renders as an em dash.** No invented number. If recovery data is
missing, the energy score is `null` and the assistant says it is planning blind —
because the alternative is planning your week against a figure it made up.

---

## Design language — "Quiet Machine"

An instrument, not a dashboard.

- **The room is tinted; the instrument is not.** Each space owns a hue derived
  deterministically from its id, and the whole shell re-tints when you enter it —
  entering a company should feel like entering that company's environment. Only
  *hue* varies; lightness and chroma are fixed in `oklch`, so every space carries
  identical contrast and no company can mint an inaccessible accent. Text,
  numbers, tables and charts stay achromatic everywhere.
- **Depth from light, not shadow.** A surface ladder and a 1px raking highlight.
  Shadow only where something genuinely floats.
- **Motion reports state; it never performs.** The single ambient animation is
  the seam under the overview strip, and only while the assistant is working.
- Personal life differs by *material* — warmer canvas, more air. Same building,
  different flooring.

---

## Layout

```
proxy.ts           the edge access gate (Next 16's middleware successor)
app/(os)/          routes — the OS shell wraps every one
app/login/         the unlock screen, outside the (os) shell
app/api/           self-authenticating routes: telegram/webhook, health, brain-graph
components/
  shell/           rail, overview strip, copilot, command palette  (client)
  panels/          the capability panel renderer                   (server)
  approvals/ agents/ meetings/ connections/                        (interaction)
  ui/              primitives and the hand-drawn icon set
lib/
  domain/          types + the scope boundary
  auth/            session tokens, protection predicate, rate limit
  capabilities/    the registry
  data/            store port, filesystem adapter, seeds, aggregation
  generation/      deterministic HQ / life / intelligence / product plans
  ai/              specialists, router, context, composers, providers, tools
  approvals/       the deciding half of the gate
  business/        the launch playbook
  secrets/         the encrypted vault
  mcp/             MCP client + probe
  telegram/        bot + approval delivery
  brain/           the 3D brain graph model
  learning/        loop findings and reports
  personal/        energy derivation
  actions/         every mutation, as Server Actions
ops/               the Mac runbook: setup, tunnel, heartbeat, backup, launchd
styles/            tokens, base, shell, components
tests/             logic-layer tests (vitest, node)
```

Generation is seeded, never `Math.random()`: the same company always produces the
same headquarters across reloads and machines, which is what makes it testable
and what stops a refresh silently reshuffling your world.

---

## Project

- [`CHANGELOG.md`](./CHANGELOG.md) — what changed, by version.
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — setup, checks, and the invariants a
  change must keep.
- [`SECURITY.md`](./SECURITY.md) — threat model and private vulnerability
  reporting.
- CI: `verify` (typecheck, lint, test, build), `secret-scan` (gitleaks over the
  full history) and `codeql` workflows in `.github/workflows/`; Dependabot
  keeps npm packages and GitHub Actions current.
- Built largely by directing AI coding agents (Claude, GitHub Copilot, Cursor); their
  commits and pull requests are visible in the history.

Released under the [MIT License](./LICENSE).
