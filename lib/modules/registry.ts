/**
 * The module registry — every feature of every sibling repo, mapped to one
 * module of the command center with an honest status.
 *
 * This is data, like `lib/capabilities/registry.ts`: the command center pages,
 * the ⌘K palette and the module map document all read from here. Adding a
 * feature is one entry; if a second file needed editing, the abstraction leaked.
 *
 * Client-safe: no I/O, no env reads, no `server-only`.
 */

import type { FeatureStatus, ModuleDefinition, ModuleFeature, ModuleId } from './types';

const GH = 'https://github.com/kaiclean';

/* --------------------------------------------------------------- OmniOS --- */

const OS_FEATURES: readonly ModuleFeature[] = [
  { id: 'home', label: 'Home', area: 'Shell', status: 'live', href: '/', summary: 'Today across every space.', source: 'app/(os)/page.tsx' },
  { id: 'mission-control', label: 'Mission Control', area: 'Shell', status: 'live', href: '/mission-control', summary: 'Live activity and pending decisions.', source: 'app/(os)/mission-control' },
  { id: 'command-palette', label: 'Command palette (⌘K)', area: 'Shell', status: 'live', href: '/command-center', summary: 'Jump to any feature in any module.', source: 'components/shell/CommandPalette.tsx', unifiedInto: 'command', keywords: 'cmd k search jump' },
  { id: 'companies', label: 'Companies & Company HQ', area: 'Spaces', status: 'live', href: '/companies', summary: 'Company list, DNA, room, team, capabilities.', source: 'app/(os)/companies' },
  { id: 'life', label: 'Personal HQ', area: 'Spaces', status: 'live', href: '/life', summary: 'Private life space with its own capabilities.', source: 'app/(os)/life' },
  { id: 'capabilities', label: 'Capability registry', area: 'Spaces', status: 'live', href: '/capabilities/strategy', summary: '17 capabilities, rendered per space.', source: 'lib/capabilities/registry.ts' },
  { id: 'assistant', label: 'Executive Assistant', area: 'Intelligence', status: 'live', href: '/assistant', summary: 'One front door: specialists, tool loop, slash commands.', source: 'lib/ai/assistant.ts', unifiedInto: 'command' },
  { id: 'brain', label: 'Brain — scoped memory & graph', area: 'Intelligence', status: 'live', href: '/brain', summary: 'Scoped memory, promotion gate, three.js graph.', source: 'app/(os)/brain', unifiedInto: 'brain' },
  { id: 'intelligence', label: 'Intelligence Center', area: 'Intelligence', status: 'live', href: '/intelligence', summary: 'Discoveries, learning reports, safe upgrade pipeline.', source: 'app/(os)/intelligence' },
  { id: 'approvals', label: 'Approvals — tool gate & grants', area: 'Safety', status: 'live', href: '/approvals', summary: 'Destructive and external calls wait for a recorded decision.', source: 'lib/approvals/decide.ts', unifiedInto: 'approvals' },
  { id: 'automations', label: 'Automations', area: 'Systems', status: 'live', href: '/automations', summary: 'Arming, runs; external steps refuse to run.', source: 'app/(os)/automations' },
  { id: 'connections', label: 'Connections — MCP, vault, Telegram', area: 'Systems', status: 'live', href: '/connections', summary: 'MCP servers, encrypted secrets, Telegram approvals.', source: 'app/(os)/connections' },
  { id: 'factory', label: 'Product Factory', area: 'Systems', status: 'live', href: '/factory', summary: 'Idea → product plan.', source: 'app/(os)/factory' },
  { id: 'studio', label: 'Creative Studio', area: 'Systems', status: 'live', href: '/studio', summary: 'Briefs and assets (generation is simulated).', source: 'app/(os)/studio' },
  { id: 'finance', label: 'Finance Center', area: 'Systems', status: 'live', href: '/finance', summary: 'Company and personal money kept apart.', source: 'app/(os)/finance' },
  { id: 'timeline', label: 'Timeline', area: 'Systems', status: 'live', href: '/timeline', summary: 'Cross-space audit trail.', source: 'app/(os)/timeline' },
  { id: 'security', label: 'Security Center', area: 'Safety', status: 'live', href: '/security', summary: 'Gate, grants, vault threat model.', source: 'app/(os)/security' },
  { id: 'settings', label: 'Settings & data editor', area: 'Systems', status: 'live', href: '/settings', summary: 'Settings, raw data, reset.', source: 'app/(os)/settings' },
];

