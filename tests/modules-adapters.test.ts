import { describe, expect, it } from 'vitest';

import { runAdapter } from '@/lib/modules/adapter';
import { agentsAdapter } from '@/lib/modules/adapters/agents';
import { commerceAdapter } from '@/lib/modules/adapters/commerce';
import { reelsAdapter } from '@/lib/modules/adapters/reels';
import { vaultAdapter } from '@/lib/modules/adapters/vault';
import { collectApprovals, collectBrain, loadAllModules, summarise } from '@/lib/modules/fanout';
import { type AdapterContext, type FetchLike, getJson, resolveBaseUrl } from '@/lib/modules/http';
import { MODULES } from '@/lib/modules/registry';

const NOW = new Date('2026-12-06T12:00:00.000Z');
const TOKEN = 'tok-never-leak-0123456789';

type Route = { status?: number; body?: unknown } | 'throw' | 'hang';

interface Recorded {
  url: string;
  auth: string | undefined;
}

function fakeFetch(routes: Record<string, Route>, calls: Recorded[] = []): FetchLike {
  return async (input, init) => {
    const url = new URL(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url: input, auth: headers.authorization });
    const route = routes[`${url.origin}${url.pathname}`];
    if (route === undefined || route === 'throw') throw new TypeError('fetch failed');
    if (route === 'hang') {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    }
    return new Response(JSON.stringify(route.body ?? {}), {
      status: route.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };
}

function ctx(overrides: Partial<AdapterContext> & { routes?: Record<string, Route>; calls?: Recorded[] } = {}): AdapterContext {
  const { routes = {}, calls, ...rest } = overrides;
  return {
    fetch: fakeFetch(routes, calls),
    env: {},
    now: NOW,
    demo: true,
    timeoutMs: 50,
    ...rest,
  };
}

const C = 'http://commerce.test';
const A = 'http://agents.test';
const R = 'http://reels.test';
const V = 'http://vault.test';

const LIVE_ENV = {
  OMNIOS_COMMERCE_URL: `${C}/`,
  OMNIOS_COMMERCE_TOKEN: TOKEN,
  OMNIOS_AGENTS_URL: A,
  OMNIOS_AGENTS_TOKEN: TOKEN,
  OMNIOS_REELS_URL: R,
  OMNIOS_VAULT_URL: V,
  OMNIOS_VAULT_TOKEN: TOKEN,
};

const LIVE_ROUTES: Record<string, Route> = {
  [`${C}/api/health/deep`]: {
    body: { overall: 'ok', probes: [{ id: 'db', name: 'Database', status: 'ok', detail: 'pglite', latencyMs: 2 }] },
  },
  [`${C}/api/brain/status`]: {
    body: {
      counts: { listings: 10, drafts: 3, orders: 4, designs: 20 },
      budget: { aiSpentTodayChf: 1.25, dailyAiCapChf: 5 },
      publishMode: 'dry-run',
      at: '2026-12-06T11:00:00.000Z',
    },
  },
  [`${A}/api/health`]: { body: { status: 'ok', uptime: 7200 } },
  [`${A}/api/tasks`]: {
    body: {
      tasks: [
        { id: 't1', status: 'awaiting_approval', prompt: 'rm -rf build', executedAt: '2026-12-06T10:00:00.000Z' },
        { id: 't2', status: 'executing', prompt: 'research' },
        { id: 't3', status: 'completed', prompt: 'done' },
      ],
    },
  },
  [`${A}/api/automations/templates`]: { body: { templates: [{ id: 'a1', name: 'Brief', enabled: true }] } },
  [`${A}/api/providers/health`]: { body: { providers: { groq: { healthy: true }, gemini: { healthy: false } } } },
  [`${A}/api/agent-chat/rooms`]: { body: { rooms: [{ id: 'r1', name: 'War room' }] } },
  [`${A}/api/memory/stats`]: { body: { entryCount: 12 } },
  [`${R}/api/health`]: { body: { status: 'ready', components: {} } },
  [`${R}/api/reels`]: { body: [{ id: 'x', caption: 'reel', status: 'analyzed', created_at: '2026-12-05T00:00:00Z' }] },
  [`${R}/api/approvals`]: {
    body: [
      { plan_id: 'p1', title: 'Plan one', status: 'pending', approved_count: 1, required_approvals: 2, vetoed: false },
      { plan_id: 'p2', title: 'Vetoed', status: 'pending', approved_count: 0, required_approvals: 2, vetoed: true },
    ],
  },
  [`${R}/api/agents`]: { body: [{ id: 'g1' }, { id: 'g2' }] },
  [`${R}/api/memory`]: { body: [{ id: 'm1', title: 'Insight', kind: 'insight', created_at: '2026-12-04T00:00:00Z' }] },
  [`${R}/api/system`]: { body: { cpu: { percent: 41 } } },
  [`${V}/api/health`]: { body: { ok: true, notes: 100, reels: 50, ideas: 10, db: 'ok' } },
  [`${V}/api/decisions`]: {
    body: { decisions: [{ id: 1, idea_id: 'alpine', verdict: 'approve', priority: 1, created_at: '2026-12-06T09:00:00Z' }] },
  },
};

const metric = (snap: { metrics: readonly { id: string; value: unknown }[] }, id: string) =>
  snap.metrics.find((m) => m.id === id)?.value;

describe('http layer', () => {
  it('accepts only http(s) base URLs and trims trailing slashes', () => {
    const def = { baseUrlEnv: 'X_URL' };
    expect(resolveBaseUrl(def, { X_URL: 'http://a.test///' })).toBe('http://a.test');
    expect(resolveBaseUrl(def, { X_URL: 'ftp://a.test' })).toBeNull();
    expect(resolveBaseUrl(def, { X_URL: 'not a url' })).toBeNull();
    expect(resolveBaseUrl(def, { X_URL: '   ' })).toBeNull();
    expect(resolveBaseUrl({}, { X_URL: 'http://a.test' })).toBeNull();
  });

  it('sends the bearer token only when one is configured', async () => {
    const calls: Recorded[] = [];
    const routes = { 'http://a.test/x': { body: { ok: true } } };
    await getJson(ctx({ routes, calls, env: { T: TOKEN } }), { tokenEnv: 'T' }, 'http://a.test', '/x');
    await getJson(ctx({ routes, calls }), { tokenEnv: 'T' }, 'http://a.test', '/x');
    expect(calls[0]?.auth).toBe(`Bearer ${TOKEN}`);
    expect(calls[1]?.auth).toBeUndefined();
  });

  it('turns a hang into a timeout value instead of throwing', async () => {
    const result = await getJson(ctx({ routes: { 'http://a.test/x': 'hang' } }), {}, 'http://a.test', '/x');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBeNull();
      expect(result.error).toMatch(/within 50 ms/);
    }
  });
});

