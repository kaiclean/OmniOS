/**
 * The shape every module adapter shares, and the runner that turns it into a
 * snapshot.
 *
 * An adapter only answers three questions — is the service healthy, what does
 * it say right now, and what would it look like as a demo. The runner owns
 * the rest: env resolution, the not-configured / offline / degraded ladder,
 * and the demo fallback. Keeping that ladder in one place is what makes every
 * module page fail the same honest way.
 */

import { type AdapterContext, type JsonResult, getJson, hasToken, resolveBaseUrl } from './http';
import type {
  BrainItem,
  DataSource,
  HealthState,
  ModuleDefinition,
  ModuleHealth,
  ModuleMetric,
  ModuleSection,
  ModuleSnapshot,
  UnifiedApproval,
} from './types';

export interface AdapterData {
  readonly metrics: readonly ModuleMetric[];
  readonly sections: readonly ModuleSection[];
  readonly approvals: readonly UnifiedApproval[];
  readonly brain: readonly BrainItem[];
  /** Set when some endpoints refused or failed: the module is up but partial. */
  readonly warning?: string;
}

export interface HealthReading {
  readonly state: Extract<HealthState, 'live' | 'degraded'>;
  readonly detail: string;
}

export interface ModuleAdapter {
  readonly def: ModuleDefinition;
  /** A cheap, ideally unauthenticated endpoint. */
  readonly healthPath: string;
  /**
   * Non-2xx statuses whose body is still a health report. Etsy Autopilot
   * answers 503 with every probe listed when one fails — that is a reading,
   * not an outage.
   */
  readonly reportStatuses?: readonly number[];
  readHealth(body: unknown): HealthReading;
  /** Live data. `get` is pre-bound to the base URL and token. */
  load(get: <T>(path: string) => Promise<JsonResult<T>>, baseUrl: string): Promise<AdapterData>;
  /** Deterministic sample data, labelled simulated. */
  demo(now: Date, baseUrl: string | null): AdapterData;
}

/** The same labels as the demo, every value an em dash: absence, not zero. */
export function blankFrom(data: AdapterData): AdapterData {
  return {
    metrics: data.metrics.map((m) => ({ ...m, value: null })),
    sections: data.sections.map((s) => ({ ...s, rows: [] })),
    approvals: [],
    brain: [],
  };
}

export async function runAdapter(adapter: ModuleAdapter, ctx: AdapterContext): Promise<ModuleSnapshot> {
  const { def } = adapter;
  const baseUrl = resolveBaseUrl(def, ctx.env);
  const checkedAt = ctx.now.toISOString();

  const fallback = (health: ModuleHealth): ModuleSnapshot => {
    const demo = adapter.demo(ctx.now, baseUrl);
    const source: DataSource = ctx.demo ? 'demo' : 'none';
    const { warning: _warning, ...data } = ctx.demo ? demo : blankFrom(demo);
    return { moduleId: def.id, health, source, baseUrl, ...data };
  };

  if (!baseUrl) {
    return fallback({
      state: 'not-configured',
      detail: def.baseUrlEnv ? `Set ${def.baseUrlEnv} to connect.` : 'No service to connect.',
      latencyMs: null,
      checkedAt,
      configured: false,
    });
  }

  const raw = await getJson<unknown>(ctx, def, baseUrl, adapter.healthPath);
  const probe =
    !raw.ok && raw.status !== null && raw.body !== undefined && adapter.reportStatuses?.includes(raw.status)
      ? { ok: true as const, status: raw.status, data: raw.body, latencyMs: raw.latencyMs }
      : raw;
  if (!probe.ok) {
    // A non-2xx answer still proves something is listening; a 401 in particular
    // means "up, but our token is wrong" — worth saying differently from "down".
    const reachable = probe.status !== null;
    const tokenNote = def.tokenEnv && !hasToken(def, ctx.env) ? ` Set ${def.tokenEnv}.` : '';
    return fallback({
      state: reachable ? 'degraded' : 'offline',
      detail: reachable
        ? `Health check answered ${probe.error}.${probe.status === 401 ? ` Token refused.${tokenNote}` : ''}`
        : `${probe.error} at ${def.baseUrlEnv}.`,
      latencyMs: probe.latencyMs,
      checkedAt,
      configured: true,
    });
  }

  let reading: HealthReading;
  try {
    reading = adapter.readHealth(probe.data);
  } catch {
    reading = { state: 'degraded', detail: 'Health answer was not in the expected shape.' };
  }

  const get = <T,>(path: string) => getJson<T>(ctx, def, baseUrl, path);
  let data: AdapterData;
  try {
    data = await adapter.load(get, baseUrl);
  } catch {
    data = blankFrom(adapter.demo(ctx.now, baseUrl));
    reading = { state: 'degraded', detail: 'Reachable, but its data could not be read.' };
  }
  if (data.warning) {
    reading = { state: 'degraded', detail: data.warning };
  }
  const { warning: _warning, ...rest } = data;

  return {
    moduleId: def.id,
    health: { ...reading, latencyMs: probe.latencyMs, checkedAt, configured: true },
    source: 'live',
    baseUrl,
    ...rest,
  };
}

/** Minutes before `now`, as ISO — demo timestamps move with the clock but never shuffle. */
export function ago(now: Date, minutes: number): string {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}
