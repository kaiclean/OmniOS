/**
 * Fan-out: one call per module, merged into the three unified surfaces —
 * the approvals inbox, the brain view and the overview.
 *
 * Pure apart from what `AdapterContext` hands in, so the whole command center
 * is testable against fake services. The native OmniOS slice is passed in by
 * the server loader because it reads the workspace store, which nothing here
 * may import.
 */

import { type AdapterData, runAdapter, type ModuleAdapter } from './adapter';
import { agentsAdapter } from './adapters/agents';
import { commerceAdapter } from './adapters/commerce';
import { reelsAdapter } from './adapters/reels';
import { vaultAdapter } from './adapters/vault';
import type { AdapterContext } from './http';
import { resolveBaseUrl } from './http';
import { MODULES, deepLink } from './registry';
import type {
  BrainItem,
  HealthState,
  ModuleDefinition,
  ModuleId,
  ModuleSnapshot,
  UnifiedApproval,
} from './types';

export const ADAPTERS: Partial<Record<ModuleId, ModuleAdapter>> = {
  commerce: commerceAdapter,
  agents: agentsAdapter,
  reels: reelsAdapter,
  vault: vaultAdapter,
};

/** Modules without a service: native, planned, or linked-only. */
function staticSnapshot(def: ModuleDefinition, ctx: AdapterContext, native: AdapterData | null): ModuleSnapshot {
  const checkedAt = ctx.now.toISOString();
  const baseUrl = resolveBaseUrl(def, ctx.env);
  const state: HealthState = def.kind === 'native' ? 'native' : def.kind === 'link' ? 'link' : 'planned';
  const detail =
    def.kind === 'native'
      ? 'Part of this shell.'
      : def.kind === 'link'
        ? baseUrl
          ? 'Public site, linked only — never merged with private OS data.'
          : `Public site, linked only. Set ${def.baseUrlEnv} to deep-link it.`
        : `On the roadmap — ${def.features.length} planned features.`;

  const linkRows =
    def.kind === 'link'
      ? def.features.map((f) => {
          const href = deepLink(baseUrl, f.path);
          return { id: f.id, primary: f.label, secondary: f.summary, ...(href ? { href } : {}) };
        })
      : [];

  return {
    moduleId: def.id,
    health: { state, detail, latencyMs: null, checkedAt, configured: def.kind === 'native' || baseUrl !== null },
    source: def.kind === 'native' ? 'native' : 'none',
    baseUrl,
    metrics: native?.metrics ?? [],
    sections: native?.sections ?? (linkRows.length > 0 ? [{ id: 'site', title: 'Public pages', rows: linkRows }] : []),
    approvals: native?.approvals ?? [],
    brain: native?.brain ?? [],
  };
}

export async function loadModule(
  def: ModuleDefinition,
  ctx: AdapterContext,
  native: AdapterData | null = null,
): Promise<ModuleSnapshot> {
  const adapter = ADAPTERS[def.id];
  if (adapter && def.kind === 'adapter') return runAdapter(adapter, ctx);
  return staticSnapshot(def, ctx, def.kind === 'native' ? native : null);
}

/** Every module, in parallel. One slow service costs one timeout, not the sum. */
export async function loadAllModules(
  ctx: AdapterContext,
  native: AdapterData | null = null,
  modules: readonly ModuleDefinition[] = MODULES,
): Promise<ModuleSnapshot[]> {
  return Promise.all(modules.map((def) => loadModule(def, ctx, native)));
}

const RISK_ORDER = { high: 0, medium: 1, low: 2 } as const;

const newestFirst = (a: string | null, b: string | null): number => {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? 1 : -1;
};

/** One inbox: highest risk first, then newest. */
export function collectApprovals(snapshots: readonly ModuleSnapshot[]): UnifiedApproval[] {
  return snapshots
    .flatMap((s) => s.approvals)
    .sort((a, b) => RISK_ORDER[a.risk] - RISK_ORDER[b.risk] || newestFirst(a.at, b.at));
}

/** One brain: every module's knowledge, newest first. */
export function collectBrain(snapshots: readonly ModuleSnapshot[]): BrainItem[] {
  return snapshots.flatMap((s) => s.brain).sort((a, b) => newestFirst(a.at, b.at));
}

export interface FleetSummary {
  readonly live: number;
  readonly demo: number;
  readonly offline: number;
  readonly notConfigured: number;
  readonly planned: number;
}

export function summarise(snapshots: readonly ModuleSnapshot[]): FleetSummary {
  let live = 0;
  let demo = 0;
  let offline = 0;
  let notConfigured = 0;
  let planned = 0;
  for (const s of snapshots) {
    if (s.health.state === 'live' || s.health.state === 'native' || s.health.state === 'degraded') live += 1;
    if (s.health.state === 'offline') offline += 1;
    if (s.health.state === 'not-configured') notConfigured += 1;
    if (s.health.state === 'planned') planned += 1;
    if (s.source === 'demo') demo += 1;
  }
  return { live, demo, offline, notConfigured, planned };
}
