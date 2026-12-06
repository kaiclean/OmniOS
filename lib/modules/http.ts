/**
 * The one way an adapter talks to a sibling service.
 *
 * Everything that can go wrong with a network call is folded into a value
 * here, so no adapter ever throws into a page render: an unreachable service
 * is a state to draw, not an exception. `fetch`, the environment and the clock
 * arrive through `AdapterContext` so tests drive adapters with fakes instead of
 * sockets.
 *
 * Tokens are read from the environment inside `getJson` and sent as a header;
 * they are never returned, logged or put on a snapshot (invariant 6).
 */

import type { ModuleDefinition } from './types';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface AdapterContext {
  readonly fetch: FetchLike;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Supplied by the caller so demo timestamps are reproducible (invariant 4). */
  readonly now: Date;
  /** Show labelled sample data when a service is not reachable. */
  readonly demo: boolean;
  readonly timeoutMs: number;
}

export type JsonResult<T> =
  | { readonly ok: true; readonly status: number; readonly data: T; readonly latencyMs: number }
  | {
      readonly ok: false;
      readonly status: number | null;
      readonly error: string;
      readonly latencyMs: number;
      /** The JSON body of a non-2xx answer, when there was one. */
      readonly body?: unknown;
    };

/**
 * The configured base URL, or null. Only http(s) survives, so a typo in an env
 * var shows as "not configured" instead of an exotic fetch failure.
 */
export function resolveBaseUrl(
  def: Pick<ModuleDefinition, 'baseUrlEnv'>,
  env: AdapterContext['env'],
): string | null {
  if (!def.baseUrlEnv) return null;
  const raw = env[def.baseUrlEnv]?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return raw.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function hasToken(def: Pick<ModuleDefinition, 'tokenEnv'>, env: AdapterContext['env']): boolean {
  return Boolean(def.tokenEnv && env[def.tokenEnv]?.trim());
}

const clock = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export async function getJson<T>(
  ctx: AdapterContext,
  def: Pick<ModuleDefinition, 'tokenEnv'>,
  baseUrl: string,
  path: string,
): Promise<JsonResult<T>> {
  const started = clock();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ctx.timeoutMs);
  const headers: Record<string, string> = { accept: 'application/json' };
  const token = def.tokenEnv ? ctx.env[def.tokenEnv]?.trim() : undefined;
  if (token) headers.authorization = `Bearer ${token}`;

  try {
    const response = await ctx.fetch(`${baseUrl}${path}`, {
      headers,
      signal: controller.signal,
      cache: 'no-store',
    });
    const latencyMs = Math.round(clock() - started);
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => undefined);
      return {
        ok: false,
        status: response.status,
        error: `HTTP ${response.status}`,
        latencyMs,
        ...(body === undefined ? {} : { body }),
      };
    }
    const data = (await response.json()) as T;
    return { ok: true, status: response.status, data, latencyMs };
  } catch (error) {
    const latencyMs = Math.round(clock() - started);
    const aborted = error instanceof Error && error.name === 'AbortError';
    return {
      ok: false,
      status: null,
      error: aborted ? `No answer within ${ctx.timeoutMs} ms` : 'Unreachable',
      latencyMs,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Narrowing helpers: sibling APIs are untyped JSON, so every read is defensive. */
export function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export function arr(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function obj(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** CHF floats from sibling APIs → integer minor units, the only money OmniOS stores. */
export function chfToMinor(value: unknown): number | null {
  const n = num(value);
  return n === null ? null : Math.round(n * 100);
}
