/**
 * Agent Control Plane — OmniDash `server.ts` (port 3100 in the runbook, its
 * own default 3000 collides with OmniOS).
 *
 * `/api/health` is open; everything else needs the operator session or, when
 * OmniDash runs with `ALLOW_BOOTSTRAP_BEARER_AUTH=true`, its bootstrap token
 * as a bearer (`OMNIOS_AGENTS_TOKEN` here). Approve/reject stays in OmniDash:
 * its ApprovalEngine records who decided, and the inbox links there.
 */

import { type AdapterData, type ModuleAdapter, ago } from '../adapter';
import { arr, num, obj, str } from '../http';
import { deepLink, moduleById } from '../registry';
import type { BrainItem, ModuleDefinition, ModuleRow, UnifiedApproval } from '../types';

const def = moduleById('agents') as ModuleDefinition;
const COCKPIT = '/omnidash.html';

interface TaskLike {
  id: string;
  status: string;
  title: string;
  at: string | null;
}

function taskFrom(raw: unknown, i: number): TaskLike {
  const t = obj(raw);
  const first = arr(t.logs).find((line) => typeof line === 'string');
  return {
    id: str(t.id) ?? `task-${i}`,
    status: str(t.status) ?? 'unknown',
    title: str(t.prompt) ?? str(t.title) ?? str(t.goal) ?? (typeof first === 'string' ? first : 'Agent task'),
    at: str(t.executedAt) ?? str(t.createdAt) ?? null,
  };
}

const RUNNING = new Set(['queued', 'pending', 'planning', 'executing', 'verifying']);

function shape(input: {
  tasks: TaskLike[] | null;
  automations: Array<{ id: string; name: string; enabled: boolean | null }> | null;
  providers: Array<{ id: string; healthy: boolean | null }> | null;
  rooms: Array<{ id: string; name: string }> | null;
  memoryEntries: number | null;
  uptimeSec: number | null;
  baseUrl: string | null;
  simulated: boolean;
}): AdapterData {
  const { tasks, baseUrl, simulated } = input;
  const link = deepLink(baseUrl, COCKPIT);
  const withLink = link ? { href: link } : {};
  const awaiting = tasks?.filter((t) => t.status === 'awaiting_approval') ?? null;

  const approvals: UnifiedApproval[] = (awaiting ?? []).map((t) => ({
    id: `agents:${t.id}`,
    moduleId: 'agents',
    title: t.title,
    detail: 'HIGH/CRITICAL risk task stopped by the ApprovalEngine.',
    model: 'task-risk',
    risk: 'high',
    at: t.at,
    ...withLink,
    simulated,
  }));

  const taskRows: ModuleRow[] = (tasks ?? []).slice(0, 8).map((t) => ({
    id: t.id,
    primary: t.title,
    status: t.status.replace(/_/g, ' '),
    tone: t.status === 'completed' ? 'ok' : t.status === 'failed' ? 'deny' : t.status === 'awaiting_approval' ? 'warn' : 'info',
    ...(t.at ? { at: t.at } : {}),
    ...withLink,
  }));

  const brain: BrainItem[] =
    input.memoryEntries === null
      ? []
      : [
          {
            id: 'agents:memory',
            moduleId: 'agents',
            kind: 'memory',
            title: `${input.memoryEntries} runtime memory entries`,
            detail: 'OmniDash cognitive store (preferences, graph, Obsidian docs).',
            at: null,
            ...withLink,
            simulated,
          },
        ];

  return {
    metrics: [
      { id: 'running', label: 'Running tasks', value: tasks ? tasks.filter((t) => RUNNING.has(t.status)).length : null, format: 'number' },
      { id: 'awaiting', label: 'Awaiting approval', value: awaiting ? awaiting.length : null, format: 'number', hint: 'Risk-tier gate' },
      { id: 'automations', label: 'Automations', value: input.automations ? input.automations.length : null, format: 'number' },
      {
        id: 'providers',
        label: 'Healthy LLM providers',
        value: input.providers ? input.providers.filter((p) => p.healthy !== false).length : null,
        format: 'number',
        ...(input.providers ? { hint: `of ${input.providers.length}` } : {}),
      },
      { id: 'rooms', label: 'Roundtable rooms', value: input.rooms ? input.rooms.length : null, format: 'number' },
      { id: 'uptime', label: 'Uptime (h)', value: input.uptimeSec === null ? null : Math.round(input.uptimeSec / 360) / 10, format: 'number' },
    ],
    sections: [
      { id: 'tasks', title: 'Recent agent runs', rows: taskRows, empty: 'No tasks yet.' },
      {
        id: 'automations',
        title: 'Automation templates',
        rows: (input.automations ?? []).map((a) => ({
          id: a.id,
          primary: a.name,
          status: a.enabled === false ? 'paused' : 'armed',
          tone: a.enabled === false ? 'neutral' : 'ok',
          ...withLink,
        })),
        empty: 'No automation templates.',
      },
      {
        id: 'llm',
        title: 'LLM provider health',
        rows: (input.providers ?? []).map((p) => ({
          id: p.id,
          primary: p.id,
          status: p.healthy === false ? 'tripped' : 'healthy',
          tone: p.healthy === false ? 'deny' : 'ok',
        })),
        empty: 'Provider health appears when the token is accepted.',
      },
      {
        id: 'roundtable',
        title: 'Roundtable rooms',
        rows: (input.rooms ?? []).map((r) => ({ id: r.id, primary: r.name, ...withLink })),
        empty: 'No rooms.',
      },
    ],
    approvals,
    brain,
  };
}

