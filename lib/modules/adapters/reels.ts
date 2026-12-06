/**
 * Reel Pipeline — HermesClaw's FastAPI command center (port 8765).
 *
 * Auth is optional on HermesClaw: off on localhost by default, a bearer
 * `OMNICLAW_API_TOKEN` when set (sent from `OMNIOS_REELS_TOKEN` here). The
 * plan quorum is the strictest approval model in the family — digest-pinned,
 * N approvals, any veto wins — so the inbox shows its tally and links back
 * rather than casting a vote on anyone's behalf.
 */

import { type AdapterData, type ModuleAdapter, ago } from '../adapter';
import { arr, num, obj, str } from '../http';
import { deepLink, moduleById } from '../registry';
import type { BrainItem, ModuleDefinition, ModuleRow, UnifiedApproval } from '../types';

const def = moduleById('reels') as ModuleDefinition;

interface Reel { id: string; caption: string; status: string; at: string | null }
interface Plan { id: string; title: string; status: string; approved: number; required: number; vetoed: boolean; at: string | null }
interface Memory { id: string; title: string; kind: string; at: string | null }

function shape(input: {
  reels: Reel[] | null;
  plans: Plan[] | null;
  agents: number | null;
  memory: Memory[] | null;
  cpu: number | null;
  baseUrl: string | null;
  simulated: boolean;
}): AdapterData {
  const { baseUrl, simulated } = input;
  const link = deepLink(baseUrl, '/');
  const withLink = link ? { href: link } : {};
  const pending = input.plans?.filter((p) => p.status === 'pending' && !p.vetoed) ?? null;

  const approvals: UnifiedApproval[] = (pending ?? []).map((p) => ({
    id: `reels:${p.id}`,
    moduleId: 'reels',
    title: p.title || 'Untitled plan',
    detail: `Quorum ${p.approved}/${p.required} on the current digest. Execution runs in an isolated worktree once approved.`,
    model: 'plan-quorum',
    risk: 'high',
    at: p.at,
    ...withLink,
    simulated,
  }));

  const brain: BrainItem[] = [
    ...(input.reels ?? []).slice(0, 4).map((r) => ({
      id: `reels:reel:${r.id}`,
      moduleId: 'reels' as const,
      kind: 'reel' as const,
      title: r.caption || 'Saved reel',
      detail: `Status: ${r.status}`,
      at: r.at,
      ...withLink,
      simulated,
    })),
    ...(input.memory ?? []).slice(0, 4).map((m) => ({
      id: `reels:mem:${m.id}`,
      moduleId: 'reels' as const,
      kind: 'memory' as const,
      title: m.title || 'Memory entry',
      detail: `Knowledge base · ${m.kind}`,
      at: m.at,
      ...withLink,
      simulated,
    })),
  ];

  const reelRows: ModuleRow[] = (input.reels ?? []).slice(0, 8).map((r) => ({
    id: r.id,
    primary: r.caption || 'Saved reel',
    status: r.status,
    tone: r.status === 'analyzed' ? 'ok' : r.status === 'failed' ? 'deny' : 'info',
    ...(r.at ? { at: r.at } : {}),
    ...withLink,
  }));

  const planRows: ModuleRow[] = (input.plans ?? []).slice(0, 8).map((p) => ({
    id: p.id,
    primary: p.title || 'Untitled plan',
    secondary: `${p.approved}/${p.required} approvals${p.vetoed ? ' · vetoed' : ''}`,
    status: p.status,
    tone: p.status === 'approved' ? 'ok' : p.vetoed || p.status === 'rejected' ? 'deny' : 'warn',
    ...(p.at ? { at: p.at } : {}),
    ...withLink,
  }));

  return {
    metrics: [
      { id: 'reels', label: 'Reels imported', value: input.reels ? input.reels.length : null, format: 'number' },
      { id: 'analyzed', label: 'Analysed', value: input.reels ? input.reels.filter((r) => r.status === 'analyzed').length : null, format: 'number' },
      { id: 'plans-pending', label: 'Plans awaiting quorum', value: pending ? pending.length : null, format: 'number' },
      { id: 'agents', label: 'Agents', value: input.agents, format: 'number' },
      { id: 'memory', label: 'Knowledge entries', value: input.memory ? input.memory.length : null, format: 'number' },
      { id: 'cpu', label: 'Host CPU', value: input.cpu, format: 'percent' },
    ],
    sections: [
      { id: 'reels', title: 'Recent reels', rows: reelRows, empty: 'No reels imported yet.' },
      { id: 'plan-approvals', title: 'Plans and their quorum', rows: planRows, empty: 'No plans yet.' },
      {
        id: 'memory',
        title: 'Knowledge base',
        rows: (input.memory ?? []).slice(0, 8).map((m) => ({ id: m.id, primary: m.title || 'Memory entry', status: m.kind, ...(m.at ? { at: m.at } : {}) })),
        empty: 'Knowledge base is empty.',
      },
    ],
    approvals,
    brain,
  };
}

