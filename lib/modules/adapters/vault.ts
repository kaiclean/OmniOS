/**
 * Brain Vault — omnigram-brain (port 3200 in the runbook).
 *
 * `/api/health` is public and already carries the vault counts; idea
 * decisions export with a bearer `OMNIGRAM_API_TOKEN` (`OMNIOS_VAULT_TOKEN`
 * here). Without Postgres the vault is read-only and says so, which this
 * adapter passes through rather than smoothing over.
 */

import { type AdapterData, type ModuleAdapter, ago } from '../adapter';
import { arr, num, obj, str } from '../http';
import { deepLink, moduleById } from '../registry';
import type { BrainItem, ModuleDefinition, UnifiedApproval } from '../types';

const def = moduleById('vault') as ModuleDefinition;

interface Decision { id: string; ideaId: string; verdict: string; priority: number | null; at: string | null }

function shape(input: {
  notes: number | null;
  reels: number | null;
  ideas: number | null;
  db: string | null;
  decisions: Decision[] | null;
  baseUrl: string | null;
  simulated: boolean;
  at: string | null;
}): AdapterData {
  const { baseUrl, simulated, decisions } = input;
  const decided = decisions ? new Set(decisions.map((d) => d.ideaId)).size : null;
  const undecided = input.ideas !== null && decided !== null ? Math.max(0, input.ideas - decided) : null;
  const ideasLink = deepLink(baseUrl, '/ideas');

  // A vault without its database cannot record a verdict, so it raises nothing
  // to decide — the count still shows, the inbox stays honest.
  const approvals: UnifiedApproval[] =
    undecided !== null && undecided > 0 && input.db !== 'disabled'
      ? [
          {
            id: 'vault:ideas',
            moduleId: 'vault',
            title: `${undecided} vault ${undecided === 1 ? 'idea has' : 'ideas have'} no verdict`,
            detail: 'Approve, mark needs-research or reject on the ideas board. Verdicts are recorded in the vault database.',
            model: 'idea-verdict',
            risk: 'low',
            at: input.at,
            ...(ideasLink ? { href: ideasLink } : {}),
            simulated,
          },
        ]
      : [];

  const brain: BrainItem[] = (decisions ?? []).slice(0, 6).map((d) => ({
    id: `vault:decision:${d.id}`,
    moduleId: 'vault',
    kind: 'decision',
    title: `${d.ideaId.replace(/[-_]/g, ' ')} — ${d.verdict.replace(/_/g, ' ')}`,
    detail: d.priority === null ? 'Idea verdict' : `Idea verdict · P${d.priority}`,
    at: d.at,
    ...(ideasLink ? { href: ideasLink } : {}),
    simulated,
  }));

  return {
    metrics: [
      { id: 'notes', label: 'Vault notes', value: input.notes, format: 'number' },
      { id: 'reels', label: 'Reel notes', value: input.reels, format: 'number' },
      { id: 'ideas', label: 'Ideas', value: input.ideas, format: 'number' },
      { id: 'undecided', label: 'Ideas without verdict', value: undecided, format: 'number' },
      { id: 'db', label: 'Decision store', value: input.db, format: 'text', hint: 'disabled = read-only vault' },
    ],
    sections: [
      {
        id: 'decisions',
        title: 'Recent idea verdicts',
        rows: (decisions ?? []).slice(0, 10).map((d) => ({
          id: d.id,
          primary: d.ideaId.replace(/[-_]/g, ' '),
          status: d.verdict.replace(/_/g, ' '),
          tone: d.verdict === 'approve' || d.verdict === 'approved' ? 'ok' : d.verdict.startsWith('reject') ? 'deny' : 'warn',
          ...(d.priority === null ? {} : { meta: `P${d.priority}` }),
          ...(d.at ? { at: d.at } : {}),
          ...(ideasLink ? { href: ideasLink } : {}),
        })),
        empty: 'Verdicts appear when the decision token is accepted and the vault has a database.',
      },
    ],
    approvals,
    brain,
  };
}

export const vaultAdapter: ModuleAdapter = {
  def,
  healthPath: '/api/health',
  readHealth(body) {
    const b = obj(body);
    if (b.ok !== true) return { state: 'degraded', detail: 'Vault health did not report ok.' };
    const db = str(b.db);
    if (db === 'error') return { state: 'degraded', detail: 'Vault is up; decision database unreachable.' };
    return { state: 'live', detail: db === 'disabled' ? 'Vault is up, read-only (no database).' : 'Vault and decision store are up.' };
  },
  async load(get, baseUrl) {
    const [health, decisions] = await Promise.all([get<unknown>('/api/health'), get<unknown>('/api/decisions')]);
    const h = health.ok ? obj(health.data) : {};
    return shape({
      notes: num(h.notes),
      reels: num(h.reels),
      ideas: num(h.ideas),
      db: str(h.db),
      decisions: decisions.ok
        ? arr(obj(decisions.data).decisions).map((raw, i) => {
            const d = obj(raw);
            return {
              id: String(d.id ?? i),
              ideaId: str(d.idea_id) ?? 'idea',
              verdict: str(d.verdict) ?? 'unknown',
              priority: num(d.priority),
              at: str(d.created_at),
            };
          })
        : null,
      baseUrl,
      simulated: false,
      at: null,
    });
  },
  demo(now, baseUrl) {
    return shape({
      notes: 134,
      reels: 71,
      ideas: 38,
      db: 'ok',
      decisions: [
        { id: '9', ideaId: 'alpine-poster-bundle', verdict: 'approve', priority: 1, at: ago(now, 50) },
        { id: '8', ideaId: 'gothic-tarot-set', verdict: 'needs_research', priority: 2, at: ago(now, 400) },
        { id: '7', ideaId: 'stream-overlay-pack', verdict: 'reject', priority: 4, at: ago(now, 1300) },
        { id: '6', ideaId: 'birthday-card-printables', verdict: 'approve', priority: 2, at: ago(now, 2900) },
      ],
      baseUrl,
      simulated: true,
      at: ago(now, 50),
    });
  },
};