export const agentsAdapter: ModuleAdapter = {
  def,
  healthPath: '/api/health',
  readHealth(body) {
    const b = obj(body);
    if (str(b.status) === 'ok') {
      const uptime = num(b.uptime);
      return { state: 'live', detail: uptime === null ? 'Agent server is up.' : `Agent server up for ${Math.round(uptime / 60)} min.` };
    }
    return { state: 'degraded', detail: `Agent server reports “${str(b.status) ?? 'unknown'}”.` };
  },
  async load(get, baseUrl) {
    const [health, tasks, automations, providers, rooms, memory] = await Promise.all([
      get<unknown>('/api/health'),
      get<unknown>('/api/tasks'),
      get<unknown>('/api/automations/templates'),
      get<unknown>('/api/providers/health'),
      get<unknown>('/api/agent-chat/rooms'),
      get<unknown>('/api/memory/stats'),
    ]);
    const data = shape({
      tasks: tasks.ok ? arr(obj(tasks.data).tasks).map(taskFrom) : null,
      automations: automations.ok
        ? arr(obj(automations.data).templates).map((raw, i) => {
            const a = obj(raw);
            return { id: str(a.id) ?? `auto-${i}`, name: str(a.name) ?? 'Automation', enabled: typeof a.enabled === 'boolean' ? a.enabled : null };
          })
        : null,
      providers: providers.ok
        ? Object.entries(obj(obj(providers.data).providers)).map(([id, raw]) => {
            const p = obj(raw);
            const healthy = typeof p.healthy === 'boolean' ? p.healthy : str(p.state) === 'open' ? false : null;
            return { id, healthy };
          })
        : null,
      rooms: rooms.ok
        ? arr(obj(rooms.data).rooms).map((raw, i) => {
            const r = obj(raw);
            return { id: str(r.id) ?? `room-${i}`, name: str(r.name) ?? str(r.title) ?? 'Room' };
          })
        : null,
      memoryEntries: memory.ok ? num(obj(memory.data).entryCount) : null,
      uptimeSec: health.ok ? num(obj(health.data).uptime) : null,
      baseUrl,
      simulated: false,
    });
    return tasks.ok
      ? data
      : { ...data, warning: `Task API answered ${tasks.error} — set OMNIOS_AGENTS_TOKEN and ALLOW_BOOTSTRAP_BEARER_AUTH=true on OmniDash.` };
  },
  demo(now, baseUrl) {
    return shape({
      tasks: [
        { id: 'T-1042', status: 'awaiting_approval', title: 'Deploy OmniOS preview build to tunnel host', at: ago(now, 12) },
        { id: 'T-1041', status: 'executing', title: 'Audit HermesClaw dependencies for CVEs', at: ago(now, 20) },
        { id: 'T-1040', status: 'completed', title: 'Summarise yesterday’s Etsy pipeline runs', at: ago(now, 95) },
        { id: 'T-1039', status: 'failed', title: 'Refresh Obsidian vault index', at: ago(now, 180) },
        { id: 'T-1038', status: 'awaiting_approval', title: 'Run shell: prune docker images on Mac mini', at: ago(now, 240) },
      ],
      automations: [
        { id: 'daily-brief', name: 'Daily operator brief', enabled: true },
        { id: 'disk-alert', name: 'Disk space alert', enabled: true },
        { id: 'weekly-diag', name: 'Weekly project diagnostics', enabled: false },
      ],
      providers: [
        { id: 'ollama', healthy: true },
        { id: 'groq', healthy: true },
        { id: 'openrouter', healthy: false },
        { id: 'gemini', healthy: true },
      ],
      rooms: [
        { id: 'war-room', name: 'Fleet war room' },
        { id: 'architecture', name: 'Architecture roundtable' },
      ],
      memoryEntries: 214,
      uptimeSec: 3 * 86400 + 4 * 3600,
      baseUrl,
      simulated: true,
    });
  },
};
