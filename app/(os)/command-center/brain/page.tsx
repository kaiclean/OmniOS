import type { Metadata } from 'next';
import Link from 'next/link';

import { BrainList, HealthBadge, SourceMark } from '@/components/command-center/ModuleParts';
import { Icon } from '@/components/ui/Icon';
import { Badge, Empty, Metric, MetricGrid, PageHead, Panel, SectionHead } from '@/components/ui/primitives';
import { formatNumber, pluralise } from '@/lib/format';
import { collectBrain } from '@/lib/modules/fanout';
import { moduleById } from '@/lib/modules/registry';
import { loadCommandCenter } from '@/lib/modules/server';
import type { ModuleId } from '@/lib/modules/types';

export const metadata: Metadata = { title: 'Unified brain' };

const BRAINS: ReadonlyArray<{ id: ModuleId; role: string; href: string }> = [
  { id: 'os', role: 'Canonical. Scoped memory with a promotion gate — the only brain an agent reasons from.', href: '/brain' },
  { id: 'vault', role: 'Reel notes, transcripts, product ideas and their verdicts from the Obsidian vault.', href: '/command-center/vault' },
  { id: 'reels', role: 'HermesClaw knowledge base and analysed reels feeding the idea pipeline.', href: '/command-center/reels' },
  { id: 'agents', role: 'OmniDash runtime memory, cognitive graph and Obsidian bridge for the agent fleet.', href: '/command-center/agents' },
  { id: 'commerce', role: 'Shop brain: themes over niches and reel-backed product ideas.', href: '/command-center/commerce' },
];

/**
 * One brain view over the four brains the analyses found (plus the shop brain).
 *
 * Read-only fan-in: items are shown where they live and link back there.
 * Nothing is copied into OmniOS memory, because a vault note promoted into a
 * scope without the promotion gate would break invariant 1 by the back door.
 */
export default async function UnifiedBrainPage() {
  const snapshots = await loadCommandCenter();
  const items = collectBrain(snapshots);
  const byId = new Map(snapshots.map((s) => [s.moduleId, s]));

  return (
    <>
      <PageHead
        eyebrow="Command Center"
        title="Unified brain"
        lede="Every brain you run, read into one feed. OmniOS scoped memory stays the source of truth; the vault, HermesClaw and OmniDash are read in place and linked back, never copied across scopes."
        actions={
          <Link className="btn btn--secondary btn--sm" href="/brain">
            OmniOS brain graph <Icon name="chevron-right" size={13} />
          </Link>
        }
      />

      <section className="panel" style={{ marginBottom: 'var(--s-8)' }}>
        <div className="panel-body">
          <MetricGrid>
            {BRAINS.map((b) => {
              const def = moduleById(b.id);
              const count = items.filter((i) => i.moduleId === b.id).length;
              return (
                <Metric
                  key={b.id}
                  label={def?.name ?? b.id}
                  value={formatNumber(count)}
                  hint={byId.get(b.id)?.source === 'demo' ? 'Demo items' : 'Recent items'}
                />
              );
            })}
          </MetricGrid>
        </div>
      </section>

      <SectionHead title="Sources" />
      <div className="grid" style={{ marginBottom: 'var(--s-8)' }}>
        <Panel span={12} flush>
          <div className="list">
            {BRAINS.map((b) => {
              const def = moduleById(b.id);
              const snap = byId.get(b.id);
              if (!def) return null;
              return (
                <div key={b.id} className="list-row">
                  <Icon name={def.icon} />
                  <div className="grow">
                    <div className="list-primary">
                      <Link className="link-inline" href={b.href}>
                        {def.name}
                      </Link>{' '}
                      <span className="faint">· {def.repo}</span>
                    </div>
                    <div className="list-secondary">{b.role}</div>
                  </div>
                  <div className="list-meta row" style={{ gap: 'var(--s-2)' }}>
                    {snap ? <SourceMark source={snap.source} /> : null}
                    {snap ? <HealthBadge state={snap.health.state} /> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      <SectionHead title="Newest across every brain" action={<Badge tone="outline">{pluralise(items.length, 'item')}</Badge>} />
      <div className="grid">
        <Panel span={12} flush footer="Undated items (counts and summaries) sort last.">
          {items.length === 0 ? (
            <Empty title="Nothing remembered yet">Memory appears as you work in OmniOS and as connected brains report in.</Empty>
          ) : (
            <BrainList items={items} />
          )}
        </Panel>
      </div>
    </>
  );
}