export const reelsAdapter: ModuleAdapter = {
  def,
  healthPath: '/api/health',
  readHealth(body) {
    const b = obj(body);
    const status = str(b.status);
    if (status === 'ready') return { state: 'live', detail: 'Every required component is ready.' };
    const missing = Object.entries(obj(b.components))
      .filter(([, c]) => obj(c).ready === false)
      .map(([name]) => name);
    return {
      state: 'degraded',
      detail: missing.length > 0 ? `Up, missing: ${missing.join(', ')}.` : `Reports “${status ?? 'unknown'}”.`,
    };
  },
  async load(get, baseUrl) {
    const [reels, approvals, agents, memory, system] = await Promise.all([
      get<unknown>('/api/reels'),
      get<unknown>('/api/approvals'),
      get<unknown>('/api/agents'),
      get<unknown>('/api/memory?limit=50'),
      get<unknown>('/api/system'),
    ]);
    const data = shape({
      reels: reels.ok
        ? arr(reels.data).map((raw, i) => {
            const r = obj(raw);
            return { id: str(r.id) ?? `reel-${i}`, caption: (str(r.caption) ?? '').slice(0, 120), status: str(r.status) ?? 'unknown', at: str(r.created_at) };
          })
        : null,
      plans: approvals.ok
        ? arr(approvals.data).map((raw, i) => {
            const p = obj(raw);
            return {
              id: str(p.plan_id) ?? `plan-${i}`,
              title: str(p.title) ?? '',
              status: str(p.status) ?? 'pending',
              approved: num(p.approved_count) ?? 0,
              required: num(p.required_approvals) ?? 1,
              vetoed: p.vetoed === true,
              at: str(p.created_at),
            };
          })
        : null,
      agents: agents.ok ? arr(agents.data).length : null,
      memory: memory.ok
        ? arr(memory.data).map((raw, i) => {
            const m = obj(raw);
            return { id: str(m.id) ?? `mem-${i}`, title: str(m.title) ?? '', kind: str(m.kind) ?? 'note', at: str(m.created_at) };
          })
        : null,
      cpu: system.ok ? num(obj(obj(system.data).cpu).percent) ?? num(obj(system.data).cpu_percent) : null,
      baseUrl,
      simulated: false,
    });
    return reels.ok ? data : { ...data, warning: `Reel API answered ${reels.error} — check OMNIOS_REELS_TOKEN.` };
  },
  demo(now, baseUrl) {
    return shape({
      reels: [
        { id: 'r-88', caption: 'Minimal alpine line-art poster process', status: 'analyzed', at: ago(now, 45) },
        { id: 'r-87', caption: 'How I price digital downloads on Etsy', status: 'analyzed', at: ago(now, 130) },
        { id: 'r-86', caption: 'Gothic tarot card set — Procreate timelapse', status: 'queued', at: ago(now, 210) },
        { id: 'r-85', caption: 'Swiss Christmas market illustration', status: 'failed', at: ago(now, 400) },
      ],
      plans: [
        { id: 'p-21', title: 'Build “alpine poster bundle” listing set', status: 'pending', approved: 1, required: 2, vetoed: false, at: ago(now, 60) },
        { id: 'p-20', title: 'Prototype reel-to-brief automation', status: 'approved', approved: 2, required: 2, vetoed: false, at: ago(now, 1500) },
      ],
      agents: 4,
      memory: [
        { id: 'm-1', title: 'Customers prefer A4 + A3 in one pack', kind: 'insight', at: ago(now, 600) },
        { id: 'm-2', title: 'Gothic niche peaks in October', kind: 'note', at: ago(now, 2000) },
      ],
      cpu: 23,
      baseUrl,
      simulated: true,
    });
  },
};