/* ------------------------------------------------------- Etsy Autopilot --- */

const COMMERCE_FEATURES: readonly ModuleFeature[] = [
  { id: 'home', label: 'Shop home — KPIs & next actions', area: 'Overview', status: 'adapter', path: '/', summary: 'KPIs, next actions, ops cards, hot-today, alerts.', source: 'src/app/(app)/page.tsx' },
  { id: 'pipeline', label: 'Pipeline cockpit', area: 'Pipeline', status: 'adapter', path: '/pipeline', summary: 'Stage cards and run controls: hot, research, design, listing, publish, orders, analytics, maintenance.', source: 'src/app/(app)/pipeline', keywords: 'stages run research design listing publish' },
  { id: 'pipeline-live', label: 'Live stage logs', area: 'Pipeline', status: 'adapter', path: '/pipeline/live', summary: 'Streaming stage logs (SSE).', source: 'src/app/api/pipeline/live' },
  { id: 'box', label: 'Box job queue', area: 'Pipeline', status: 'adapter', path: '/pipeline/box', summary: 'Free-hybrid durable job queue and Mac box worker.', source: 'workers/box/worker.ts' },
  { id: 'queue', label: 'Listing approval queue', area: 'Approvals', status: 'adapter', path: '/queue', summary: 'Swipe approve / reject / edit drafted listings.', source: 'src/app/(app)/queue', unifiedInto: 'approvals', keywords: 'swipe approve listing drafts' },
  { id: 'products', label: 'Products & delivery gates', area: 'Catalog', status: 'adapter', path: '/products', summary: 'Listings with delivery and sample gates.', source: 'src/app/(app)/products' },
  { id: 'sourcing', label: 'Supplier sourcing', area: 'Catalog', status: 'adapter', path: '/products/sourcing', summary: 'Compare CH / EU / US POD suppliers.', source: 'src/app/(app)/products/sourcing', keywords: 'printify gelato supplier quote' },
  { id: 'catalog-draft', label: 'Printify catalog draft', area: 'Catalog', status: 'adapter', path: '/catalog-draft', summary: 'Printify catalog draft panel.', source: 'src/app/(app)/catalog-draft' },
  { id: 'orders', label: 'Orders & fulfilment', area: 'Orders', status: 'adapter', path: '/orders', summary: 'Receipts, POD status, unmatched linking.', source: 'src/app/(app)/orders' },
  { id: 'analytics', label: 'Analytics & finance import', area: 'Analytics', status: 'adapter', path: '/analytics', summary: 'Charts, CSV export, seller-export finance evidence.', source: 'src/app/(app)/analytics', keywords: 'revenue charts csv' },
  { id: 'connections', label: 'Connections & go-live', area: 'Ops', status: 'adapter', path: '/connections', summary: 'Provider health, dual-confirm go-live, test connection.', source: 'src/app/(app)/connections' },
  { id: 'settings', label: 'Caps, niches, ads budget', area: 'Ops', status: 'adapter', path: '/settings', summary: 'AI spend caps, niches, ads budget, push, Etsy OAuth.', source: 'src/app/(app)/settings' },
  { id: 'status', label: 'Ops status & deep health', area: 'Ops', status: 'adapter', path: '/status', summary: 'Probe-by-probe health (env presence only, never values).', source: 'src/app/api/health/deep' },
  { id: 'brain', label: 'Shop brain & first-sale funnel', area: 'Brain', status: 'adapter', path: '/brain', summary: 'Idea approvals → keywords/briefs, themes, sessions, reel provenance.', source: 'src/app/(app)/brain', unifiedInto: 'brain' },
  { id: 'brain-ideas', label: 'Brain idea approvals', area: 'Brain', status: 'adapter', path: '/brain/ideas', summary: 'Approve reel-backed product ideas into the pipeline.', source: 'src/app/(app)/brain/ideas', unifiedInto: 'approvals' },
  { id: 'brain-themes', label: 'Themes over niches', area: 'Brain', status: 'adapter', path: '/brain/themes', summary: 'Theme registry: alpine, gothic, christmas, birthday, stream.', source: 'src/app/(app)/brain/themes' },
  { id: 'upscale', label: 'Artwork upscale & exports', area: 'Catalog', status: 'adapter', path: '/products', summary: 'Real-ESRGAN sidecar, multi-ratio exports, mockups.', source: 'workers/upscaler/server.ts' },
  { id: 'cron', label: 'Cron & GitHub Actions schedules', area: 'Pipeline', status: 'adapter', summary: 'Bearer-protected /api/cron/[stage] driven by Actions or Vercel.', source: '.github/workflows/autopilot-cron.yml' },
  { id: 'multi-marketplace', label: 'Multi-marketplace projection', area: 'Catalog', status: 'planned', summary: 'Shopify/Gelato adapters are dry-run only.', source: 'docs/multi-marketplace.md' },
  { id: 'multi-shop', label: 'Multi-shop blueprint', area: 'Ops', status: 'planned', summary: 'Shop registry exists; full blueprint is a proposal.', source: 'docs/MASTER_BLUEPRINT.md' },
  { id: 'etsy-webhooks', label: 'Etsy webhooks', area: 'Orders', status: 'planned', summary: 'Endpoint returns 503 until Etsy supports it.', source: 'src/app/api/webhooks/etsy' },
  { id: 'seo-rules', label: 'SEO listing rules (skills)', area: 'Backlog', status: 'planned', summary: 'etsy-seller-seo-system rules inside Listing + Queue. No scraping.', source: 'etsy-automation-resources/README.md' },
  { id: 'measured-research', label: 'Measured research (official API)', area: 'Backlog', status: 'planned', summary: 'etsy-research-hub style enrichment of the research stage.', source: 'etsy-automation-resources/README.md' },
  { id: 'mcp-sidecars', label: 'Etsy / Printify MCP sidecars', area: 'Backlog', status: 'planned', summary: 'Connected through OmniOS Connections so they inherit the tool gate.', source: 'etsy-automation-resources/README.md' },
  { id: 'fee-crosscheck', label: 'Fee cross-check', area: 'Backlog', status: 'planned', summary: 'Independent fee audit next to analytics.', source: 'etsy-automation-resources/README.md' },
  { id: 'compliance', label: 'Compliance checklist', area: 'Backlog', status: 'planned', summary: 'TMview / Swissreg and AI-disclosure manual checks.', source: 'etsy-automation-resources/README.md' },
];

