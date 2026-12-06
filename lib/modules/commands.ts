/**
 * ⌘K entries for the command center, derived from the module registry so a
 * feature added there is searchable without anyone remembering to add it here.
 */

import type { Command } from '@/components/shell/CommandPalette';
import { MODULES, featureHref } from './registry';

export function moduleCommands(): Command[] {
  const commands: Command[] = [
    { id: 'cc', label: 'Command Center', group: 'Command Center', href: '/command-center', icon: 'panel', keywords: 'modules overview master dashboard status health' },
    { id: 'cc:brain', label: 'Unified brain', group: 'Command Center', href: '/command-center/brain', icon: 'brain', keywords: 'vault memory knowledge reels ideas all brains' },
    { id: 'cc:map', label: 'Module map', group: 'Command Center', href: '/command-center/map', icon: 'file', keywords: 'features inventory roadmap planned adapter live' },
    { id: 'cc:approvals', label: 'Unified approvals inbox', group: 'Command Center', href: '/approvals', icon: 'shield', keywords: 'approve reject queue quorum verdict gate' },
  ];

  for (const def of MODULES) {
    commands.push({
      id: `module:${def.id}`,
      label: def.name,
      group: 'Module',
      href: `/command-center/${def.id}`,
      icon: def.icon,
      keywords: def.repo,
    });
    // Native features already have their own palette entries in the shell layout.
    if (def.kind === 'native') continue;
    for (const feature of def.features) {
      commands.push({
        id: `feature:${def.id}:${feature.id}`,
        label: `${def.name} · ${feature.label}`,
        group: feature.status === 'planned' ? 'Planned' : def.name,
        href: featureHref(def, feature),
        icon: def.icon,
        // Summaries stay out: the palette's subsequence matcher would let any long
        // sentence match almost any query.
        keywords: [def.repo, feature.area, feature.keywords ?? '', feature.status].join(' '),
      });
    }
  }
  return commands;
}