describe('adapter health ladder', () => {
  it('is not-configured without a base URL and falls back to labelled demo data', async () => {
    const snap = await runAdapter(commerceAdapter, ctx());
    expect(snap.health.state).toBe('not-configured');
    expect(snap.health.detail).toContain('OMNIOS_COMMERCE_URL');
    expect(snap.source).toBe('demo');
    expect(snap.baseUrl).toBeNull();
    expect(snap.approvals.length).toBeGreaterThan(0);
    expect(snap.approvals.every((a) => a.simulated)).toBe(true);
    expect(snap.brain.every((b) => b.simulated)).toBe(true);
  });

  it('renders absence, not zero, when demo is switched off', async () => {
    const snap = await runAdapter(agentsAdapter, ctx({ demo: false }));
    expect(snap.source).toBe('none');
    expect(snap.metrics.length).toBeGreaterThan(0);
    expect(snap.metrics.every((m) => m.value === null)).toBe(true);
    expect(snap.approvals).toEqual([]);
    expect(snap.sections.every((s) => s.rows.length === 0)).toBe(true);
  });

  it('is offline when configured but nothing answers', async () => {
    const snap = await runAdapter(reelsAdapter, ctx({ env: { OMNIOS_REELS_URL: R } }));
    expect(snap.health.state).toBe('offline');
    expect(snap.health.configured).toBe(true);
    expect(snap.source).toBe('demo');
  });

  it('is degraded with a token hint when the health check is refused', async () => {
    const snap = await runAdapter(
      commerceAdapter,
      ctx({ env: { OMNIOS_COMMERCE_URL: C }, routes: { [`${C}/api/health/deep`]: { status: 401 } } }),
    );
    expect(snap.health.state).toBe('degraded');
    expect(snap.health.detail).toContain('Token refused');
    expect(snap.health.detail).toContain('OMNIOS_COMMERCE_TOKEN');
  });

  it('is degraded but live-sourced when a data endpoint refuses', async () => {
    const snap = await runAdapter(
      agentsAdapter,
      ctx({ env: { OMNIOS_AGENTS_URL: A }, routes: { [`${A}/api/health`]: { body: { status: 'ok' } }, [`${A}/api/tasks`]: { status: 401 } } }),
    );
    expect(snap.health.state).toBe('degraded');
    expect(snap.source).toBe('live');
    expect(metric(snap, 'running')).toBeNull();
  });

  it('reads a 503 deep-health report as degraded, not offline, and still loads live data', async () => {
    const snap = await runAdapter(
      commerceAdapter,
      ctx({
        env: { OMNIOS_COMMERCE_URL: C, OMNIOS_COMMERCE_TOKEN: TOKEN },
        routes: {
          ...LIVE_ROUTES,
          [`${C}/api/health/deep`]: {
            status: 503,
            body: { overall: 'fail', probes: [{ id: 'etsy', name: 'Etsy API', status: 'fail', detail: 'no key' }] },
          },
        },
      }),
    );
    expect(snap.health.state).toBe('degraded');
    expect(snap.health.detail).toContain('fail');
    expect(snap.source).toBe('live');
    expect(metric(snap, 'listings')).toBe(10);
    expect(snap.sections.find((s) => s.id === 'status')?.rows[0]?.tone).toBe('deny');
  });

  it('raises no verdict approval from a read-only vault', async () => {
    const snap = await runAdapter(
      vaultAdapter,
      ctx({
        env: { OMNIOS_VAULT_URL: V, OMNIOS_VAULT_TOKEN: TOKEN },
        routes: {
          [`${V}/api/health`]: { body: { ok: true, notes: 5, reels: 2, ideas: 3, db: 'disabled' } },
          [`${V}/api/decisions`]: { body: { decisions: [], readOnly: true } },
        },
      }),
    );
    expect(snap.health.detail).toContain('read-only');
    expect(metric(snap, 'undecided')).toBe(3);
    expect(snap.approvals).toEqual([]);
  });

  it('produces identical demo snapshots for the same clock', async () => {
    const a = await runAdapter(reelsAdapter, ctx());
    const b = await runAdapter(reelsAdapter, ctx());
    expect(a).toEqual(b);
  });
});