/* ------------------------------------------------------------- OmniDash --- */

const AGENT_FEATURES: readonly ModuleFeature[] = [
  { id: 'tasks', label: 'Agent runs & task queue', area: 'Command', status: 'adapter', path: '/omnidash.html', summary: 'Planner → executor → verifier tasks with timelines.', source: 'src/server/api.ts /api/tasks', keywords: 'agent run execute' },
  { id: 'task-approvals', label: 'Risk-tier task approvals', area: 'Command', status: 'adapter', path: '/omnidash.html', summary: 'HIGH/CRITICAL tasks wait for approve/reject.', source: 'src/agent/core/ApprovalEngine.ts', unifiedInto: 'approvals' },
  { id: 'automations', label: 'Automations & alerts', area: 'Ops', status: 'adapter', path: '/omnidash.html', summary: 'Automation templates, runs, alert rules, incidents.', source: 'src/server/automation-control.ts' },
  { id: 'routing', label: 'Agent routing policy', area: 'Ops', status: 'adapter', path: '/omnidash.html', summary: 'Which agent handles what; per-agent actions.', source: '/api/agents/routing-policy' },
  { id: 'llm', label: 'LLM routing & provider health', area: 'Fabric', status: 'adapter', path: '/omnidash.html', summary: 'Role chains (ROUTER, CODER, APEX…), circuit breakers, free-first.', source: 'src/server/llm-runtime-config.ts', keywords: 'ollama groq openrouter gemini models' },
  { id: 'skills', label: 'Skills & tools catalog', area: 'Fabric', status: 'adapter', path: '/omnidash.html', summary: '26 TS skills, 10 tool modules, ~125 ECC skills, SkillForge/ToolForge.', source: 'src/agent/skills/implementations' },
  { id: 'subagents', label: 'Sub-agent constellation', area: 'Fleet', status: 'adapter', path: '/omnidash.html', summary: 'alpha-researcher, beta-executioner, omega-critique, sigma-validator, tau-toolsmith + personas.', source: 'SubAgentOrchestrator.ts' },
  { id: 'fleet', label: 'Fleet war room', area: 'Fleet', status: 'adapter', path: '/omnidash.html', summary: 'OmniClaw / ClaudeEngineer / OmniGPT handoffs.', source: 'src/OmniDashApp.tsx' },
  { id: 'roundtable', label: 'Roundtable multi-agent chat', area: 'Fleet', status: 'adapter', path: '/omnidash.html', summary: 'Operator + bots + ECC personas in one room.', source: 'src/dashboard/RoundtablePanel.tsx' },
  { id: 'memory', label: 'Cognitive memory & brain graph', area: 'Memory', status: 'adapter', path: '/omnidash.html', summary: 'Cognitive graph, file atlas, Obsidian sync.', source: 'src/server/cognitive-memory.ts', unifiedInto: 'brain' },
  { id: 'projects', label: 'Projects & diagnostics', area: 'Systems', status: 'adapter', path: '/omnidash.html', summary: 'Multi-project registry with diagnostic scans and fixes.', source: 'config/projects.json' },
  { id: 'systems', label: 'Logs, metrics, doctor', area: 'Systems', status: 'adapter', path: '/omnidash.html', summary: 'Logs, alerts, /api/metrics, /api/doctor.', source: 'src/dashboard/SystemsPanel.tsx' },
  { id: 'telegram-bots', label: 'Telegram bots', area: 'Channels', status: 'adapter', summary: 'OmniAgent, ClaudeEngineer, OmniGPT (separate processes).', source: 'src/claude-agent, src/omni-gpt' },
  { id: 'ios', label: 'iOS companion', area: 'Channels', status: 'adapter', summary: 'SwiftUI Approvals / Tasks / Command / Spaces over the same API.', source: 'mobile/ios/OmniDashControl' },
  { id: 'omnidash-os-shell', label: 'Vite OmniOS shell (/os)', area: 'Retired', status: 'planned', summary: 'Duplicate of OmniOS — retire in favour of this shell.', source: 'src/omnios' },
];

