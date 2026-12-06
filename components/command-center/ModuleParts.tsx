/**
 * Building blocks for the command center pages. Server components: they draw
 * snapshots the page already loaded and hold no state.
 */

import Link from 'next/link';

import { Badge, Empty, ListRow, RelativeTime, SimulatedMark } from '@/components/ui/primitives';
import { Icon } from '@/components/ui/Icon';
import {
  APPROVAL_MODEL_LABEL,
  HEALTH_LABEL,
  SOURCE_LABEL,
  formatModuleMetric,
  healthTone,
  riskTone,
} from '@/lib/modules/present';
import { moduleById } from '@/lib/modules/registry';
import type {
  BrainItem,
  DataSource,
  HealthState,
  ModuleMetric,
  ModuleRow,
  UnifiedApproval,
} from '@/lib/modules/types';

export function HealthBadge({ state }: { state: HealthState }) {
  return (
    <Badge tone={healthTone(state)} dot>
      {HEALTH_LABEL[state]}
    </Badge>
  );
}

/** Demo data always carries the honesty mark; live data never does. */
export function SourceMark({ source }: { source: DataSource }) {
  if (source === 'demo') return <SimulatedMark label="Demo" />;
  if (source === 'none') return <span className="faint">{SOURCE_LABEL.none}</span>;
  return null;
}

/** A compact metric list for module cards — the full tile grid is for module pages. */
export function MiniMetrics({ metrics }: { metrics: readonly ModuleMetric[] }) {
  if (metrics.length === 0) return null;
  return (
    <dl className="module-mini">
      {metrics.map((m) => (
        <div key={m.id}>
          <dt>{m.label}</dt>
          <dd>{formatModuleMetric(m)}</dd>
        </div>
      ))}
    </dl>
  );
}

function OutLink({ href, children }: { href: string; children: React.ReactNode }) {
  const external = /^https?:\/\//.test(href);
  return external ? (
    <a className="link-inline" href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ) : (
    <Link className="link-inline" href={href}>
      {children}
    </Link>
  );
}

export function ModuleRows({ rows, empty }: { rows: readonly ModuleRow[]; empty?: string }) {
  if (rows.length === 0) return <Empty title="Nothing here yet">{empty}</Empty>;
  return (
    <div className="list">
      {rows.map((row) => (
        <ListRow
          key={row.id}
          primary={row.href ? <OutLink href={row.href}>{row.primary}</OutLink> : row.primary}
          {...(row.secondary ? { secondary: row.secondary } : {})}
          meta={
            <span className="row" style={{ gap: 'var(--s-2)' }}>
              {row.meta ? <span>{row.meta}</span> : null}
              {row.at ? <RelativeTime at={row.at} /> : null}
              {row.status ? <Badge tone={row.tone ?? 'neutral'}>{row.status}</Badge> : null}
            </span>
          }
        />
      ))}
    </div>
  );
}

export function ApprovalList({ approvals, showModule = true }: { approvals: readonly UnifiedApproval[]; showModule?: boolean }) {
  return (
    <div className="list">
      {approvals.map((a) => {
        const def = moduleById(a.moduleId);
        return (
          <ListRow
            key={a.id}
            primary={
              <span className="row" style={{ gap: 'var(--s-2)' }}>
                {def ? <Icon name={def.icon} size={14} /> : null}
                {a.href ? <OutLink href={a.href}>{a.title}</OutLink> : a.title}
                {a.simulated ? <SimulatedMark label="Demo" /> : null}
              </span>
            }
            secondary={a.detail}
            meta={
              <span className="row" style={{ gap: 'var(--s-2)' }}>
                {showModule && def ? <span>{def.name}</span> : null}
                <Badge tone="outline">{APPROVAL_MODEL_LABEL[a.model]}</Badge>
                <Badge tone={riskTone(a.risk)}>{a.risk}</Badge>
                {a.at ? <RelativeTime at={a.at} /> : null}
              </span>
            }
          />
        );
      })}
    </div>
  );
}

export function BrainList({ items }: { items: readonly BrainItem[] }) {
  return (
    <div className="list">
      {items.map((item) => {
        const def = moduleById(item.moduleId);
        return (
          <ListRow
            key={item.id}
            primary={
              <span className="row" style={{ gap: 'var(--s-2)' }}>
                {item.href ? <OutLink href={item.href}>{item.title}</OutLink> : item.title}
                {item.simulated ? <SimulatedMark label="Demo" /> : null}
              </span>
            }
            {...(item.detail ? { secondary: item.detail } : {})}
            meta={
              <span className="row" style={{ gap: 'var(--s-2)' }}>
                {def ? <span>{def.name}</span> : null}
                <Badge tone="outline">{item.kind}</Badge>
                {item.at ? <RelativeTime at={item.at} /> : null}
              </span>
            }
          />
        );
      })}
    </div>
  );
}
