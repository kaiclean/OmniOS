/**
 * The brain's anatomy: a drawn envelope, and where real records sit inside it.
 *
 * Two things live here and they must never be confused:
 *
 * 1. The cortex shell is *drawn*. It is a procedural point cloud shaped like a
 *    human brain so the graph reads as one organism instead of a ball of dots.
 *    It carries no data, the UI says so, and it is seeded so the same brain
 *    renders on every reload and every machine (invariant 4).
 * 2. The layout places *real* nodes. Space hubs are pinned to lobes, records
 *    relax around their hub, and everything is held inside the cerebrum. It is a
 *    pure function of the graph and of the previous layout, so a new record
 *    appears as growth rather than as a reshuffle.
 *
 * No `three` import and no DOM: this module is plain math so vitest can hold it
 * to determinism and containment without a WebGL context.
 */

import type { GraphEdge, GraphNode } from '@/lib/brain/graph';
import { hash32 } from '@/lib/domain/ids';
import { createRng } from '@/lib/generation/rng';

export type Vec3 = readonly [number, number, number];

/* ------------------------------------------------------------ envelope --- */

/** Centre of the cerebrum in world units. The camera orbits this point. */
export const BRAIN_CENTER: Vec3 = [0, 3, 0];

const ENVELOPE = { x: 18, yUp: 14.5, yDown: 10.5, z: 23.5 } as const;

/**
 * Normalised distance from the brain centre: below 1 is inside the volume real
 * nodes may occupy. Deliberately smaller than the drawn cortex so a neuron never
 * pokes through the surface it is meant to sit beneath.
 */
export function envelope(x: number, y: number, z: number): number {
  const dy = y - BRAIN_CENTER[1];
  const ry = dy >= 0 ? ENVELOPE.yUp : ENVELOPE.yDown;
  return (x / ENVELOPE.x) ** 2 + (dy / ry) ** 2 + (z / ENVELOPE.z) ** 2;
}

/* --------------------------------------------------------------- cortex --- */

export interface CortexShell {
  readonly count: number;
  /** xyz per point. */
  readonly positions: Float32Array;
  /** Outward direction per point, for the rim light. */
  readonly normals: Float32Array;
  /** 1 on a gyrus crown, towards 0 inside a sulcus. Drives brightness and size. */
  readonly ridge: Float32Array;
  /** Stable per-point phase in [0, 1) so the shimmer is not uniform. */
  readonly seed: Float32Array;
}

/**
 * A folded surface from three interfering sine fields. Its zero set winds
 * across the sphere like sulci; nothing about it is anatomically exact, and it
 * does not need to be — it needs to read as "brain" at a glance and stay cheap.
 */
function folds(x: number, y: number, z: number): number {
  const a = Math.sin(x * 9.1 + Math.sin(y * 6.3 + z * 4.1) * 1.7 + z * 2.3);
  const b = Math.sin(y * 8.7 + Math.sin(z * 7.1 - x * 3.3) * 1.5 + x * 1.9);
  const c = Math.sin(z * 10.3 + Math.sin(x * 5.7 + y * 4.9) * 1.6 - y * 2.1);
  return (a + b + c) / 3;
}

function unitVector(next: () => number): [number, number, number] {
  const y = next() * 2 - 1;
  const theta = next() * Math.PI * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  return [r * Math.cos(theta), y, r * Math.sin(theta)];
}