/* ----------------------------------------------------------- HermesClaw --- */

const REEL_FEATURES: readonly ModuleFeature[] = [
  { id: 'reels', label: 'Reel import & analysis', area: 'Pipeline', status: 'adapter', path: '/', summary: 'Import saved Instagram reels, transcribe, analyse frames.', source: 'omniclaw/src/omniclaw/instagram.py', keywords: 'instagram import transcribe' },
  { id: 'ideas', label: 'Ideas & brainstorm', area: 'Pipeline', status: 'adapter', path: '/', summary: 'Evidence-backed ideas from analysed reels.', source: 'omniclaw/src/omniclaw/intelligence.py' },
  { id: 'plan-approvals', label: 'Plan approval quorum', area: 'Approvals', status: 'adapter', path: '/', summary: 'Digest-pinned votes; stale votes never count.', source: 'omniclaw/src/omniclaw/approval.py', unifiedInto: 'approvals' },
  { id: 'execute', label: 'Worktree-isolated execution', area: 'Pipeline', status: 'adapter', path: '/', summary: 'Approved plans execute in an isolated worktree.', source: 'omniclaw/src/omniclaw/executor.py' },
  { id: 'agents', label: 'Agents, tasks & rooms', area: 'Fleet', status: 'adapter', path: '/', summary: 'Agent roster, task lifecycle, multi-agent rooms.', source: 'omniclaw/src/omniclaw/agent_service.py' },
  { id: 'memory', label: 'Knowledge base', area: 'Memory', status: 'adapter', path: '/', summary: 'SQLite memory CRUD (/api/memory).', source: 'omniclaw/src/omniclaw/db.py', unifiedInto: 'brain' },
  { id: 'telemetry', label: 'Host telemetry', area: 'Systems', status: 'adapter', path: '/', summary: 'psutil gauges streamed over SSE.', source: 'omniclaw/src/omniclaw/system_telemetry.py' },
  { id: 'social', label: 'Instagram Graph social', area: 'Social', status: 'adapter', path: '/', summary: 'Account insights, media, publish (approval-gated).', source: 'omniclaw/src/omniclaw/social.py' },
  { id: 'hud', label: 'Neon HUD (static UI)', area: 'Retired', status: 'planned', summary: 'Second command UI — retire once every screen is surfaced here.', source: 'omniclaw/src/omniclaw/static' },
  { id: 'desktop', label: 'Tauri desktop wrapper', area: 'Channels', status: 'planned', summary: 'Scaffold only.', source: 'omniclaw/desktop' },
];

