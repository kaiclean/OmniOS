/**
 * How module data reads on screen. Pure and client-safe, so the formatting
 * rules — an absent value is an em dash, money is minor units — are tested
 * once instead of re-derived on every page.
 */

import type { Tone } from '@/components/ui/primitives';
import { EMPTY, formatMinorAmount, formatNumber, formatPercent } from '@/lib/format';
import type { DataSource, FeatureStatus, HealthState, ModuleMetric, UnifiedApproval } from './types';

export function formatModuleMetric(metric: Pick<ModuleMetric, 'value' | 'format'>): string {
  const { value, format } = metric;
  if (value === null || value === '') return EMPTY;
  if (typeof value === 'string') return value;
  switch (format) {
    case 'chf':
      return formatMinorAmount(value, 'CHF', { exact: true });
    case 'percent':
      return formatPercent(value);
    case 'text':
      return String(value);
    default:
      return formatNumber(value, Number.isInteger(value) ? 0 : 1);
  }
}

export const HEALTH_LABEL: Record<HealthState, string> = {
  live: 'Live',
  degraded: 'Degraded',
  offline: 'Offline',
  'not-configured': 'Not configured',
  native: 'Built in',
  planned: 'Planned',
  link: 'Linked',
};

export function healthTone(state: HealthState): Tone {
  switch (state) {
    case 'live':
    case 'native':
      return 'ok';
    case 'degraded':
      return 'warn';
    case 'offline':
      return 'deny';
    case 'link':
      return 'info';
    default:
      return 'outline';
  }
}

export const FEATURE_STATUS_LABEL: Record<FeatureStatus, string> = {
  live: 'Live',
  adapter: 'Adapter',
  planned: 'Planned',
};

export function featureTone(status: FeatureStatus): Tone {
  return status === 'live' ? 'ok' : status === 'adapter' ? 'info' : 'outline';
}

export const SOURCE_LABEL: Record<DataSource, string> = {
  live: 'Live data',
  demo: 'Demo data',
  native: 'Workspace data',
  none: 'No data',
};

export const APPROVAL_MODEL_LABEL: Record<UnifiedApproval['model'], string> = {
  'tool-gate': 'Tool gate',
  'listing-queue': 'Listing queue',
  'task-risk': 'Risk tier',
  'plan-quorum': 'Plan quorum',
  'idea-verdict': 'Idea verdict',
};

export function riskTone(risk: UnifiedApproval['risk']): Tone {
  return risk === 'high' ? 'deny' : risk === 'medium' ? 'warn' : 'outline';
}