function normalise(x: number, y: number, z: number): [number, number, number] {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

/** Share of the cloud given to each structure, by visual surface area. */
const SHARE = { cerebrum: 0.8, cerebellum: 0.14 } as const;

/**
 * The drawn brain: two folded hemispheres, a striated cerebellum and a stem.
 * Same `count` and `seed`, same cloud — byte for byte.
 */
export function generateCortex(count: number, seed = 'omnios:cortex'): CortexShell {
  const rng = createRng(seed);
  const next = () => rng.next();
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const ridge = new Float32Array(count);
  const phase = new Float32Array(count);

  const cerebrum = Math.round(count * SHARE.cerebrum);
  const cerebellum = Math.round(count * SHARE.cerebellum);

  const write = (i: number, p: Vec3, n: Vec3, r: number) => {
    positions[i * 3] = p[0];
    positions[i * 3 + 1] = p[1];
    positions[i * 3 + 2] = p[2];
    normals[i * 3] = n[0];
    normals[i * 3 + 1] = n[1];
    normals[i * 3 + 2] = n[2];
    ridge[i] = r;
    phase[i] = next();
  };

  for (let i = 0; i < count; i += 1) {
    if (i < cerebrum) {
      // Alternate hemispheres so either half of any prefix is balanced.
      const side = i % 2 === 0 ? 1 : -1;
      const [ux, uy, uz] = unitVector(next);
      const lateral = ux * side;

      // Flat medial wall, flatter base, slightly narrower occipital pole.
      let dx = lateral < 0 ? ux * 0.35 : ux;
      const dy = uy < 0 ? uy * 0.78 : uy;
      const dz = uz;
      const rx = 15 * (1 - 0.1 * Math.max(0, -uz));
      const ry = 16 * (1 - 0.12 * Math.max(0, uz));
      const rz = 26;

      // Temporal lobe: a lateral, low, forward bulge.
      const temporal = Math.exp(
        -(((lateral - 0.72) ** 2 + (uy + 0.42) ** 2 + (uz - 0.18) ** 2) / 0.1),
      );
      // Lateral (Sylvian) fissure: one deep groove above the temporal lobe.
      const sylvian =
        lateral > 0.35 ? Math.exp(-((uy - (-0.12 - 0.3 * uz)) ** 2) / 0.003) * Math.min(1, (lateral - 0.35) * 4) : 0;
      // Gyri and sulci: the surface dips along the winding zero set of `folds`.
      const fold = folds(ux, uy, uz);
      const sulcus = Math.exp(-(fold * fold) / 0.018);

      const scale = (1 + 0.1 * temporal) * (1 - 0.05 * sulcus) * (1 - 0.07 * sylvian);
      dx *= scale;
      const cx = side * 6.15;
      const p: Vec3 = [cx + dx * rx, BRAIN_CENTER[1] + dy * ry * scale, dz * rz * scale];
      write(i, p, normalise(ux / rx, uy / ry, uz / rz), Math.max(0.08, 1 - 0.85 * sulcus - 0.7 * sylvian));
    } else if (i < cerebrum + cerebellum) {
      const [ux, uy, uz] = unitVector(next);
      // Folia: fine horizontal striations, plus the vermis notch at the midline.
      const stripe = Math.sin(uy * 30 + uz * 5);
      const folium = Math.exp(-(stripe * stripe) / 0.06);
      const vermis = Math.abs(ux) < 0.07 ? 0.9 : 1;
      const scale = (1 - 0.06 * folium) * vermis;
      const p: Vec3 = [ux * 15 * scale, -9 + uy * 7.5 * scale, -18.5 + uz * 8.5 * scale];
      write(i, p, normalise(ux / 15, uy / 7.5, uz / 8.5), Math.max(0.1, 1 - 0.8 * folium));
    } else {
      // Brain stem: a tapered, slightly back-leaning column.
      const t = next();
      const angle = next() * Math.PI * 2;
      const radius = 4.4 - 1.3 * t;
      const p: Vec3 = [
        Math.cos(angle) * radius,
        -6 - t * 20,
        -6.5 - t * 3.5 + Math.sin(angle) * radius,
      ];
      write(i, p, [Math.cos(angle), 0, Math.sin(angle)], 0.55);
    }
  }

  return { count, positions, normals, ridge, seed: phase };
}

/* --------------------------------------------------------------- layout --- */

/**
 * Where each space lives. Companies take cortical lobes in a fixed order,
 * alternating hemispheres; personal life sits in the limbic midline; OmniOS
 * itself is the thalamus everything relays through.
 */
const LOBES: readonly Vec3[] = [
  [9.5, 7, 14], // right frontal
  [-9.5, 7, 14], // left frontal
  [10, 12, -6], // right parietal
  [-10, 12, -6], // left parietal
  [14, -2, 5], // right temporal
  [-14, -2, 5], // left temporal
  [7.5, 6, -17], // right occipital
  [-7.5, 6, -17], // left occipital
];
const CORE_ANCHOR: Vec3 = [0, 1, -1];
const PERSONAL_ANCHOR: Vec3 = [0, -3, 8];

/** Shared memory lies along the corpus callosum: the tissue joining the halves. */
function callosumAnchor(id: string): Vec3 {
  const t = (hash32(`${id}:callosum`) % 10_000) / 10_000;
  return [0, 9 + 3 * Math.sin(Math.PI * t), -12 + 24 * t];
}

function unit(id: string, salt: string): number {
  return (hash32(`${id}:${salt}`) % 10_000) / 10_000;
}

/** A seeded point within `radius` of `around`, stable for the id. */
function seedNear(id: string, around: Vec3, radius: number): Vec3 {
  const theta = unit(id, 'a') * Math.PI * 2;
  const phi = Math.acos(2 * unit(id, 'b') - 1);
  const r = radius * (0.35 + 0.65 * unit(id, 'c'));
  return [
    around[0] + r * Math.sin(phi) * Math.cos(theta),
    around[1] + r * Math.sin(phi) * Math.sin(theta),
    around[2] + r * Math.cos(phi),
  ];
}

/**
 * Hub positions for every space in the graph, by order of appearance. A
 * company keeps its lobe for as long as the companies before it exist, which is
 * the stability a founder actually notices.
 */
export function spaceAnchors(nodes: readonly Pick<GraphNode, 'id' | 'kind' | 'spaceKey'>[]): Map<string, Vec3> {
  const anchors = new Map<string, Vec3>();
  let company = 0;
  for (const node of nodes) {
    if (node.kind !== 'space') continue;
    if (node.spaceKey === 'personal') {
      anchors.set(node.spaceKey, PERSONAL_ANCHOR);
      continue;
    }
    const lobe = LOBES[company % LOBES.length]!;
    const lap = Math.floor(company / LOBES.length);
    // Past eight companies, later laps nudge inward so hubs never coincide.
    const pull = 1 - 0.18 * lap;
    const jitter = lap === 0 ? [0, 0, 0] : seedNear(node.id, [0, 0, 0], 2.5);
    anchors.set(node.spaceKey, [
      lobe[0] * pull + jitter[0]!,
      lobe[1] * pull + jitter[1]!,
      lobe[2] * pull + jitter[2]!,
    ]);
    company += 1;
  }
  return anchors;
}

export interface BrainLayout {
  readonly ids: readonly string[];
  readonly index: ReadonlyMap<string, number>;
  /** xyz per node, in node order. */
  readonly positions: Float32Array;
  /** Index pairs plus the edge kind, for nodes that both exist. */
  readonly edges: ReadonlyArray<readonly [number, number, GraphEdge['kind']]>;
  /** Edge indices touching each node — the hover highlight reads this. */
  readonly adjacency: ReadonlyArray<readonly number[]>;
}

/** Nodes whose position is fixed rather than relaxed. */
function isPinned(kind: GraphNode['kind']): boolean {
  return kind === 'core' || kind === 'space';
}

const REST: Record<GraphEdge['kind'], number> = {
  containment: 3.6,
  link: 3,
  bridge: 9,
  action: 6,
};

/**
 * Seeded starts, pinned hubs, springs along real edges, repulsion between all
 * pairs and a soft wall at the envelope. Fixed iteration counts make it a pure
 * function: same graph (and same previous layout) in, same positions out.
 */
export function layoutBrain(
  graph: { readonly nodes: readonly GraphNode[]; readonly edges: readonly GraphEdge[] },
  previous: BrainLayout | null = null,
): BrainLayout {
  const { nodes } = graph;
  const n = nodes.length;
  const ids = nodes.map((node) => node.id);
  const index = new Map(ids.map((id, i) => [id, i] as const));
  const anchors = spaceAnchors(nodes);
  const pos = new Float32Array(n * 3);
  const pinned = new Uint8Array(n);
  const soft: Array<Vec3 | null> = new Array(n).fill(null);

  const hubAnchor = (spaceKey: string): Vec3 =>
    spaceKey === 'shared' ? [0, 9, 0] : (anchors.get(spaceKey) ?? CORE_ANCHOR);

  nodes.forEach((node, i) => {
    let start: Vec3;
    if (node.kind === 'core') {
      start = CORE_ANCHOR;
      pinned[i] = 1;
    } else if (node.kind === 'space') {
      start = hubAnchor(node.spaceKey);
      pinned[i] = 1;
    } else if (node.kind === 'shared-memory') {
      start = callosumAnchor(node.id);
      soft[i] = start;
    } else {
      const prior = previous?.index.get(node.id);
      start =
        previous && prior !== undefined
          ? [previous.positions[prior * 3]!, previous.positions[prior * 3 + 1]!, previous.positions[prior * 3 + 2]!]
          : seedNear(node.id, hubAnchor(node.spaceKey), node.kind === 'capability' ? 4 : 6);
    }
    pos[i * 3] = start[0];
    pos[i * 3 + 1] = start[1];
    pos[i * 3 + 2] = start[2];
  });

  const edges = graph.edges
    .map((edge) => {
      const a = index.get(edge.from);
      const b = index.get(edge.to);
      return a === undefined || b === undefined ? null : ([a, b, edge.kind] as const);
    })
    .filter((edge): edge is readonly [number, number, GraphEdge['kind']] => edge !== null);

  const weights = nodes.map((node) => Math.sqrt(node.weight));
  const vel = new Float32Array(n * 3);
  const iterations = previous ? 40 : 140;

  for (let iter = 0; iter < iterations; iter += 1) {
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const dx = pos[i * 3]! - pos[j * 3]!;
        const dy = pos[i * 3 + 1]! - pos[j * 3 + 1]!;
        const dz = pos[i * 3 + 2]! - pos[j * 3 + 2]!;
        const d2 = dx * dx + dy * dy + dz * dz + 0.01;
        const force = Math.min(1.2, (weights[i]! * weights[j]!) / (d2 * 6));
        const d = Math.sqrt(d2);
        const fx = (dx / d) * force;
        const fy = (dy / d) * force;
        const fz = (dz / d) * force;
        vel[i * 3] = vel[i * 3]! + fx;
        vel[i * 3 + 1] = vel[i * 3 + 1]! + fy;
        vel[i * 3 + 2] = vel[i * 3 + 2]! + fz;
        vel[j * 3] = vel[j * 3]! - fx;
        vel[j * 3 + 1] = vel[j * 3 + 1]! - fy;
        vel[j * 3 + 2] = vel[j * 3 + 2]! - fz;
      }
    }
    for (const [a, b, kind] of edges) {
      const dx = pos[b * 3]! - pos[a * 3]!;
      const dy = pos[b * 3 + 1]! - pos[a * 3 + 1]!;
      const dz = pos[b * 3 + 2]! - pos[a * 3 + 2]!;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.001;
      const stretch = (d - REST[kind]) * (kind === 'bridge' ? 0.01 : 0.05);
      vel[a * 3] = vel[a * 3]! + (dx / d) * stretch;
      vel[a * 3 + 1] = vel[a * 3 + 1]! + (dy / d) * stretch;
      vel[a * 3 + 2] = vel[a * 3 + 2]! + (dz / d) * stretch;
      vel[b * 3] = vel[b * 3]! - (dx / d) * stretch;
      vel[b * 3 + 1] = vel[b * 3 + 1]! - (dy / d) * stretch;
      vel[b * 3 + 2] = vel[b * 3 + 2]! - (dz / d) * stretch;
    }
    for (let i = 0; i < n; i += 1) {
      if (pinned[i]) {
        vel[i * 3] = 0;
        vel[i * 3 + 1] = 0;
        vel[i * 3 + 2] = 0;
        continue;
      }
      const anchor = soft[i];
      if (anchor) {
        vel[i * 3] = vel[i * 3]! + (anchor[0] - pos[i * 3]!) * 0.06;
        vel[i * 3 + 1] = vel[i * 3 + 1]! + (anchor[1] - pos[i * 3 + 1]!) * 0.06;
        vel[i * 3 + 2] = vel[i * 3 + 2]! + (anchor[2] - pos[i * 3 + 2]!) * 0.06;
      }
      for (let k = 0; k < 3; k += 1) {
        pos[i * 3 + k] = pos[i * 3 + k]! + vel[i * 3 + k]! * 0.5;
        vel[i * 3 + k] = vel[i * 3 + k]! * 0.7;
      }
      contain(pos, i);
    }
  }

  const adjacency: number[][] = Array.from({ length: n }, () => []);
  edges.forEach(([a, b], e) => {
    adjacency[a]!.push(e);
    adjacency[b]!.push(e);
  });

  return { ids, index, positions: pos, edges, adjacency };
}

