import { describe, expect, it } from 'vitest';

import {
  envelope,
  filamentPoint,
  generateCortex,
  layoutBrain,
  spaceAnchors,
} from '@/lib/brain/anatomy';
import type { GraphEdge, GraphNode } from '@/lib/brain/graph';

/**
 * The drawn brain may be decoration, but it is still held to the generation
 * invariant: seeded, so the same brain renders everywhere. The layout places
 * real records, so it is held to more: pure, contained, and growth must not
 * reshuffle what was already there.
 */

function node(id: string, kind: GraphNode['kind'], spaceKey: string, weight = 2.2): GraphNode {
  return { id, kind, label: id, spaceKey, weight, createdAt: '' };
}

function fixture(extraRecords = 0): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes: GraphNode[] = [node('core', 'core', 'os', 26)];
  const edges: GraphEdge[] = [];
  const spaces = ['company:a', 'company:b', 'company:c', 'personal'];
  for (const space of spaces) {
    nodes.push(node(`hub:${space}`, 'space', space, 16));
    edges.push({ from: `hub:${space}`, to: 'core', kind: 'containment' });
    nodes.push(node(`cap:${space}:ops`, 'capability', space, 7));
    edges.push({ from: `cap:${space}:ops`, to: `hub:${space}`, kind: 'containment' });
    for (let i = 0; i < 12; i += 1) {
      nodes.push(node(`${space}:task:${i}`, 'task', space));
      edges.push({ from: `${space}:task:${i}`, to: `cap:${space}:ops`, kind: 'containment' });
    }
  }
  nodes.push(node('shared:1', 'shared-memory', 'shared', 3));
  edges.push({ from: 'shared:1', to: 'core', kind: 'containment' });
  edges.push({ from: 'shared:1', to: 'cap:company:a:ops', kind: 'bridge' });
  edges.push({ from: 'shared:1', to: 'cap:company:b:ops', kind: 'bridge' });
  for (let i = 0; i < extraRecords; i += 1) {
    nodes.push(node(`company:a:new:${i}`, 'goal', 'company:a', 3.4));
    edges.push({ from: `company:a:new:${i}`, to: 'cap:company:a:ops', kind: 'containment' });
  }
  return { nodes, edges };
}

describe('the drawn cortex', () => {
  it('is seeded: same count, same cloud', () => {
    const first = generateCortex(2000);
    const second = generateCortex(2000);
    expect(second.positions).toEqual(first.positions);
    expect(second.ridge).toEqual(first.ridge);
  });

  it('produces finite points with ridge values in range', () => {
    const shell = generateCortex(3000);
    expect(shell.positions).toHaveLength(9000);
    for (const value of shell.positions) expect(Number.isFinite(value)).toBe(true);
    for (const value of shell.ridge) {
      expect(value).toBeGreaterThan(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('has two hemispheres with a fissure between them', () => {
    const shell = generateCortex(4000);
    let left = 0;
    let right = 0;
    for (let i = 0; i < shell.count * 0.8; i += 1) {
      const x = shell.positions[i * 3]!;
      if (x < 0) left += 1;
      else right += 1;
      // The medial walls never meet: nothing in the cerebrum sits on the midline.
      expect(Math.abs(x)).toBeGreaterThan(0.3);
    }
    expect(Math.abs(left - right)).toBeLessThan(shell.count * 0.05);
  });
});

describe('the brain layout', () => {
  it('is a pure function of the graph', () => {
    const graph = fixture();
    expect(layoutBrain(graph).positions).toEqual(layoutBrain(graph).positions);
  });

  it('keeps every neuron inside the envelope', () => {
    const graph = fixture(30);
    const layout = layoutBrain(graph);
    for (let i = 0; i < layout.ids.length; i += 1) {
      const e = envelope(layout.positions[i * 3]!, layout.positions[i * 3 + 1]!, layout.positions[i * 3 + 2]!);
      expect(e, layout.ids[i]).toBeLessThanOrEqual(1.0001);
    }
  });

  it('gives each space its own region', () => {
    const anchors = spaceAnchors(fixture().nodes);
    const points = [...anchors.values()];
    expect(points).toHaveLength(4);
    for (let i = 0; i < points.length; i += 1) {
      for (let j = i + 1; j < points.length; j += 1) {
        const [a, b] = [points[i]!, points[j]!];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThan(8);
      }
    }
  });

  it('grows rather than reshuffles when records arrive', () => {
    const before = layoutBrain(fixture());
    const after = layoutBrain(fixture(3), before);
    let drift = 0;
    for (const id of before.ids) {
      const i = before.index.get(id)!;
      const j = after.index.get(id)!;
      drift = Math.max(
        drift,
        Math.hypot(
          before.positions[i * 3]! - after.positions[j * 3]!,
          before.positions[i * 3 + 1]! - after.positions[j * 3 + 1]!,
          before.positions[i * 3 + 2]! - after.positions[j * 3 + 2]!,
        ),
      );
    }
    // Hubs are pinned; records settle a little around the newcomers, never jump.
    expect(drift).toBeLessThan(6);
    for (const id of ['core', 'hub:company:a', 'hub:personal']) {
      const i = before.index.get(id)!;
      const j = after.index.get(id)!;
      expect(after.positions[j * 3]).toBe(before.positions[i * 3]);
    }
  });

  it('only draws edges between nodes that exist, and indexes them both ways', () => {
    const graph = fixture();
    graph.edges.push({ from: 'ghost', to: 'core', kind: 'link' });
    const layout = layoutBrain(graph);
    expect(layout.edges).toHaveLength(graph.edges.length - 1);
    layout.edges.forEach(([a, b], e) => {
      expect(layout.adjacency[a]).toContain(e);
      expect(layout.adjacency[b]).toContain(e);
    });
  });
});

describe('filaments', () => {
  it('start and end exactly on their neurons', () => {
    const positions = new Float32Array([1, 2, 3, 10, -4, 6]);
    const out: [number, number, number] = [0, 0, 0];
    expect([...filamentPoint(positions, 0, 1, 0, out)]).toEqual([1, 2, 3]);
    expect([...filamentPoint(positions, 0, 1, 1, out)]).toEqual([10, -4, 6]);
  });
});
