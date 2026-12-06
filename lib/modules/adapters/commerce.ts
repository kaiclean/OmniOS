/**
 * Commerce — the Etsy Autopilot pipeline (port 4317).
 *
 * Reads only the two endpoints Autopilot exposes to agents with a bearer token
 * (`OMNIGRAM_API_TOKEN` on its side, `OMNIOS_COMMERCE_TOKEN` here): deep
 * health and the non-secret operational status. Everything session-gated
 * (queue, products, orders) is reached by deep link, so the listing gate keeps
 * recording its decisions where it always has.
 */

import { formatMinorAmount } from '@/lib/format';
import { type AdapterData, type ModuleAdapter, ago } from '../adapter';
import { arr, chfToMinor, num, obj, str } from '../http';
import { deepLink, moduleById } from '../registry';
import type { ModuleDefinition, ModuleRow } from '../types';

const def = moduleById('commerce') as ModuleDefinition;

const STAGES = [
  { id: 'hot', label: 'Hot signals', detail: 'Dated demand signals' },
  { id: 'research', label: 'Research', detail: 'Seeds, demand CSV, Etsy competition, Trends' },
  { id: 'design', label: 'Design', detail: 'Image providers + quality / vision gates' },
  { id: 'listing', label: 'Listing', detail: 'LLM copy, fees, validator' },
  { id: 'publish', label: 'Publish', detail: 'Dry-run by default; human activate' },
  { id: 'orders', label: 'Orders', detail: 'Receipts, POD status, unmatched linking' },
  { id: 'analytics', label: 'Analytics', detail: 'Counters, rollups, Monday health' },
  { id: 'maintenance', label: 'Maintenance', detail: 'Webhooks, backfill, sourcing quotes' },
] as const;

function stageRows(baseUrl: string | null): ModuleRow[] {
  return STAGES.map((stage) => ({
    id: stage.id,
    primary: stage.label,
    secondary: stage.detail,
    meta: 'Run from the cockpit',
    ...(deepLink(baseUrl, '/pipeline') ? { href: deepLink(baseUrl, '/pipeline') } : {}),
  }));
}

const toneFor = (status: string | null): ModuleRow['tone'] =>
  status === 'ok' ? 'ok' : status === 'warn' ? 'warn' : status === 'fail' ? 'deny' : 'neutral';

function shape(input: {
  listings: number | null;
  drafts: number | null;
  orders: number | null;
  designs: number | null;
  spentToday: number | null;
  dailyCap: number | null;
  publishMode: string | null;
  probes: ModuleRow[];
  baseUrl: string | null;
  simulated: boolean;
  at: string | null;
}): AdapterData {
  const { baseUrl, drafts } = input;
  return {
    metrics: [
      { id: 'listings', label: 'Listings', value: input.listings, format: 'number', hint: 'Real (non-demo) listings' },
      { id: 'drafts', label: 'Awaiting approval', value: drafts, format: 'number', hint: 'In the swipe queue' },
      { id: 'orders', label: 'Orders', value: input.orders, format: 'number' },
      { id: 'designs', label: 'Designs', value: input.designs, format: 'number' },
      {
        id: 'ai-spend',
        label: 'AI spend today',
        value: input.spentToday,
        format: 'chf',
        ...(input.dailyCap === null ? {} : { hint: `Cap ${formatMinorAmount(input.dailyCap, 'CHF', { exact: true })}` }),
      },
      { id: 'publish-mode', label: 'Publish mode', value: input.publishMode, format: 'text', hint: 'Dry-run unless armed twice' },
    ],
    sections: [
      { id: 'pipeline', title: 'Pipeline stages', rows: stageRows(baseUrl) },
      { id: 'status', title: 'Deep health probes', rows: input.probes, empty: 'Probes appear when the token is accepted.' },
    ],
    approvals:
      drafts !== null && drafts > 0
        ? [
            {
              id: 'commerce:queue',
              moduleId: 'commerce',
              title: `${drafts} listing ${drafts === 1 ? 'draft' : 'drafts'} awaiting approval`,
              detail: 'Approve, reject or edit in the swipe queue. Publishing stays dry-run until go-live is confirmed twice.',
              model: 'listing-queue',
              risk: 'medium',
              at: input.at,
              ...(deepLink(baseUrl, '/queue') ? { href: deepLink(baseUrl, '/queue') } : {}),
              simulated: input.simulated,
            },
          ]
        : [],
    brain: [],
  };
}