/** Pull a node back inside the envelope, keeping its direction from the centre. */
function contain(pos: Float32Array, i: number): void {
  const x = pos[i * 3]!;
  const y = pos[i * 3 + 1]!;
  const z = pos[i * 3 + 2]!;
  const e = envelope(x, y, z);
  if (e <= 0.96) return;
  const k = Math.sqrt(0.96 / e);
  pos[i * 3] = x * k;
  pos[i * 3 + 1] = BRAIN_CENTER[1] + (y - BRAIN_CENTER[1]) * k;
  pos[i * 3 + 2] = z * k;
}

/* ---------------------------------------------------------------- curves --- */

/**
 * A point on the filament between two neurons. Filaments bow towards the core
 * so long bridges arc through the middle of the brain instead of cutting
 * straight across the cortex. Edges and the pulses travelling them share this
 * one function, so a pulse can never leave its filament.
 */
export function filamentPoint(
  positions: Float32Array,
  a: number,
  b: number,
  t: number,
  out: [number, number, number],
): [number, number, number] {
  const ax = positions[a * 3]!;
  const ay = positions[a * 3 + 1]!;
  const az = positions[a * 3 + 2]!;
  const bx = positions[b * 3]!;
  const by = positions[b * 3 + 1]!;
  const bz = positions[b * 3 + 2]!;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const mz = (az + bz) / 2;
  const cx = mx + (CORE_ANCHOR[0] - mx) * 0.28;
  const cy = my + (CORE_ANCHOR[1] - my) * 0.28;
  const cz = mz + (CORE_ANCHOR[2] - mz) * 0.28;
  const u = 1 - t;
  out[0] = u * u * ax + 2 * u * t * cx + t * t * bx;
  out[1] = u * u * ay + 2 * u * t * cy + t * t * by;
  out[2] = u * u * az + 2 * u * t * cz + t * t * bz;
  return out;
}
