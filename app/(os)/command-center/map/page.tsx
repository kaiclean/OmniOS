import type { Metadata } from 'next';
import Link from 'next/link';

import { Icon } from '@/components/ui/Icon';
import { Badge, Metric, MetricGrid, PageHead, Panel } from '@/components/ui/primitives';
import { formatNumber, pluralise } from '@/lib/format';
import { FEATURE_STATUS_LABEL, featureTone } from '@/lib/modules/present';
import { MODULES, featureCounts, featureHref } from '@/lib/modules/registry';

export const metadata: Metadata = { title: 'Module map' };

/**
 * The merged module map, rendered from the registry — the same data as
 * docs/MASTER_COMMAND_CENTER.md, so the page cannot drift from the code.
 * Static: no adapter is called.
 */
export default function ModuleMapPage() {
  const counts = featureCounts();

  return (
    <>
      <PageHead
        eyebrow="Command Center"
        title="Module map"
        lede="Every feature from every repo, mapped to the module that now owns it. Live means it works inside OmniOS; adapter means it is surfaced through its module from the running service; planned means it is on the roadmap."
      />

      <section className="panel" style={{ marginBottom: 'var(--s-8)' }}>
        <div className="panel-body">
          <MetricGrid>
            <Metric label="Modules" value={formatNumber(MODULES.length)} hint="From seven repositories" />
            <Metric label="Live" value={formatNumber(counts.live)} hint="Inside OmniOS today" />
            <Metric label="Adapter" value={formatNumber(counts.adapter)} hint="Through a module adapter" />
            <Metric label="Planned" value={formatNumber(counts.planned)} hint="Roadmap and backlog" />
          </MetricGrid>
        </div>
      </section>

      <div className="grid">
        {MODULES.map((def) => (
          <Panel
            key={def.id}
            span={12}
            title={def.name}
            subtitle={`${def.repo} · ${def.kind} · ${pluralise(def.features.length, 'feature')}`}
            action={
              <Link className="btn btn--ghost btn--sm" href={`/command-center/${def.id}`}>
                <Icon name={def.icon} size={13} /> Open module
              </Link>
            }
            flush
          >
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Feature</th>
                    <th scope="col">Area</th>
                    <th scope="col">Status</th>
                    <th scope="col">Unified into</th>
                  </tr>
                </thead>
                <tbody>
                  {def.features.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <Link className="link-inline" href={featureHref(def, f)}>
                          {f.label}
                        </Link>
                      </td>
                      <td className="faint">{f.area}</td>
                      <td>
                        <Badge tone={featureTone(f.status)}>{FEATURE_STATUS_LABEL[f.status]}</Badge>
                      </td>
                      <td className="faint">{f.unifiedInto ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}
