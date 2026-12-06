import type { Metadata } from 'next';
import Link from 'next/link';

import { ApprovalList, HealthBadge, MiniMetrics, SourceMark } from '@/components/command-center/ModuleParts';
import { Icon } from '@/components/ui/Icon';
import { Badge, Empty, Metric, MetricGrid, PageHead, Panel, SectionHead } from '@/components/ui/primitives';
import { formatNumber, pluralise } from '@/lib/format';
import { collectApprovals, collectBrain, summarise } from '@/lib/modules/fanout';
import { MODULES, featureCounts } from '@/lib/modules/registry';
import { loadCommandCenter } from '@/lib/modules/server';

export const metadata: Metadata = { title: 'Command Center' };

/**
 * The master command center: every sibling system as one module of this
 * shell, each with its health and the few numbers worth glancing at.
 *
 * Every module is loaded in parallel with a short timeout, so a service that
 * is down costs one timeout and renders as "offline" — never a broken page.
 */
export default async function CommandCenterPage() {
  const snapshots = await loadCommandCenter();
  const summary = summarise(snapshots);
  const approvals = collectApprovals(snapshots);
  const brain = collectBrain(snapshots);
  const counts = featureCounts();
  const total = counts.live + counts.adapter + counts.planned;
  const byId = new Map(snapshots.map((s) => [s.moduleId, s]));

  return (
    <>
      <PageHead
        eyebrow="OS"
        title="Command Center"
        lede="Every system you run, plugged into one shell. OmniOS is the frame; commerce, agents, reels and the vault arrive as modules through typed adapters. Anything not running shows clearly labelled demo data instead of a blank."
        actions={
          <>
            <Badge tone="outline">
              <span className="kbd">⌘K</span> jumps to any feature
            </Badge>
            <Link className="btn btn--secondary btn--sm" href="/command-center/map">
              Module map
            </Link>
          </>
        }
      />

      <section className="panel" style={{ marginBottom: 'var(--s-8)' }}>
        <div className="panel-body">
          <MetricGrid>
            <Metric label="Modules up" value={`${summary.live} / ${MODULES.length}`} hint="Built in, live or degraded" />
            <Metric label="On demo data" value={formatNumber(summary.demo)} hint="Service not running or not configured" />
            <Metric label="Offline" value={formatNumber(summary.offline)} hint="Configured, no answer" />
            <Metric label="Approvals waiting" value={formatNumber(approvals.length)} hint="One inbox, every gate" />
            <Metric label="Brain items" value={formatNumber(brain.length)} hint="Fanned in from every brain" />
            <Metric label="Features mapped" value={formatNumber(total)} hint={`${counts.live} live · ${counts.adapter} adapter · ${counts.planned} planned`} />
          </MetricGrid>
        </div>
      </section>

      <SectionHead title="Modules" />
      <div className="capability-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(18rem, 1fr))', marginBottom: 'var(--s-8)' }}>
        {MODULES.map((def) => {
          const snap = byId.get(def.id);
          return (
            <Link key={def.id} className="panel card-link" href={`/command-center/${def.id}`} data-module={def.id}>
              <div className="panel-body stack" style={{ gap: 'var(--s-2)' }}>
                <div className="spread">
                  <span className="eyebrow">{def.repo}</span>
                  {snap ? <HealthBadge state={snap.health.state} /> : null}
                </div>
                <span className="row" style={{ gap: 'var(--s-2)' }}>
                  <Icon name={def.icon} />
                  <span className="panel-title">{def.name}</span>
                  {snap ? <SourceMark source={snap.source} /> : null}
                </span>
                <span className="hint">{def.tagline}</span>
                {snap ? <MiniMetrics metrics={snap.metrics.slice(0, 4)} /> : null}
                <span className="hint">
                  {pluralise(def.features.length, 'feature')}
                  {def.defaultPort ? ` · :${def.defaultPort}` : ''}
                  {snap?.health.latencyMs != null ? ` · ${snap.health.latencyMs} ms` : ''}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <SectionHead
        title="Unified approvals"
        action={
          <Link className="btn btn--ghost btn--sm" href="/approvals">
            Open inbox <Icon name="chevron-right" size={13} />
          </Link>
        }
      />
      <div className="grid" style={{ marginBottom: 'var(--s-8)' }}>
        <Panel
          span={12}
          flush
          footer="Five approval models, one list. Each decision is still recorded by the system that owns the gate — OmniOS links you there rather than deciding on its behalf."
        >
          {approvals.length === 0 ? (
            <Empty title="Nothing waiting anywhere">Tool calls, listing drafts, risky agent tasks, plan quorums and idea verdicts all land here.</Empty>
          ) : (
            <ApprovalList approvals={approvals.slice(0, 6)} />
          )}
        </Panel>
      </div>

      <SectionHead title="What was unified" />
      <div className="grid">
        <Panel span={4} title="One command surface" subtitle="Three command UIs → this shell">
          <p className="prose">
            The OmniDash cockpit and the HermesClaw HUD keep running as services, but you drive them from here: module
            pages, deep links and the <span className="kbd">⌘K</span> palette, which now indexes every feature in every
            module.
          </p>
        </Panel>
        <Panel
          span={4}
          title="One brain view"
          subtitle="Four brains → one feed"
          action={
            <Link className="btn btn--ghost btn--sm" href="/command-center/brain">
              Open
            </Link>
          }
        >
          <p className="prose">
            OmniOS scoped memory stays canonical. The vault, the HermesClaw knowledge base and OmniDash runtime memory are
            read in, newest first, without copying anything across scopes.
          </p>
        </Panel>
        <Panel
          span={4}
          title="One approvals inbox"
          subtitle="Five approval models → one list"
          action={
            <Link className="btn btn--ghost btn--sm" href="/approvals">
              Open
            </Link>
          }
        >
          <p className="prose">
            Tool gate, listing queue, risk-tier tasks, plan quorum and idea verdicts sorted by risk. OmniOS semantics apply:
            nothing applies itself, and every decision is recorded where it is made.
          </p>
        </Panel>
      </div>
    </>
  );
}
