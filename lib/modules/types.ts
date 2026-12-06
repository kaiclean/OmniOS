/**
 * The module contract for the master command center.
 *
 * OmniOS is the shell; every sibling system (Etsy Autopilot, OmniDash,
 * HermesClaw, omnigram-brain …) plugs in as a module. A module is data — its
 * features, where its service lives, which env vars point at it — plus an
 * adapter that turns that service's HTTP API into one normalised snapshot.
 *
 * Client-safe on purpose: the command palette and the rail read the registry,
 * so nothing in this file may touch the network, the store or `server-only`.
 */

import type { IconName } from '@/components/ui/Icon';

export type ModuleId =
  | 'os'
  | 'commerce'
  | 'agents'
  | 'reels'
  | 'vault'
  | 'produce'
  | 'promote'
  | 'portfolio';

/**
 * - `native`  — part of OmniOS itself; no adapter, no network.
 * - `adapter` — a separate service reached over HTTP through a typed adapter.
 * - `planned` — on the roadmap; registered so it is searchable and honest.
 * - `link`    — deliberately not merged (the public portfolio); linked only.
 */
export type ModuleKind = 'native' | 'adapter' | 'planned' | 'link';

/**
 * Where a feature stands *from the shell's point of view*:
 * - `live`    — works inside OmniOS today.
 * - `adapter` — surfaced through its module adapter (data in the shell when the
 *               service runs, a deep link into the source UI for the rest).
 * - `planned` — not built anywhere yet, or not wired into the shell.
 */
export type FeatureStatus = 'live' | 'adapter' | 'planned';

/** The three cross-module surfaces the analyses asked to collapse into one. */
export type UnifiedSurface = 'approvals' | 'brain' | 'command';

export interface ModuleFeature {
  readonly id: string;
  readonly label: string;
  readonly status: FeatureStatus;
  readonly summary: string;
  /** Group heading on the module page (e.g. "Pipeline", "Brain"). */
  readonly area: string;
  /** Route inside the source system's own UI, joined onto its base URL. */
  readonly path?: string;
  /** Route inside OmniOS, for native features. */
  readonly href?: string;
  /** Where the feature lives in its repo, so the map stays traceable. */
  readonly source?: string;
  readonly keywords?: string;
  /** Which unified surface this feature now feeds, if any. */
  readonly unifiedInto?: UnifiedSurface;
}

export interface ModuleDefinition {
  readonly id: ModuleId;
  readonly name: string;
  readonly tagline: string;
  readonly repo: string;
  readonly repoUrl: string;
  readonly kind: ModuleKind;
  readonly icon: IconName;
  /** Env var holding the service base URL. Names only — values never land here. */
  readonly baseUrlEnv?: string;
  /** Env var holding the bearer token the adapter presents, if the API needs one. */
  readonly tokenEnv?: string;
  /** The port the service binds by default in the all-services runbook. */
  readonly defaultPort?: number;
  readonly stack: string;
  readonly features: readonly ModuleFeature[];
}

/* ------------------------------------------------------------- runtime --- */

/**
 * - `live`           — reachable and reporting healthy.
 * - `degraded`       — reachable, but the service says something is wrong or
 *                      refused our token.
 * - `offline`        — configured, but nothing answered in time.
 * - `not-configured` — no base URL in the environment.
 * - `native`         — part of OmniOS; always up when this page renders.
 * - `planned` / `link` — no service to check.
 */
export type HealthState = 'live' | 'degraded' | 'offline' | 'not-configured' | 'native' | 'planned' | 'link';

export interface ModuleHealth {
  readonly state: HealthState;
  readonly detail: string;
  /** Round-trip of the health probe; null when nothing was probed. */
  readonly latencyMs: number | null;
  readonly checkedAt: string;
  /** Whether the base URL env var is set. The value itself is never exposed. */
  readonly configured: boolean;
}

/**
 * Where the numbers on screen came from. `demo` data is deterministic sample
 * data shown when the service is not running, and always carries the
 * simulated mark (invariant 5). `none` means demo is switched off and the
 * service is unreachable, so every metric renders as an em dash.
 */
export type DataSource = 'live' | 'demo' | 'native' | 'none';

export type MetricFormat = 'number' | 'chf' | 'percent' | 'text';

export interface ModuleMetric {
  readonly id: string;
  readonly label: string;
  /** null when the input is missing — rendered as an em dash, never 0. */
  readonly value: number | string | null;
  readonly format: MetricFormat;
  readonly hint?: string;
}

export interface ModuleRow {
  readonly id: string;
  readonly primary: string;
  readonly secondary?: string;
  readonly meta?: string;
  /** ISO timestamp, rendered relative to now by the page. */
  readonly at?: string;
  readonly status?: string;
  readonly tone?: 'ok' | 'warn' | 'deny' | 'info' | 'neutral';
  /** Absolute link into the source UI, already joined onto the base URL. */
  readonly href?: string;
}

export interface ModuleSection {
  /** Matches a feature id so the palette's `#anchor` lands on it. */
  readonly id: string;
  readonly title: string;
  readonly rows: readonly ModuleRow[];
  readonly empty?: string;
}

/**
 * One approval from any system, normalised. The inbox lists them together but
 * a decision is still recorded by the system that owns the gate — OmniOS links
 * there instead of deciding on its behalf (see docs/MASTER_COMMAND_CENTER.md).
 */
export interface UnifiedApproval {
  readonly id: string;
  readonly moduleId: ModuleId;
  readonly title: string;
  readonly detail: string;
  /** The source system's own approval vocabulary, kept for traceability. */
  readonly model: 'tool-gate' | 'listing-queue' | 'task-risk' | 'plan-quorum' | 'idea-verdict';
  readonly risk: 'low' | 'medium' | 'high';
  readonly at: string | null;
  readonly href?: string;
  readonly simulated: boolean;
}

export interface BrainItem {
  readonly id: string;
  readonly moduleId: ModuleId;
  readonly kind: 'note' | 'reel' | 'idea' | 'insight' | 'decision' | 'memory' | 'theme';
  readonly title: string;
  readonly detail?: string;
  readonly at: string | null;
  readonly href?: string;
  readonly simulated: boolean;
}

export interface ModuleSnapshot {
  readonly moduleId: ModuleId;
  readonly health: ModuleHealth;
  readonly source: DataSource;
  readonly metrics: readonly ModuleMetric[];
  readonly sections: readonly ModuleSection[];
  readonly approvals: readonly UnifiedApproval[];
  readonly brain: readonly BrainItem[];
  /** Base URL for deep links, only when configured. Never a token. */
  readonly baseUrl: string | null;
}
