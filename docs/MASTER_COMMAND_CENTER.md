# Master Command Center

One OS command center for all seven repositories. **OmniOS is the shell.** Every
other system plugs in as a **module** through a typed adapter registry, and the
three things the repos each re-implemented (command UIs, brains, approval
models) collapse into one palette, one brain view and one approvals inbox.

> Status: first working version (Phase 1). Runs standalone with labelled demo
> data, and switches each module to live data as soon as its service is
> reachable. See [Run everything together](#run-everything-together).

- Code: `lib/modules/` (registry, adapters, fan-out), `app/(os)/command-center/`
  (pages), `components/command-center/ModuleParts.tsx`.
- Tests: `tests/modules-registry.test.ts`, `tests/modules-adapters.test.ts`,
  `tests/modules-present.test.ts`.
- In the app: **Command Center** in the rail, `/command-center`,
  `/command-center/<module>`, `/command-center/brain`, `/command-center/map`,
  the "In connected systems" section of `/approvals`, and ⌘K / Ctrl+K anywhere.

---

## 1. Architecture

```
                         ┌──────────────────────── OmniOS (Next 16, :3000) ────────────────────────┐
 browser ── proxy.ts ──▶ │  shell · rail · ⌘K palette · /approvals · /brain · /command-center/*     │
 (access-key session)    │                                                                          │
                         │  lib/modules/registry.ts   every feature → module, status (data only)    │
                         │  lib/modules/fanout.ts     parallel load → collectApprovals / collectBrain│
                         │  lib/modules/adapter.ts    health ladder + demo fallback (one place)     │
                         │  lib/modules/server.ts     real fetch + env + clock + native OS slice    │
                         └───────┬──────────────┬───────────────┬────────────────┬────────────────┘
                     bearer token│              │               │                │ (server-side only)
              ┌──────────────────▼──┐ ┌─────────▼────────┐ ┌────▼──────────┐ ┌───▼──────────────┐
              │ Commerce            │ │ Agent Control    │ │ Reel Pipeline │ │ Brain Vault      │
              │ etsy-autopilot :4317│ │ OmniDash  :3100  │ │ HermesClaw    │ │ omnigram-brain   │
              │ /api/health/deep    │ │ /api/health      │ │ :8765         │ │ :3200            │
              │ /api/brain/status   │ │ /api/tasks …     │ │ /api/reels …  │ │ /api/health      │
              └─────────────────────┘ └──────────────────┘ └───────────────┘ │ /api/decisions   │
                                                                             └──────────────────┘
   planned modules: Produce, Promote (from etsy-automation-resources)   ·   linked only: Portfolio (OmniClaw)
```

### The module contract (`lib/modules/types.ts`)

| Piece | What it is |
| --- | --- |
| `ModuleDefinition` | Data: id, name, repo, `kind` (`native` / `adapter` / `planned` / `link`), icon, `baseUrlEnv`, `tokenEnv`, `defaultPort`, `features[]`. Client-safe so the palette can import it. |
| `ModuleFeature` | One feature of one repo: label, area, **status** (`live` / `adapter` / `planned`), source path, source-UI `path` or OmniOS `href`, and which unified surface it feeds. |
| `ModuleAdapter` | `healthPath`, `readHealth(body)`, `load(get, baseUrl)`, `demo(now, baseUrl)`. `get` is pre-bound to the base URL and token. |
| `ModuleSnapshot` | What a page draws: `health`, `source` (`live` / `demo` / `native` / `none`), `metrics`, `sections`, `approvals`, `brain`, `baseUrl`. Never a token. |

### Health ladder (`runAdapter`)

| State | When | Data shown |
| --- | --- | --- |
| `not-configured` | Base-URL env var unset or not http(s) | Demo, marked **Demo** |
| `offline` | Configured, nothing answered within `OMNIOS_MODULE_TIMEOUT_MS` | Demo, marked **Demo** |
| `degraded` | Answered, but non-2xx (401 says "token refused" and names the token env var), reported unhealthy, or a data endpoint refused | Live where readable, em dash where not |
| `live` | Health OK and data read | Live |
| `native` / `planned` / `link` | No service to probe | Workspace data / nothing / public links |

With `OMNIOS_MODULE_DEMO=off`, the demo fallback becomes **absence**: same
labels, every value an em dash (invariant 3), no rows, no approvals.

Demo data is deterministic: fixed numbers, and timestamps computed as offsets
from the `now` the caller passes in (invariant 4). Every demo approval and
brain item has `simulated: true` and renders the Demo mark (invariant 5).

---

## 2. Module map

Every feature from every repo, mapped to a module. Generated from
`lib/modules/registry.ts` (also rendered live at `/command-center/map`).

- **live:** works inside OmniOS today.
- **adapter:** surfaced through its module adapter. Data shows in the shell when
  the service runs, and the feature deep-links into the source UI.
- **planned:** not built anywhere yet, or deliberately retired in favour of the
  shell.

Totals: **8 modules**, **87 features** — 18 live · 51 adapter · 18 planned.

### OmniOS Core — `os` (native)

Repo: [OmniOS](https://github.com/kaiclean/OmniOS) · Stack: Next.js 16 · React 19 · TypeScript · Port: 3000

| Feature | Area | Status | Unified into | Source |
| --- | --- | --- | --- | --- |
| Home | Shell | live |  | `app/(os)/page.tsx` |
| Mission Control | Shell | live |  | `app/(os)/mission-control` |
| Command palette (⌘K) | Shell | live | command | `components/shell/CommandPalette.tsx` |
| Companies & Company HQ | Spaces | live |  | `app/(os)/companies` |
| Personal HQ | Spaces | live |  | `app/(os)/life` |
| Capability registry | Spaces | live |  | `lib/capabilities/registry.ts` |
| Executive Assistant | Intelligence | live | command | `lib/ai/assistant.ts` |
| Brain — scoped memory & graph | Intelligence | live | brain | `app/(os)/brain` |
| Intelligence Center | Intelligence | live |  | `app/(os)/intelligence` |
| Approvals — tool gate & grants | Safety | live | approvals | `lib/approvals/decide.ts` |
| Automations | Systems | live |  | `app/(os)/automations` |
| Connections — MCP, vault, Telegram | Systems | live |  | `app/(os)/connections` |
| Product Factory | Systems | live |  | `app/(os)/factory` |
| Creative Studio | Systems | live |  | `app/(os)/studio` |
| Finance Center | Systems | live |  | `app/(os)/finance` |
| Timeline | Systems | live |  | `app/(os)/timeline` |
| Security Center | Safety | live |  | `app/(os)/security` |
| Settings & data editor | Systems | live |  | `app/(os)/settings` |

### Commerce — `commerce` (adapter)

Repo: [etsy-autopilot-pipeline-mobile](https://github.com/kaiclean/etsy-autopilot-pipeline-mobile) · Stack: Next.js 16 · Drizzle · PGlite/Neon · Port: 4317 · Base URL env: `OMNIOS_COMMERCE_URL` · Token env: `OMNIOS_COMMERCE_TOKEN`

| Feature | Area | Status | Unified into | Source |
| --- | --- | --- | --- | --- |
| Shop home — KPIs & next actions | Overview | adapter |  | `src/app/(app)/page.tsx` |
| Pipeline cockpit | Pipeline | adapter |  | `src/app/(app)/pipeline` |
| Live stage logs | Pipeline | adapter |  | `src/app/api/pipeline/live` |
| Box job queue | Pipeline | adapter |  | `workers/box/worker.ts` |
| Listing approval queue | Approvals | adapter | approvals | `src/app/(app)/queue` |
| Products & delivery gates | Catalog | adapter |  | `src/app/(app)/products` |
| Supplier sourcing | Catalog | adapter |  | `src/app/(app)/products/sourcing` |
| Printify catalog draft | Catalog | adapter |  | `src/app/(app)/catalog-draft` |
| Orders & fulfilment | Orders | adapter |  | `src/app/(app)/orders` |
| Analytics & finance import | Analytics | adapter |  | `src/app/(app)/analytics` |
| Connections & go-live | Ops | adapter |  | `src/app/(app)/connections` |
| Caps, niches, ads budget | Ops | adapter |  | `src/app/(app)/settings` |
| Ops status & deep health | Ops | adapter |  | `src/app/api/health/deep` |
| Shop brain & first-sale funnel | Brain | adapter | brain | `src/app/(app)/brain` |
| Brain idea approvals | Brain | adapter | approvals | `src/app/(app)/brain/ideas` |
| Themes over niches | Brain | adapter |  | `src/app/(app)/brain/themes` |
| Artwork upscale & exports | Catalog | adapter |  | `workers/upscaler/server.ts` |
| Cron & GitHub Actions schedules | Pipeline | adapter |  | `.github/workflows/autopilot-cron.yml` |
| Multi-marketplace projection | Catalog | planned |  | `docs/multi-marketplace.md` |
| Multi-shop blueprint | Ops | planned |  | `docs/MASTER_BLUEPRINT.md` |
| Etsy webhooks | Orders | planned |  | `src/app/api/webhooks/etsy` |
| SEO listing rules (skills) | Backlog | planned |  | `etsy-automation-resources/README.md` |
| Measured research (official API) | Backlog | planned |  | `etsy-automation-resources/README.md` |
| Etsy / Printify MCP sidecars | Backlog | planned |  | `etsy-automation-resources/README.md` |
| Fee cross-check | Backlog | planned |  | `etsy-automation-resources/README.md` |
| Compliance checklist | Backlog | planned |  | `etsy-automation-resources/README.md` |

### Agent Control Plane — `agents` (adapter)

Repo: [OmniDash](https://github.com/kaiclean/OmniDash) · Stack: Express · Vite React · SQLite/Postgres · Port: 3100 · Base URL env: `OMNIOS_AGENTS_URL` · Token env: `OMNIOS_AGENTS_TOKEN`

| Feature | Area | Status | Unified into | Source |
| --- | --- | --- | --- | --- |
| Agent runs & task queue | Command | adapter |  | `src/server/api.ts /api/tasks` |
| Risk-tier task approvals | Command | adapter | approvals | `src/agent/core/ApprovalEngine.ts` |
| Automations & alerts | Ops | adapter |  | `src/server/automation-control.ts` |
| Agent routing policy | Ops | adapter |  | `/api/agents/routing-policy` |
| LLM routing & provider health | Fabric | adapter |  | `src/server/llm-runtime-config.ts` |
| Skills & tools catalog | Fabric | adapter |  | `src/agent/skills/implementations` |
| Sub-agent constellation | Fleet | adapter |  | `SubAgentOrchestrator.ts` |
| Fleet war room | Fleet | adapter |  | `src/OmniDashApp.tsx` |
| Roundtable multi-agent chat | Fleet | adapter |  | `src/dashboard/RoundtablePanel.tsx` |
| Cognitive memory & brain graph | Memory | adapter | brain | `src/server/cognitive-memory.ts` |
| Projects & diagnostics | Systems | adapter |  | `config/projects.json` |
| Logs, metrics, doctor | Systems | adapter |  | `src/dashboard/SystemsPanel.tsx` |
| Telegram bots | Channels | adapter |  | `src/claude-agent, src/omni-gpt` |
| iOS companion | Channels | adapter |  | `mobile/ios/OmniDashControl` |
| Vite OmniOS shell (/os) | Retired | planned |  | `src/omnios` |

### Reel Pipeline — `reels` (adapter)

Repo: [HermesClaw](https://github.com/kaiclean/HermesClaw) · Stack: Python FastAPI · SQLite · Port: 8765 · Base URL env: `OMNIOS_REELS_URL` · Token env: `OMNIOS_REELS_TOKEN`

| Feature | Area | Status | Unified into | Source |
| --- | --- | --- | --- | --- |
| Reel import & analysis | Pipeline | adapter |  | `omniclaw/src/omniclaw/instagram.py` |
| Ideas & brainstorm | Pipeline | adapter |  | `omniclaw/src/omniclaw/intelligence.py` |
| Plan approval quorum | Approvals | adapter | approvals | `omniclaw/src/omniclaw/approval.py` |
| Worktree-isolated execution | Pipeline | adapter |  | `omniclaw/src/omniclaw/executor.py` |
| Agents, tasks & rooms | Fleet | adapter |  | `omniclaw/src/omniclaw/agent_service.py` |
| Knowledge base | Memory | adapter | brain | `omniclaw/src/omniclaw/db.py` |
| Host telemetry | Systems | adapter |  | `omniclaw/src/omniclaw/system_telemetry.py` |
| Instagram Graph social | Social | adapter |  | `omniclaw/src/omniclaw/social.py` |
| Neon HUD (static UI) | Retired | planned |  | `omniclaw/src/omniclaw/static` |
| Tauri desktop wrapper | Channels | planned |  | `omniclaw/desktop` |

### Brain Vault — `vault` (adapter)

Repo: [omnigram-brain](https://github.com/kaiclean/omnigram-brain) · Stack: Next.js 15 · Markdown vault · Neon · Port: 3200 · Base URL env: `OMNIOS_VAULT_URL` · Token env: `OMNIOS_VAULT_TOKEN`

| Feature | Area | Status | Unified into | Source |
| --- | --- | --- | --- | --- |
| Vault overview | Vault | adapter |  | `src/app/page.tsx` |
| Vault knowledge graph | Vault | adapter | brain | `src/app/graph` |
| Idea verdicts (kanban) | Approvals | adapter | approvals | `src/app/ideas` |
| Reel notes | Vault | adapter | brain | `src/app/reels` |
| Insights charts | Vault | adapter |  | `src/app/insights` |
| Vault timeline | Vault | adapter |  | `src/app/timeline` |
| Vault search | Vault | adapter |  | `src/app/search` |
| Decision export API | Vault | adapter | brain | `src/app/api/decisions` |

### Produce — `produce` (planned)

Repo: [etsy-automation-resources](https://github.com/kaiclean/etsy-automation-resources) · Stack: Backlog

| Feature | Area | Status | Unified into | Source |
| --- | --- | --- | --- | --- |
| Delivery packs (multi-ratio, ZIP/PDF) | Produce | planned |  | `etsy-automation-resources/README.md` |
| Automated mockups | Produce | planned |  | `etsy-automation-resources/README.md` |
| Background removal & vectorise | Produce | planned |  | `etsy-automation-resources/README.md` |
| Upscaler hardening | Produce | planned |  | `etsy-automation-resources/README.md` |

### Promote — `promote` (planned)

Repo: [etsy-automation-resources](https://github.com/kaiclean/etsy-automation-resources) · Stack: Backlog

| Feature | Area | Status | Unified into | Source |
| --- | --- | --- | --- | --- |
| Pinterest pin queue | Promote | planned | approvals | `etsy-automation-resources/README.md` |
| Pinterest MCP | Promote | planned |  | `etsy-automation-resources/README.md` |
| Instagram promo posts | Promote | planned |  | `HermesClaw social.py` |

### Portfolio — `portfolio` (link)

Repo: [OmniClaw](https://github.com/kaiclean/OmniClaw) · Stack: Next.js 16 · static content · Base URL env: `OMNIOS_PORTFOLIO_URL`

| Feature | Area | Status | Unified into | Source |
| --- | --- | --- | --- | --- |
| KAI//SYSTEMS portfolio | Public | adapter |  | `app/[locale]` |
| Systems & demos | Public | adapter |  | `lib/content/systems.ts` |
| Failure archive | Public | adapter |  | `app/[locale]/failures` |

---

## 3. Overlaps and unification decisions

The three analyses flagged the same duplication from different sides. Decisions:

### 3.1 Three command UIs → one shell

| UI | Decision |
| --- | --- |
| OmniOS shell (Next, Quiet Machine) | **Kept as the only operator UI.** Gains the Command Center, module pages and a palette that indexes every module feature. |
| OmniDash React cockpit (`/omnidash.html`) | Keeps running as the **agent control-plane service**. It is surfaced via its adapter and deep links. Its tabs are mapped to module features, not ported. |
| HermesClaw neon HUD (static, :8765) | Keeps running as the **reel-pipeline service**. HUD marked `planned` (retire) once every screen is surfaced. |
| OmniDash's Vite OmniOS shell (`src/omnios`) | Duplicate of OmniOS. Mapped as `planned` (retire). |

The ⌘K palette (`components/shell/CommandPalette.tsx`) was extended rather
than duplicated: `lib/modules/commands.ts` derives an entry for every module
and every non-native feature from the registry, so a feature added to the
registry is searchable with no other edit.

### 3.2 Four brains → one brain view

| Brain | Role in the unified view |
| --- | --- |
| OmniOS scoped memory (`/brain`) | **Canonical.** Scoped, promotion-gated, the only memory an agent reasons from. |
| omnigram-brain vault | Reel notes, ideas and their verdicts. Read in place. |
| HermesClaw knowledge base | Agent KB and analysed reels. Read in place. |
| OmniDash cognitive memory | Runtime memory and graph. Read in place (count). |
| (Etsy Autopilot shop brain) | Themes and reel-backed ideas. Read in place. |

`/command-center/brain` is a **read-only fan-in**, newest first, with every
item linking back to where it lives. Nothing is copied into OmniOS memory.
Promoting a vault note into a scope without the promotion gate would break
invariant 1 by the back door. Importing selected items through the gate is a
Phase 3 item.

### 3.3 Four approval models (five gates) → one inbox

| Source | Model | Kept semantics |
| --- | --- | --- |
| OmniOS | `tool-gate`: risk tier → `requiresApproval()`, decision recorded before the call runs | Decided **in place** on `/approvals` (unchanged) |
| OmniDash | `task-risk`: RiskClassifier, HIGH/CRITICAL wait; dual-switch auto-approve | Listed and linked; decided in OmniDash |
| HermesClaw | `plan-quorum`: digest-pinned N-of-M votes, any veto wins | Listed with live tally; vetoed plans excluded; decided in HermesClaw |
| omnigram-brain | `idea-verdict`: approve / needs research / reject, P1–P5 | Listed only when the vault has a database (read-only vaults cannot record) |
| Etsy Autopilot | `listing-queue`: swipe approve; publish dry-run until armed twice | Listed as a count; decided in the queue |

The inbox sorts by risk, then recency. **OmniOS gate semantics win:** nothing
applies itself, and a decision is recorded by the system that owns the gate.
That is why the inbox links out instead of approving remotely in Phase 1. A
remote "approve" would need to write who decided and when *before* the call,
in the owning system. That is a Phase 2 adapter capability (`decide()`), and it
must go through the same two-halves rule as `lib/actions/tools.ts`. The
boundary test that forbids new `approval: {` authors still holds: this work
adds none.

### 3.4 Naming collisions

- **OmniClaw** is the public portfolio (Next) here. The Python package inside
  HermesClaw is called "Reel Pipeline" in the shell. OmniDash's `OMNICLAW_*`
  env aliases are not used. OmniOS uses `OMNIOS_*` names only.
- **OmniClaw portfolio is linked, never merged.** Its `CLAUDE.md` forbids
  private OS data, and this module has no token or adapter by design.

---

## 4. Shared auth and data approach

- **One front door.** The browser only ever talks to OmniOS. With
  `OMNIOS_ACCESS_KEY` set, `proxy.ts` puts every Command Center page behind the
  existing HMAC session, with no new exemptions.
- **Server-to-server bearer tokens.** Adapters run only on the server
  (`lib/modules/server.ts` is `server-only`) and present each service's existing
  machine token:

  | Module | OmniOS env (token) | Service-side counterpart |
  | --- | --- | --- |
  | Commerce | `OMNIOS_COMMERCE_TOKEN` | `OMNIGRAM_API_TOKEN` (Etsy Autopilot) |
  | Agents | `OMNIOS_AGENTS_TOKEN` | `OPERATOR_BOOTSTRAP_TOKEN` + `ALLOW_BOOTSTRAP_BEARER_AUTH=true` (OmniDash) |
  | Reels | `OMNIOS_REELS_TOKEN` | `OMNICLAW_API_TOKEN` (HermesClaw; optional on localhost) |
  | Vault | `OMNIOS_VAULT_TOKEN` | `OMNIGRAM_API_TOKEN` (omnigram-brain) |

  Tokens are read from the environment at call time, sent as a header, and
  never put on a snapshot, page prop or log. `tests/modules-adapters.test.ts`
  asserts that no snapshot serialises a token. Moving them into the OmniOS vault
  is Phase 2.
- **Read-only first.** Phase 1 adapters only `GET`. All mutations stay in the
  owning system behind its own auth and gate.
- **No shared database.** Each service keeps its store (OmniOS JSON/SQLite,
  Autopilot PGlite/Neon, OmniDash SQLite/Postgres, HermesClaw SQLite, vault
  markdown + Neon). The shell aggregates at read time and persists nothing
  about modules.
- **Failure is a state.** Every network error, timeout and odd response shape
  is folded into a value by `lib/modules/http.ts`. A page never throws because
  a sibling is down.

---

## 5. Environment variables (names only)

OmniOS (new in this work):

| Name | Purpose |
| --- | --- |
| `OMNIOS_COMMERCE_URL`, `OMNIOS_COMMERCE_TOKEN` | Etsy Autopilot base URL and bearer |
| `OMNIOS_AGENTS_URL`, `OMNIOS_AGENTS_TOKEN` | OmniDash base URL and bearer |
| `OMNIOS_REELS_URL`, `OMNIOS_REELS_TOKEN` | HermesClaw base URL and bearer |
| `OMNIOS_VAULT_URL`, `OMNIOS_VAULT_TOKEN` | omnigram-brain base URL and bearer |
| `OMNIOS_PORTFOLIO_URL` | Public OmniClaw site, for deep links only |
| `OMNIOS_MODULE_DEMO` | `off` replaces demo fallback with em dashes |
| `OMNIOS_MODULE_TIMEOUT_MS` | Per-request adapter timeout (default 1500) |

Existing OmniOS: `OMNIOS_ACCESS_KEY`, `OMNIOS_DATA_DIR`, `OMNIOS_STORE`,
`OMNIOS_SECRET_KEY`, provider keys, Telegram (see `.env.example`).

Service-side names each module needs are listed in the inventories
(`etsy.md`, `omnidash.md`, `omni-others.md`). The ones the run-all script
sets are: `OMNIGRAM_API_TOKEN`, `PORT`, `BIND_HOST`,
`OPERATOR_BOOTSTRAP_TOKEN`, `ALLOW_BOOTSTRAP_BEARER_AUTH`,
`SESSION_SIGNING_SECRET`, `OMNIDASH_AUTONOMOUS_LOOP`, `OMNICLAW_HOST`,
`OMNICLAW_PORT`, `OMNICLAW_API_TOKEN`, `OMNICLAW_DATA_DIR`,
`DASHBOARD_PASSWORD`, `SESSION_SECRET`.

---

## 6. Run everything together

| Service | Repo | Port | Start (what the script runs) |
| --- | --- | --- | --- |
| OmniOS shell | OmniOS | **3000** | `npm run dev` |
| Agent Control Plane | OmniDash | **3100** (default 3000 collides) | `PORT=3100 … npm run dev` |
| Brain Vault | omnigram-brain | **3200** (default 3000 collides) | `npx next dev -p 3200` |
| Commerce | etsy-autopilot-pipeline-mobile | **4317** | `npm run dev` (demo mode, no keys) |
| Reel Pipeline | HermesClaw/omniclaw | **8765** | `.venv/bin/omniclaw serve` |
| (external) Ollama | — | 11434 | optional, for OmniDash / Autopilot LLM roles |

One command, with the sibling repos checked out next to OmniOS:

```bash
# once per repo
(cd ../etsy-autopilot-pipeline-mobile && npm install)
(cd ../OmniDash && npm install)
(cd ../omnigram-brain && npm install)
(cd ../HermesClaw/omniclaw && python3 -m venv .venv && .venv/bin/pip install -e .)

# every time
ops/command-center/run-all.sh                    # all modules
ONLY="commerce vault" ops/command-center/run-all.sh
```

The script generates one throwaway token per run, hands it to both sides of
each adapter, writes per-service logs to `$OMNI_LOG_DIR`
(default `/tmp/omni-command-center`), skips any service whose dependencies are
missing (that module then shows as not configured with demo data), and stops
everything on Ctrl+C.

**docker-compose:** not shipped yet. OmniDash, omnigram-brain and HermesClaw
have Dockerfiles, but OmniOS and Etsy Autopilot do not. A compose file that
can't be built is worse than none, so it is a Phase 2 item.

Standalone (no siblings): `npm run dev` and open `/command-center`. Every
module renders, marked Demo.

---

## 7. Phased roadmap

**Phase 1: shell and read-only adapters (this PR).**
Registry with all 87 features. Four live adapters with health ladder and demo
fallback. Overview, module pages, unified brain, module map, unified approvals
section and palette integration. Run-all script. Tests.

**Phase 2: act through the gate.**
- Adapter `decide()` for OmniDash tasks and HermesClaw plans. The decision is
  recorded in OmniOS (who / when) *and* forwarded with a named approver, before
  anything runs. Etsy listing approve via an Autopilot bearer endpoint (new
  there). Vault verdicts via `POST /api/decide` with a bearer.
- Tokens move from env into the OmniOS vault (`resolveSecrets` at call time).
- Each sibling's MCP surface (Etsy MCP, Printify MCP, OmniDash tools bridge)
  connected through OmniOS Connections so outward actions inherit the tool gate
  and grants.
- docker-compose with Dockerfiles for OmniOS and Etsy Autopilot.
- SSE fan-in (Autopilot `/api/events`, OmniDash `/api/events`, HermesClaw
  `/api/stream`) for live Mission Control.

**Phase 3: one brain, one runtime.**
- Gate-respecting import of selected vault / HermesClaw items into OmniOS
  memory (the promotion check decides).
- Brain graph renders module nodes beside workspace memory.
- OmniDash LLM role-chains and leased loops offered as an OmniOS provider.
- Retire the HermesClaw HUD and OmniDash's Vite OmniOS shell once their
  screens are fully surfaced.

**Phase 4: backlog modules.**
- **Produce:** delivery packs, mockups, transparency, upscaler hardening, on top
  of Autopilot exports.
- **Promote:** Pinterest queue and MCP, Instagram promo through HermesClaw
  social. Every post is an `external` call and waits in the unified inbox.
- Commerce backlog: SEO rules, measured research, fee cross-check, compliance
  checklist, multi-marketplace.

---

## 8. Verification

```bash
npm run typecheck && npm run lint && npm test && npm run build   # = npm run verify
npx vitest run tests/modules-*.test.ts                           # just this work
```

The adapter tests drive every adapter against a fake `fetch`: not-configured,
offline, timeout, 401, 503-with-report, partial refusal, live mapping,
deterministic demo, no token leakage, inbox ordering and brain ordering.