describe('live adapters', () => {
  const live = () => ctx({ env: LIVE_ENV, routes: LIVE_ROUTES });

  it('maps Etsy Autopilot status into metrics and a queue approval', async () => {
    const snap = await runAdapter(commerceAdapter, live());
    expect(snap.health.state).toBe('live');
    expect(snap.source).toBe('live');
    expect(snap.baseUrl).toBe(C);
    expect(metric(snap, 'listings')).toBe(10);
    expect(metric(snap, 'drafts')).toBe(3);
    expect(metric(snap, 'ai-spend')).toBe(125);
    expect(snap.approvals).toHaveLength(1);
    expect(snap.approvals[0]).toMatchObject({ model: 'listing-queue', href: `${C}/queue`, simulated: false });
    expect(snap.sections.find((s) => s.id === 'status')?.rows[0]?.primary).toBe('Database');
  });

  it('surfaces OmniDash tasks waiting on the risk gate', async () => {
    const snap = await runAdapter(agentsAdapter, live());
    expect(metric(snap, 'running')).toBe(1);
    expect(metric(snap, 'awaiting')).toBe(1);
    expect(metric(snap, 'providers')).toBe(1);
    expect(metric(snap, 'uptime')).toBe(2);
    expect(snap.approvals.map((a) => a.title)).toEqual(['rm -rf build']);
    expect(snap.approvals[0]?.model).toBe('task-risk');
  });

  it('keeps vetoed HermesClaw plans out of the inbox', async () => {
    const snap = await runAdapter(reelsAdapter, live());
    expect(metric(snap, 'reels')).toBe(1);
    expect(metric(snap, 'cpu')).toBe(41);
    expect(snap.approvals.map((a) => a.id)).toEqual(['reels:p1']);
    expect(snap.approvals[0]?.detail).toContain('1/2');
    expect(snap.brain.map((b) => b.kind).sort()).toEqual(['memory', 'reel']);
  });

  it('derives undecided vault ideas from counts and decisions', async () => {
    const snap = await runAdapter(vaultAdapter, live());
    expect(metric(snap, 'undecided')).toBe(9);
    expect(snap.approvals[0]).toMatchObject({ model: 'idea-verdict', href: `${V}/ideas` });
    expect(snap.brain[0]?.kind).toBe('decision');
  });

  it('never puts a token on a snapshot', async () => {
    const snaps = await loadAllModules(live());
    expect(JSON.stringify(snaps)).not.toContain(TOKEN);
  });
});

