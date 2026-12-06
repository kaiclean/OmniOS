import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { isIconName } from '@/components/ui/Icon';
import { MODULES, deepLink, featureCounts, featureHref, isModuleId, moduleById } from '@/lib/modules/registry';

describe('module registry', () => {
  it('covers all seven repos', () => {
    const repos = new Set(MODULES.map((m) => m.repo));
    for (const repo of [
      'OmniOS',
      'etsy-autopilot-pipeline-mobile',
      'etsy-automation-resources',
      'OmniDash',
      'HermesClaw',
      'omnigram-brain',
      'OmniClaw',
    ]) {
      expect(repos.has(repo), repo).toBe(true);
    }
  });

  it('has unique module ids and unique feature ids within a module', () => {
    const ids = MODULES.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of MODULES) {
      const featureIds = m.features.map((f) => f.id);
      expect(new Set(featureIds).size, m.id).toBe(featureIds.length);
      expect(m.features.length, m.id).toBeGreaterThan(0);
    }
  });

  it('gives every adapter module a base URL env, a token env and a distinct port', () => {
    const adapters = MODULES.filter((m) => m.kind === 'adapter');
    expect(adapters.map((m) => m.id).sort()).toEqual(['agents', 'commerce', 'reels', 'vault']);
    for (const m of adapters) {
      expect(m.baseUrlEnv, m.id).toMatch(/^OMNIOS_[A-Z_]+_URL$/);
      expect(m.tokenEnv, m.id).toMatch(/^OMNIOS_[A-Z_]+_TOKEN$/);
      expect(m.defaultPort, m.id).toBeTypeOf('number');
    }
    const ports = MODULES.flatMap((m) => (m.defaultPort === undefined ? [] : [m.defaultPort]));
    expect(new Set(ports).size).toBe(ports.length);
  });

  it('keeps the portfolio linked, not merged, and backlog modules planned', () => {
    expect(moduleById('portfolio')?.kind).toBe('link');
    expect(moduleById('portfolio')?.tokenEnv).toBeUndefined();
    for (const id of ['produce', 'promote']) {
      const m = moduleById(id);
      expect(m?.kind).toBe('planned');
      expect(m?.features.every((f) => f.status === 'planned')).toBe(true);
    }
  });

  it('routes native features inside OmniOS and gives the rest a module anchor', () => {
    const os = moduleById('os');
    expect(os?.features.every((f) => f.href?.startsWith('/'))).toBe(true);
    const commerce = moduleById('commerce');
    const queue = commerce?.features.find((f) => f.id === 'queue');
    expect(commerce && queue && featureHref(commerce, queue)).toBe('/command-center/commerce#queue');
  });

  it('unifies approvals and brains across at least four systems', () => {
    const feeding = (surface: string) =>
      new Set(MODULES.filter((m) => m.features.some((f) => f.unifiedInto === surface)).map((m) => m.id));
    expect(feeding('approvals').size).toBeGreaterThanOrEqual(4);
    expect(feeding('brain').size).toBeGreaterThanOrEqual(4);
  });

  it('uses real icons and counts every feature once', () => {
    for (const m of MODULES) expect(isIconName(m.icon), m.id).toBe(true);
    const counts = featureCounts();
    const total = MODULES.reduce((sum, m) => sum + m.features.length, 0);
    expect(counts.live + counts.adapter + counts.planned).toBe(total);
    expect(counts.planned).toBeGreaterThan(0);
  });

  it('joins deep links without doubling slashes and refuses without a base', () => {
    expect(deepLink('http://127.0.0.1:4317/', '/queue')).toBe('http://127.0.0.1:4317/queue');
    expect(deepLink('http://127.0.0.1:4317', 'queue')).toBe('http://127.0.0.1:4317/queue');
    expect(deepLink(null, '/queue')).toBeUndefined();
    expect(deepLink('http://x', undefined)).toBeUndefined();
  });

  it('narrows module ids', () => {
    expect(isModuleId('commerce')).toBe(true);
    expect(isModuleId('nope')).toBe(false);
  });

  it('documents every module env var in the master doc and .env.example', () => {
    const doc = readFileSync('docs/MASTER_COMMAND_CENTER.md', 'utf8');
    const example = readFileSync('.env.example', 'utf8');
    for (const m of MODULES) {
      for (const name of [m.baseUrlEnv, m.tokenEnv]) {
        if (!name) continue;
        expect(doc, name).toContain(name);
        expect(example, name).toMatch(new RegExp(`^${name}=$`, 'm'));
      }
    }
  });

  it('stays client-safe: the palette imports the registry', () => {
    for (const file of ['lib/modules/registry.ts', 'lib/modules/types.ts']) {
      const source = readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/^import .*['"](server-only|node:[a-z]+)['"]/m);
      expect(source, file).not.toMatch(/process\.env/);
    }
  });
});