/* -------------------------------------------------------- omnigram-brain --- */

const VAULT_FEATURES: readonly ModuleFeature[] = [
  { id: 'overview', label: 'Vault overview', area: 'Vault', status: 'adapter', path: '/', summary: 'Counts, latest reels, ideas, themes, decisions.', source: 'src/app/page.tsx' },
  { id: 'graph', label: 'Vault knowledge graph', area: 'Vault', status: 'adapter', path: '/graph', summary: '2D/3D force graph over the Obsidian vault.', source: 'src/app/graph', unifiedInto: 'brain' },
  { id: 'ideas', label: 'Idea verdicts (kanban)', area: 'Approvals', status: 'adapter', path: '/ideas', summary: 'Approve / needs research / reject, P1–P5.', source: 'src/app/ideas', unifiedInto: 'approvals' },
  { id: 'reels', label: 'Reel notes', area: 'Vault', status: 'adapter', path: '/reels', summary: 'Thumbnails, filters, transcripts.', source: 'src/app/reels', unifiedInto: 'brain' },
  { id: 'insights', label: 'Insights charts', area: 'Vault', status: 'adapter', path: '/insights', summary: 'Charts over reels and ideas.', source: 'src/app/insights' },
  { id: 'timeline', label: 'Vault timeline', area: 'Vault', status: 'adapter', path: '/timeline', summary: 'Chronological reels and ideas.', source: 'src/app/timeline' },
  { id: 'search', label: 'Vault search', area: 'Vault', status: 'adapter', path: '/search', summary: 'Full vault search.', source: 'src/app/search' },
  { id: 'decisions', label: 'Decision export API', area: 'Vault', status: 'adapter', summary: 'Bearer-token export of idea decisions.', source: 'src/app/api/decisions', unifiedInto: 'brain' },
];

/* ------------------------------------------------------------- backlog --- */

