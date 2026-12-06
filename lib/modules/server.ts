import 'server-only';

/**
 * The server-side door to the command center: real `fetch`, the process
 * environment, the wall clock, and the native OmniOS slice read from the store.
 *
 * Aggregating across spaces is allowed here for the same reason it is on
 * /approvals: this is the founder's own dashboard, assembled for their own
 * question, and nothing under `lib/ai/` imports it.
 */

import { pendingApprovals } from '@/lib/actions/tools';
import { CAPABILITIES } from '@/lib/capabilities/registry';
import { loadSpaces, overviewSnapshot } from '@/lib/data/aggregate';
import type { AdapterData } from './adapter';
import { collectApprovals, loadAllModules, loadModule } from './fanout';
import type { AdapterContext } from './http';
import { MODULES, moduleById } from './registry';
import type { BrainItem, ModuleSnapshot, UnifiedApproval } from './types';

const DEFAULT_TIMEOUT_MS = 1500;

export function serverContext(now: Date = new Date()): AdapterContext {
  const timeout = Number(process.env.OMNIOS_MODULE_TIMEOUT_MS);
  return {
    fetch: (input, init) => fetch(input, init),
    env: process.env,
    now,
    demo: process.env.OMNIOS_MODULE_DEMO !== 'off',
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
  };
}

async function nativeSlice(now: Date): Promise<AdapterData> {
  const [spaces, snapshot, pending] = await Promise.all([loadSpaces(), overviewSnapshot(now), pendingApprovals()]);

  const approvals: UnifiedApproval[] = pending.map((entry) => ({
    id: `os:${entry.call.id}`,
    moduleId: 'os',
    title: entry.toolLabel ?? entry.call.toolId,
    detail: `${entry.spaceLabel} · ${entry.call.risk} call stopped by the tool gate.`,
    model: 'tool-gate',
    risk: entry.call.risk === 'destructive' || entry.call.risk === 'external' ? 'high' : 'medium',
    at: entry.call.at,
    href: '/approvals',
    simulated: false,
  }));

  const brain: BrainItem[] = spaces
    .flatMap((space) =>
      space.data.memory.map((m) => ({
        id: `os:memory:${m.id}`,
        moduleId: 'os' as const,
        kind: 'memory' as const,
        title: m.text.length > 110 ? `${m.text.slice(0, 107)}…` : m.text,
        detail: `${space.label} · ${m.kind}`,
        at: m.updatedAt,
        href: '/brain',
        simulated: false,
      })),
    )
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 8);

  const memoryCount = spaces.reduce((sum, s) => sum + s.data.memory.length, 0);

  return {
    metrics: [
      { id: 'spaces', label: 'Spaces', value: spaces.length, format: 'number' },
      { id: 'capabilities', label: 'Capabilities', value: CAPABILITIES.length, format: 'number' },
      { id: 'approvals', label: 'Tool calls waiting', value: approvals.length, format: 'number', hint: 'Gate: destructive & external' },
      { id: 'tasks-open', label: 'Open tasks', value: snapshot.tasksOpen, format: 'number' },
      { id: 'upgrades', label: 'Upgrades awaiting', value: snapshot.upgradesAwaiting, format: 'number' },
      { id: 'memory', label: 'Memory records', value: memoryCount, format: 'number' },
    ],
    sections: [],
    approvals,
    brain,
  };
}

export async function loadCommandCenter(): Promise<ModuleSnapshot[]> {
  const ctx = serverContext();
  return loadAllModules(ctx, await nativeSlice(ctx.now));
}

export async function loadOneModule(id: string): Promise<ModuleSnapshot | null> {
  const def = moduleById(id);
  if (!def) return null;
  const ctx = serverContext();
  return loadModule(def, ctx, def.kind === 'native' ? await nativeSlice(ctx.now) : null);
}

/**
 * Approvals held by the sibling services only — /approvals already renders the
 * native tool gate with its own decide buttons, so it must not appear twice.
 */
export async function loadModuleApprovals(): Promise<{ approvals: UnifiedApproval[]; snapshots: ModuleSnapshot[] }> {
  const snapshots = await loadAllModules(serverContext(), null, MODULES.filter((m) => m.kind === 'adapter'));
  return { approvals: collectApprovals(snapshots), snapshots };
}
