import { describe, expect, it } from 'vitest';

import { EMPTY } from '@/lib/format';
import { moduleCommands } from '@/lib/modules/commands';
import { formatModuleMetric, healthTone } from '@/lib/modules/present';
import { MODULES } from '@/lib/modules/registry';

describe('module metric formatting', () => {
  it('renders absence as an em dash, never zero', () => {
    expect(formatModuleMetric({ value: null, format: 'number' })).toBe(EMPTY);
    expect(formatModuleMetric({ value: null, format: 'chf' })).toBe(EMPTY);
    expect(formatModuleMetric({ value: '', format: 'text' })).toBe(EMPTY);
    expect(formatModuleMetric({ value: 0, format: 'number' })).toBe('0');
  });

  it('formats money from minor units and keeps text as-is', () => {
    expect(formatModuleMetric({ value: 184, format: 'chf' })).toBe('CHF 1.84');
    expect(formatModuleMetric({ value: 23, format: 'percent' })).toBe('23%');
    expect(formatModuleMetric({ value: 'dry-run', format: 'text' })).toBe('dry-run');
    expect(formatModuleMetric({ value: 3.25, format: 'number' })).toBe('3.3');
  });

  it('tones offline as a denial and native as healthy', () => {
    expect(healthTone('offline')).toBe('deny');
    expect(healthTone('native')).toBe('ok');
    expect(healthTone('not-configured')).toBe('outline');
  });
});

describe('command palette entries', () => {
  const commands = moduleCommands();

  it('has unique ids', () => {
    const ids = commands.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('reaches every module and every non-native feature', () => {
    for (const def of MODULES) {
      expect(commands.some((c) => c.href === `/command-center/${def.id}`), def.id).toBe(true);
      if (def.kind === 'native') continue;
      for (const f of def.features) {
        expect(commands.some((c) => c.id === `feature:${def.id}:${f.id}`), `${def.id}:${f.id}`).toBe(true);
      }
    }
  });

  it('includes the unified surfaces', () => {
    const hrefs = commands.map((c) => c.href);
    expect(hrefs).toEqual(expect.arrayContaining(['/command-center', '/command-center/brain', '/approvals']));
  });
});