describe('fan-out', () => {
  it('loads one snapshot per module and labels static modules honestly', async () => {
    const snaps = await loadAllModules(ctx());
    expect(snaps.map((s) => s.moduleId)).toEqual(MODULES.map((m) => m.id));
    const byId = Object.fromEntries(snaps.map((s) => [s.moduleId, s]));
    expect(byId.os?.health.state).toBe('native');
    expect(byId.produce?.health.state).toBe('planned');
    expect(byId.portfolio?.health.state).toBe('link');
    expect(byId.commerce?.health.state).toBe('not-configured');
  });

  it('passes the native slice through for the OS module only', async () => {
    const native = {
      metrics: [{ id: 'spaces', label: 'Spaces', value: 3, format: 'number' as const }],
      sections: [],
      approvals: [],
      brain: [],
    };
    const snaps = await loadAllModules(ctx(), native);
    expect(snaps.find((s) => s.moduleId === 'os')?.metrics).toEqual(native.metrics);
    expect(snaps.find((s) => s.moduleId === 'produce')?.metrics).toEqual([]);
  });

  it('merges approvals highest-risk first, then newest', async () => {
    const snaps = await loadAllModules(ctx({ env: LIVE_ENV, routes: LIVE_ROUTES }));
    const inbox = collectApprovals(snaps);
    expect(new Set(inbox.map((a) => a.moduleId))).toEqual(new Set(['commerce', 'agents', 'reels', 'vault']));
    const risks = inbox.map((a) => a.risk);
    expect(risks).toEqual([...risks].sort((x, y) => ['high', 'medium', 'low'].indexOf(x) - ['high', 'medium', 'low'].indexOf(y)));
    expect(inbox.at(-1)?.risk).toBe('low');
  });

  it('merges brains newest first with undated items last', async () => {
    const snaps = await loadAllModules(ctx({ env: LIVE_ENV, routes: LIVE_ROUTES }));
    const brain = collectBrain(snaps);
    const dated = brain.filter((b) => b.at !== null).map((b) => b.at as string);
    expect(dated).toEqual([...dated].sort().reverse());
    expect(brain.findIndex((b) => b.at === null)).toBeGreaterThanOrEqual(dated.length);
  });

  it('summarises the fleet', async () => {
    const summary = summarise(await loadAllModules(ctx()));
    expect(summary).toEqual({ live: 1, demo: 4, offline: 0, notConfigured: 4, planned: 2 });
  });
});