const PRODUCE_FEATURES: readonly ModuleFeature[] = [
  { id: 'delivery-packs', label: 'Delivery packs (multi-ratio, ZIP/PDF)', area: 'Produce', status: 'planned', summary: 'render-and-rise / etsy-image-pipeline patterns on top of existing exports.', source: 'etsy-automation-resources/README.md' },
  { id: 'mockups', label: 'Automated mockups', area: 'Produce', status: 'planned', summary: 'automated_mockups / digital-mockup-tools for clipart niches.', source: 'etsy-automation-resources/README.md' },
  { id: 'transparency', label: 'Background removal & vectorise', area: 'Produce', status: 'planned', summary: 'rembg + vtracer for transparent and vector deliverables.', source: 'etsy-automation-resources/README.md' },
  { id: 'upscale-hardening', label: 'Upscaler hardening', area: 'Produce', status: 'planned', summary: 'Real-ESRGAN service patterns (robertsLando/upscaler).', source: 'etsy-automation-resources/README.md' },
];

const PROMOTE_FEATURES: readonly ModuleFeature[] = [
  { id: 'pinterest-queue', label: 'Pinterest pin queue', area: 'Promote', status: 'planned', summary: 'mgulener/etsy_pinterest blueprint; every pin is an external call and waits for approval.', source: 'etsy-automation-resources/README.md', unifiedInto: 'approvals' },
  { id: 'pinterest-mcp', label: 'Pinterest MCP', area: 'Promote', status: 'planned', summary: 'N-Graves pinterest-mcp connected via OmniOS Connections.', source: 'etsy-automation-resources/README.md' },
  { id: 'instagram-promo', label: 'Instagram promo posts', area: 'Promote', status: 'planned', summary: 'Reuse HermesClaw social publish behind the shell gate.', source: 'HermesClaw social.py' },
];

/* ------------------------------------------------------------ portfolio --- */

const PORTFOLIO_FEATURES: readonly ModuleFeature[] = [
  { id: 'site', label: 'KAI//SYSTEMS portfolio', area: 'Public', status: 'adapter', path: '/en', summary: 'Public evidence-first site. Linked, never merged — it must not carry private OS data.', source: 'app/[locale]' },
  { id: 'systems', label: 'Systems & demos', area: 'Public', status: 'adapter', path: '/en/systems', summary: 'Seven flagship systems with deterministic browser demos.', source: 'lib/content/systems.ts' },
  { id: 'failures', label: 'Failure archive', area: 'Public', status: 'adapter', path: '/en/failures', summary: 'Failure investigations.', source: 'app/[locale]/failures' },
];