export const commerceAdapter: ModuleAdapter = {
  def,
  healthPath: '/api/health/deep',
  reportStatuses: [503],
  readHealth(body) {
    const overall = str(obj(body).overall);
    if (overall === 'ok') return { state: 'live', detail: 'Every deep-health probe passed.' };
    return { state: 'degraded', detail: `Deep health reports “${overall ?? 'unknown'}”.` };
  },
  async load(get, baseUrl) {
    const [status, deep] = await Promise.all([get<unknown>('/api/brain/status'), get<unknown>('/api/health/deep')]);
    const health = deep.ok ? deep : deep.status === 503 && deep.body !== undefined ? { ok: true as const, data: deep.body } : deep;
    const s = status.ok ? obj(status.data) : {};
    const counts = obj(s.counts);
    const budget = obj(s.budget);
    const probes: ModuleRow[] = health.ok
      ? arr(obj(health.data).probes).map((raw, i) => {
          const p = obj(raw);
          const st = str(p.status);
          return {
            id: str(p.id) ?? `probe-${i}`,
            primary: str(p.name) ?? 'Probe',
            secondary: str(p.detail) ?? '',
            status: st ?? 'unknown',
            tone: toneFor(st),
            ...(num(p.latencyMs) === null ? {} : { meta: `${num(p.latencyMs)} ms` }),
          };
        })
      : [];
    const data = shape({
      listings: num(counts.listings),
      drafts: num(counts.drafts),
      orders: num(counts.orders),
      designs: num(counts.designs),
      spentToday: chfToMinor(budget.aiSpentTodayChf),
      dailyCap: chfToMinor(budget.dailyAiCapChf),
      publishMode: str(s.publishMode),
      probes,
      baseUrl,
      simulated: false,
      at: str(s.at),
    });
    return status.ok ? data : { ...data, warning: `Status endpoint answered ${status.error}; counts unavailable.` };
  },
  demo(now, baseUrl) {
    const data = shape({
      listings: 42,
      drafts: 6,
      orders: 17,
      designs: 128,
      spentToday: 184,
      dailyCap: 500,
      publishMode: 'dry-run',
      probes: [
        { id: 'db', primary: 'Database', secondary: 'PGlite embedded', status: 'ok', tone: 'ok', meta: '3 ms' },
        { id: 'etsy', primary: 'Etsy API', secondary: 'Not connected — demo mode', status: 'skipped', tone: 'neutral' },
        { id: 'printify', primary: 'Printify', secondary: 'Dry-run adapter', status: 'warn', tone: 'warn' },
        { id: 'image', primary: 'Image provider', secondary: 'Mock provider', status: 'ok', tone: 'ok', meta: '12 ms' },
      ],
      baseUrl,
      simulated: true,
      at: ago(now, 35),
    });
    return {
      ...data,
      brain: [
        { id: 'commerce:theme:alpine', moduleId: 'commerce', kind: 'theme', title: 'Alpine minimal posters', detail: 'Theme over niche “alpine” · 9 approved ideas', at: ago(now, 300), ...(deepLink(baseUrl, '/brain/themes') ? { href: deepLink(baseUrl, '/brain/themes') } : {}), simulated: true },
        { id: 'commerce:idea:advent', moduleId: 'commerce', kind: 'idea', title: 'Swiss advent calendar printable', detail: 'Reel-backed idea → keyword brief queued', at: ago(now, 720), ...(deepLink(baseUrl, '/brain/ideas') ? { href: deepLink(baseUrl, '/brain/ideas') } : {}), simulated: true },
      ],
    };
  },
};