export const MODULES: readonly ModuleDefinition[] = [
  {
    id: 'os',
    name: 'OmniOS Core',
    tagline: 'The shell: spaces, capabilities, assistant, gate.',
    repo: 'OmniOS',
    repoUrl: `${GH}/OmniOS`,
    kind: 'native',
    icon: 'crown',
    defaultPort: 3000,
    stack: 'Next.js 16 · React 19 · TypeScript',
    features: OS_FEATURES,
  },
  {
    id: 'commerce',
    name: 'Commerce',
    tagline: 'Etsy Autopilot: research → design → listing → approval → publish → orders.',
    repo: 'etsy-autopilot-pipeline-mobile',
    repoUrl: `${GH}/etsy-autopilot-pipeline-mobile`,
    kind: 'adapter',
    icon: 'coins',
    baseUrlEnv: 'OMNIOS_COMMERCE_URL',
    tokenEnv: 'OMNIOS_COMMERCE_TOKEN',
    defaultPort: 4317,
    stack: 'Next.js 16 · Drizzle · PGlite/Neon',
    features: COMMERCE_FEATURES,
  },
  {
    id: 'agents',
    name: 'Agent Control Plane',
    tagline: 'OmniDash: agent runs, skills, sub-agents, LLM routing, automations, fleet.',
    repo: 'OmniDash',
    repoUrl: `${GH}/OmniDash`,
    kind: 'adapter',
    icon: 'bolt',
    baseUrlEnv: 'OMNIOS_AGENTS_URL',
    tokenEnv: 'OMNIOS_AGENTS_TOKEN',
    defaultPort: 3100,
    stack: 'Express · Vite React · SQLite/Postgres',
    features: AGENT_FEATURES,
  },
  {
    id: 'reels',
    name: 'Reel Pipeline',
    tagline: 'HermesClaw: saved reels → ideas → quorum-approved plans → execution.',
    repo: 'HermesClaw',
    repoUrl: `${GH}/HermesClaw`,
    kind: 'adapter',
    icon: 'sparkle',
    baseUrlEnv: 'OMNIOS_REELS_URL',
    tokenEnv: 'OMNIOS_REELS_TOKEN',
    defaultPort: 8765,
    stack: 'Python FastAPI · SQLite',
    features: REEL_FEATURES,
  },
  {
    id: 'vault',
    name: 'Brain Vault',
    tagline: 'omnigram-brain: Obsidian vault graph, reels, ideas, insights, decisions.',
    repo: 'omnigram-brain',
    repoUrl: `${GH}/omnigram-brain`,
    kind: 'adapter',
    icon: 'brain',
    baseUrlEnv: 'OMNIOS_VAULT_URL',
    tokenEnv: 'OMNIOS_VAULT_TOKEN',
    defaultPort: 3200,
    stack: 'Next.js 15 · Markdown vault · Neon',
    features: VAULT_FEATURES,
  },
  {
    id: 'produce',
    name: 'Produce',
    tagline: 'Delivery files, mockups, transparency — from the resources backlog.',
    repo: 'etsy-automation-resources',
    repoUrl: `${GH}/etsy-automation-resources`,
    kind: 'planned',
    icon: 'factory',
    stack: 'Backlog',
    features: PRODUCE_FEATURES,
  },
  {
    id: 'promote',
    name: 'Promote',
    tagline: 'Pinterest and Instagram promotion — the missing pipeline stage.',
    repo: 'etsy-automation-resources',
    repoUrl: `${GH}/etsy-automation-resources`,
    kind: 'planned',
    icon: 'megaphone',
    stack: 'Backlog',
    features: PROMOTE_FEATURES,
  },
  {
    id: 'portfolio',
    name: 'Portfolio',
    tagline: 'OmniClaw: the public KAI//SYSTEMS site. Linked, not merged.',
    repo: 'OmniClaw',
    repoUrl: `${GH}/OmniClaw`,
    kind: 'link',
    icon: 'book',
    baseUrlEnv: 'OMNIOS_PORTFOLIO_URL',
    stack: 'Next.js 16 · static content',
    features: PORTFOLIO_FEATURES,
  },
];

const BY_ID = new Map(MODULES.map((m) => [m.id, m]));

export function moduleById(id: string): ModuleDefinition | undefined {
  return BY_ID.get(id as ModuleId);
}

export function isModuleId(id: string): id is ModuleId {
  return BY_ID.has(id as ModuleId);
}

export function featureCounts(modules: readonly ModuleDefinition[] = MODULES): Record<FeatureStatus, number> {
  const counts: Record<FeatureStatus, number> = { live: 0, adapter: 0, planned: 0 };
  for (const m of modules) for (const f of m.features) counts[f.status] += 1;
  return counts;
}

/** Where a feature opens: native route, or the module page anchored on it. */
export function featureHref(module: ModuleDefinition, feature: ModuleFeature): string {
  if (feature.href) return feature.href;
  return `/command-center/${module.id}#${feature.id}`;
}

/** Joins a feature's source-UI path onto a configured base URL. */
export function deepLink(baseUrl: string | null, path: string | undefined): string | undefined {
  if (!baseUrl || path === undefined) return undefined;
  return `${baseUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
}
