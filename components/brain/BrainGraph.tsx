'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import { filamentPoint, generateCortex, layoutBrain, type BrainLayout } from '@/lib/brain/anatomy';
import type { BrainGraph, GraphNode } from '@/lib/brain/graph';
import { OS_HUE, PERSONAL_HUE, hueForSpaceKey } from '@/lib/ui/space-tint';

/**
 * The workspace as a nervous system, drawn from real records only.
 *
 * Design decisions, because a 3D scene can violate a design language faster
 * than any page:
 *
 * - The brain has two layers and only one of them is data. The cortex, the
 *   cerebellum and the stem are a drawn envelope (`lib/brain/anatomy.ts`), in
 *   the OS's own violet and nothing else. Every lit neuron inside it is a real
 *   record, every filament a real relationship. The HUD says this in words.
 * - Hue still belongs to the space. A company's cluster glows in that company's
 *   rail hue; personal life in its amber; shared memory in the neutral violet.
 *   This is the one screen where the room's tint touches content, allowed
 *   precisely because the hue *is* the data here.
 * - Placement means something. Companies take cortical lobes, personal life the
 *   limbic midline, shared memory the corpus callosum joining the halves, and
 *   OmniOS itself the thalamus everything relays through. Layout is seeded and
 *   pure, so a reload shows the same brain and a new record arrives as growth.
 * - Everything animated is optional. `reduceMotion` (or the OS-level
 *   preference) freezes the orbit, the pulses and the shimmer, and the scene
 *   renders only when something actually changes.
 * - It costs nothing when you are not looking: rendering stops when the canvas
 *   scrolls out of view or the tab is hidden, pixel ratio is capped, phones get
 *   a lighter cloud, and bloom switches itself off if frames run slow.
 */

const POLL_MS = 6000;
const INTRO_MS = 2400;
const FOCUS_DISTANCE = 34;
const SEGMENTS = 8;
/** The point the camera orbits: between the cerebrum and the stem. */
const HOME_TARGET = new THREE.Vector3(0, -1, 0);
/** Three-quarter view from front-right, slightly above. */
const HOME_DIRECTION = new THREE.Vector3(0.74, 0.3, 0.6).normalize();
/** Radius that must stay in frame, in world units. */
const FRAME_RADIUS = 28;

function hueFor(node: GraphNode): number {
  if (node.spaceKey === 'os') return OS_HUE;
  if (node.spaceKey === 'shared') return 300;
  if (node.spaceKey === 'personal') return PERSONAL_HUE;
  return hueForSpaceKey(node.spaceKey);
}

const KIND_LABEL: Partial<Record<GraphNode['kind'], string>> = {
  core: 'OmniOS core',
  space: 'space',
  capability: 'capability',
  'shared-memory': 'shared memory',
};

/* -------------------------------------------------------------- shaders --- */

/** Soft glowing points with per-point size and alpha, sized in world units. */
const POINT_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  uniform float uScale;
  uniform float uSizeMul;
  uniform float uAlphaMul;
  uniform float uReveal;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uSizeMul * uScale / -mv.z, 1.0, 160.0);
    vColor = aColor;
    vAlpha = aAlpha * uAlphaMul * smoothstep(uReveal, uReveal - 5.0, position.y);
  }
`;

const POINT_FRAGMENT = /* glsl */ `
  uniform float uCore;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float body = pow(smoothstep(0.5, 0.0, d), 1.8);
    float hot = smoothstep(0.17, 0.0, d) * uCore;
    gl_FragColor = vec4(vColor + hot, (body + hot) * vAlpha);
    #include <colorspace_fragment>
  }
`;

/**
 * The drawn cortex. Rim-lit so the silhouette reads, sulci darker than gyri,
 * a slow wave of activity travelling front to back, and a reveal front that
 * assembles the brain from the stem upwards on first paint.
 */
const CORTEX_VERTEX = /* glsl */ `
  attribute vec3 aNormal;
  attribute float aRidge;
  attribute float aSeed;
  uniform float uTime;
  uniform float uScale;
  uniform float uSize;
  uniform float uReveal;
  uniform vec3 uColor;
  uniform vec3 uHot;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    vec3 n = normalize(normalMatrix * aNormal);
    vec3 v = normalize(-mv.xyz);
    float rim = pow(1.0 - abs(dot(n, v)), 2.0);
    float wave = sin(position.z * 0.11 - uTime * 0.8 + position.y * 0.04);
    float band = smoothstep(0.94, 1.0, wave);
    float twinkle = 0.8 + 0.2 * sin(uTime * 1.4 + aSeed * 6.2831);
    float shown = smoothstep(uReveal, uReveal - 5.0, position.y);
    float front = smoothstep(4.0, 0.0, abs(position.y - uReveal + 2.0)) * step(position.y, uReveal);
    float alpha = (0.04 + 0.45 * rim) * (0.22 + 0.78 * aRidge) * twinkle + band * 0.4 * aRidge;
    // Fade the shell out where the camera passes through it on a close focus,
    // instead of filling the view with oversized points.
    float near = smoothstep(5.0, 18.0, -mv.z);
    vAlpha = (alpha * shown + front * 0.5) * near;
    vColor = mix(uColor, uHot, max(band, front));
    gl_PointSize = clamp(uSize * (0.55 + 0.6 * aRidge) * (1.0 + band * 0.5) * uScale / -mv.z, 1.0, 14.0);
  }
`;

const CORTEX_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(vColor, smoothstep(0.5, 0.05, d) * vAlpha);
    #include <colorspace_fragment>
  }
`;

function pointMaterial(uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: POINT_VERTEX,
    fragmentShader: POINT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/* ---------------------------------------------------------------- types --- */

interface Sim extends BrainLayout {
  readonly nodes: readonly GraphNode[];
  readonly hues: readonly number[];
  readonly baseSize: Float32Array;
  readonly baseAlpha: Float32Array;
}

interface Tip {
  readonly label: string;
  readonly kind: string;
  readonly space: string;
  readonly links: number;
  readonly pinned: boolean;
}

export interface BrainGraphProps {
  readonly initial: BrainGraph;
  readonly reduceMotion: boolean;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

export function BrainGraphView({ initial, reduceMotion }: BrainGraphProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const graphRef = useRef<BrainGraph>(initial);
  const liveRef = useRef(true);
  const resetRef = useRef<() => void>(() => undefined);
  const [tip, setTip] = useState<Tip | null>(null);
  const [stats, setStats] = useState({
    nodes: initial.nodes.length,
    edges: initial.edges.length,
    total: initial.totalRecords,
  });
  const [fullscreen, setFullscreen] = useState(false);
  const [live, setLive] = useState(true);
  const [failed, setFailed] = useState(false);

  const applyGraph = useCallback((graph: BrainGraph) => {
    graphRef.current = graph;
    setStats({ nodes: graph.nodes.length, edges: graph.edges.length, total: graph.totalRecords });
  }, []);

  useEffect(() => {
    liveRef.current = live;
  }, [live]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const still = reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lowPower = window.matchMedia('(pointer: coarse)').matches;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !lowPower, alpha: false, powerPreference: 'high-performance' });
    } catch {
      // Reported after the effect, as the result of the external system it is.
      queueMicrotask(() => setFailed(true));
      return;
    }
    renderer.setClearColor(0x05060a, 1);
    renderer.setPixelRatio(pixelRatio);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05060a);
    scene.fog = new THREE.FogExp2(0x05060a, 0.0065);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    let homeDistance = 78;
    camera.position.copy(HOME_DIRECTION).multiplyScalar(homeDistance * (still ? 1 : 1.45)).add(HOME_TARGET);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(HOME_TARGET);
    controls.enableDamping = !still;
    controls.dampingFactor = 0.06;
    controls.autoRotate = !still;
    controls.autoRotateSpeed = 0.45;
    controls.minDistance = 14;
    controls.maxDistance = 160;
    controls.listenToKeyEvents(mount);

    let dirty = true;
    controls.addEventListener('change', () => {
      dirty = true;
    });

    const sharedUniforms = {
      uScale: { value: 1 },
      uReveal: { value: still ? 60 : -34 },
    };

    /* ------------------------------------------------------------ cortex */
    const cortex = generateCortex(lowPower ? 7000 : 16000);
    const cortexGeometry = new THREE.BufferGeometry();
    cortexGeometry.setAttribute('position', new THREE.BufferAttribute(cortex.positions, 3));
    cortexGeometry.setAttribute('aNormal', new THREE.BufferAttribute(cortex.normals, 3));
    cortexGeometry.setAttribute('aRidge', new THREE.BufferAttribute(cortex.ridge, 1));
    cortexGeometry.setAttribute('aSeed', new THREE.BufferAttribute(cortex.seed, 1));
    const cortexMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSize: { value: lowPower ? 0.42 : 0.3 },
        uColor: { value: new THREE.Color().setHSL(OS_HUE / 360, 0.42, 0.62) },
        uHot: { value: new THREE.Color().setHSL(OS_HUE / 360, 0.6, 0.86) },
        uScale: sharedUniforms.uScale,
        uReveal: sharedUniforms.uReveal,
      },
      vertexShader: CORTEX_VERTEX,
      fragmentShader: CORTEX_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.Points(cortexGeometry, cortexMaterial));

    /* ----------------------------------------------------------- neurons */
    const nodeGeometry = new THREE.BufferGeometry();
    const coreMaterial = pointMaterial({
      ...sharedUniforms,
      uSizeMul: { value: 1 },
      uAlphaMul: { value: 1 },
      uCore: { value: 0.85 },
    });
    const haloMaterial = pointMaterial({
      ...sharedUniforms,
      uSizeMul: { value: 3.6 },
      uAlphaMul: { value: 0.2 },
      uCore: { value: 0 },
    });
    const corePoints = new THREE.Points(nodeGeometry, coreMaterial);
    const haloPoints = new THREE.Points(nodeGeometry, haloMaterial);
    scene.add(haloPoints, corePoints);

    /* --------------------------------------------------------- filaments */
    const edgeGeometry = new THREE.BufferGeometry();
    const edgeMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: still ? 0.55 : 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    scene.add(new THREE.LineSegments(edgeGeometry, edgeMaterial));
    let baseEdgeColors = new Float32Array(0);

    /* ------------------------------------------------------------ pulses */
    const PULSES = still ? 0 : lowPower ? 60 : 110;
    const TRAIL = lowPower ? 4 : 6;
    const pulseCount = Math.max(1, PULSES * TRAIL);
    const pulseGeometry = new THREE.BufferGeometry();
    const pulsePositions = new Float32Array(pulseCount * 3);
    const pulseColors = new Float32Array(pulseCount * 3);
    const pulseSizes = new Float32Array(pulseCount);
    const pulseAlphas = new Float32Array(pulseCount);
    for (let i = 0; i < pulseCount; i += 1) {
      const k = i % TRAIL;
      pulseSizes[i] = 0.9 * (1 - k / TRAIL) + 0.15;
      pulseAlphas[i] = (1 - k / TRAIL) ** 1.6;
    }
    pulseGeometry.setAttribute('position', new THREE.BufferAttribute(pulsePositions, 3));
    pulseGeometry.setAttribute('aColor', new THREE.BufferAttribute(pulseColors, 3));
    pulseGeometry.setAttribute('aSize', new THREE.BufferAttribute(pulseSizes, 1));
    pulseGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(pulseAlphas, 1));
    const pulseMaterial = pointMaterial({
      ...sharedUniforms,
      uSizeMul: { value: 1 },
      uAlphaMul: { value: 1 },
      uCore: { value: 0.7 },
    });
    const pulsePoints = new THREE.Points(pulseGeometry, pulseMaterial);
    pulsePoints.frustumCulled = false;
    if (PULSES > 0) scene.add(pulsePoints);
    // Deterministic start state: pulses are spread over edges and phases by index.
    const pulseState = Array.from({ length: PULSES }, (_, i) => ({
      edge: i * 7,
      t: ((i * 37) % 100) / 100,
      speed: 0.35 + ((i * 13) % 10) / 14,
    }));

    /* ----------------------------------------------------- post-process */
    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(pixelRatio);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.12, 0.32);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    let useBloom = true;

    /* ------------------------------------------------------------- state */
    let sim: Sim | null = null;
    const born = new Map<string, number>();
    let birthsActive = false;
    let focus: number | null = null;
    let hovered: number | null = null;
    let pinned: number | null = null;
    const color = new THREE.Color();
    const scratch: [number, number, number] = [0, 0, 0];

    const spaceLabel = (spaceKey: string): string => {
      if (spaceKey === 'os') return 'OmniOS';
      if (spaceKey === 'shared') return 'Shared memory';
      const hub = sim?.nodes.find((node) => node.kind === 'space' && node.spaceKey === spaceKey);
      return hub?.label ?? spaceKey;
    };

    /** Writes size and alpha for every neuron: births, focus dimming, both. */
    const writeNeurons = (now: number) => {
      if (!sim) return;
      const sizeAttr = nodeGeometry.getAttribute('aSize') as THREE.BufferAttribute;
      const alphaAttr = nodeGeometry.getAttribute('aAlpha') as THREE.BufferAttribute;
      const neighbours = new Set<number>();
      if (focus !== null) {
        neighbours.add(focus);
        for (const e of sim.adjacency[focus] ?? []) {
          const edge = sim.edges[e];
          if (edge) neighbours.add(edge[0] === focus ? edge[1] : edge[0]);
        }
      }
      birthsActive = false;
      for (let i = 0; i < sim.ids.length; i += 1) {
        const bornAt = born.get(sim.ids[i]!) ?? 0;
        const age = bornAt === 0 ? 1 : clamp01((now - bornAt) / 1400);
        if (age < 1) birthsActive = true;
        const grow = age < 1 ? Math.max(0, easeOutBack(age)) : 1;
        const flash = age < 1 ? 1 + (1 - age) * 2 : 1;
        const dim = focus === null || neighbours.has(i) ? 1 : 0.18;
        sizeAttr.setX(i, sim.baseSize[i]! * grow * (i === focus ? 1.5 : 1));
        alphaAttr.setX(i, Math.min(1, sim.baseAlpha[i]! * dim) * flash);
      }
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
    };

    /** Brightens the focused neuron's filaments and lets the rest fall back. */
    const writeEdges = () => {
      if (!sim) return;
      const attr = edgeGeometry.getAttribute('color') as THREE.BufferAttribute | undefined;
      if (!attr) return;
      const out = attr.array as Float32Array;
      const touching = new Set(focus === null ? [] : (sim.adjacency[focus] ?? []));
      const perEdge = SEGMENTS * 6;
      for (let e = 0; e < sim.edges.length; e += 1) {
        const k = focus === null ? 1 : touching.has(e) ? 2.4 : 0.2;
        for (let j = 0; j < perEdge; j += 1) out[e * perEdge + j] = baseEdgeColors[e * perEdge + j]! * k;
      }
      attr.needsUpdate = true;
    };

    const setFocus = (next: number | null) => {
      if (next === focus) return;
      focus = next;
      writeNeurons(performance.now());
      writeEdges();
      dirty = true;
    };

    const showTip = (i: number | null, isPinned: boolean) => {
      if (i === null || !sim) {
        setTip(null);
        return;
      }
      const node = sim.nodes[i]!;
      setTip({
        label: node.label,
        kind: KIND_LABEL[node.kind] ?? node.kind,
        space: spaceLabel(node.spaceKey),
        links: sim.adjacency[i]?.length ?? 0,
        pinned: isPinned,
      });
    };

    const rebuild = () => {
      const previous = sim;
      const graph = graphRef.current;
      const layout = layoutBrain(graph, previous);
      const n = layout.ids.length;
      const baseSize = new Float32Array(n);
      const baseAlpha = new Float32Array(n);
      const colors = new Float32Array(n * 3);
      const hues = graph.nodes.map(hueFor);

      graph.nodes.forEach((node, i) => {
        const lightness = node.kind === 'core' ? 0.88 : node.kind === 'space' ? 0.72 : 0.6;
        color.setHSL((hues[i]! % 360) / 360, node.kind === 'core' ? 0.4 : 0.68, lightness);
        colors[i * 3] = color.r;
        colors[i * 3 + 1] = color.g;
        colors[i * 3 + 2] = color.b;
        baseSize[i] = 0.42 + Math.sqrt(node.weight) * 0.36;
        baseAlpha[i] = node.kind === 'core' || node.kind === 'space' ? 1 : 0.85;
      });

      sim = { ...layout, nodes: graph.nodes, hues, baseSize, baseAlpha };

      const now = performance.now();
      for (const id of layout.ids) if (!born.has(id)) born.set(id, previous && !still ? now : 0);

      nodeGeometry.setAttribute('position', new THREE.BufferAttribute(layout.positions, 3));
      nodeGeometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
      nodeGeometry.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
      nodeGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(n), 1));
      nodeGeometry.computeBoundingSphere();

      // Each filament is a short polyline along the shared curve, so pulses and
      // filaments agree on the path.
      const perEdge = SEGMENTS * 6;
      const edgePositions = new Float32Array(layout.edges.length * perEdge);
      baseEdgeColors = new Float32Array(layout.edges.length * perEdge);
      layout.edges.forEach(([a, b, kind], e) => {
        const bright = kind === 'bridge' || kind === 'link' ? 0.55 : kind === 'action' ? 0.45 : 0.26;
        const ca = new THREE.Color().setHSL((hues[a]! % 360) / 360, 0.6, bright);
        const cb = new THREE.Color().setHSL((hues[b]! % 360) / 360, 0.6, bright);
        for (let s = 0; s < SEGMENTS; s += 1) {
          for (let end = 0; end < 2; end += 1) {
            const t = (s + end) / SEGMENTS;
            filamentPoint(layout.positions, a, b, t, scratch);
            const o = e * perEdge + s * 6 + end * 3;
            edgePositions[o] = scratch[0];
            edgePositions[o + 1] = scratch[1];
            edgePositions[o + 2] = scratch[2];
            color.copy(ca).lerp(cb, t);
            baseEdgeColors[o] = color.r;
            baseEdgeColors[o + 1] = color.g;
            baseEdgeColors[o + 2] = color.b;
          }
        }
      });
      edgeGeometry.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
      edgeGeometry.setAttribute('color', new THREE.BufferAttribute(baseEdgeColors.slice(), 3));
      edgeGeometry.computeBoundingSphere();

      // Indices shift on rebuild, so a pin survives by id and hover simply ends;
      // a stale index would light the wrong neuron.
      const pinnedId = pinned !== null && previous ? previous.ids[pinned] : undefined;
      pinned = pinnedId === undefined ? null : (layout.index.get(pinnedId) ?? null);
      focus = pinned;
      hovered = null;
      if (pinned === null) {
        controls.autoRotate = !still;
        setTip(null);
      }
      writeNeurons(now);
      writeEdges();
      dirty = true;
    };

    rebuild();

    /* ------------------------------------------------------ camera moves */
    let flight: {
      from: THREE.Vector3;
      to: THREE.Vector3;
      fromDistance: number;
      toDistance: number;
      start: number;
      duration: number;
    } | null = null;

    const flyTo = (target: THREE.Vector3, distance: number) => {
      const fromDistance = camera.position.distanceTo(controls.target);
      if (still) {
        const direction = camera.position.clone().sub(controls.target).normalize();
        controls.target.copy(target);
        camera.position.copy(target).addScaledVector(direction, distance);
        controls.update();
        dirty = true;
        return;
      }
      flight = {
        from: controls.target.clone(),
        to: target.clone(),
        fromDistance,
        toDistance: distance,
        start: performance.now(),
        duration: 900,
      };
    };

    const reset = () => {
      pinned = null;
      setFocus(null);
      showTip(null, false);
      controls.autoRotate = !still;
      flyTo(HOME_TARGET, homeDistance);
    };
    resetRef.current = reset;

    /* ------------------------------------------------------ interaction */
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pick = (event: PointerEvent): number | null => {
      if (!sim) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      // Pick tolerance grows with distance so far neurons stay hoverable.
      raycaster.params.Points = { threshold: 0.6 + camera.position.distanceTo(controls.target) * 0.012 };
      const hits = raycaster.intersectObject(corePoints, false);
      let best: THREE.Intersection | undefined;
      for (const hit of hits.slice(0, 8)) {
        if (!best || (hit.distanceToRay ?? Infinity) < (best.distanceToRay ?? Infinity)) best = hit;
      }
      return best?.index ?? null;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (pinned !== null || event.pointerType === 'touch') return;
      const i = pick(event);
      if (i === hovered) return;
      hovered = i;
      renderer.domElement.style.cursor = i === null ? '' : 'pointer';
      setFocus(i);
      showTip(i, false);
    };

    let downAt: { x: number; y: number } | null = null;
    const onPointerDown = (event: PointerEvent) => {
      downAt = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!downAt) return;
      const moved = Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y);
      downAt = null;
      if (moved > 6 || !sim) return;
      const i = pick(event);
      if (i === null) {
        if (pinned !== null) reset();
        return;
      }
      pinned = i;
      controls.autoRotate = false;
      setFocus(i);
      showTip(i, true);
      flyTo(
        new THREE.Vector3(sim.positions[i * 3]!, sim.positions[i * 3 + 1]!, sim.positions[i * 3 + 2]!),
        FOCUS_DISTANCE,
      );
    };
    const onPointerLeave = () => {
      if (pinned !== null) return;
      hovered = null;
      setFocus(null);
      showTip(null, false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') reset();
    };

    const canvas = renderer.domElement;
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);
    mount.addEventListener('keydown', onKeyDown);

    /* ------------------------------------------------------------ sizing */
    const resize = () => {
      const width = mount.clientWidth || 1;
      const height = mount.clientHeight || 1;
      renderer.setSize(width, height);
      composer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const vertical = THREE.MathUtils.degToRad(camera.fov);
      const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);
      const previousHome = homeDistance;
      // Portrait screens get a little more margin: the brain is wider than tall.
      const radius = camera.aspect < 1 ? FRAME_RADIUS * 1.1 : FRAME_RADIUS;
      homeDistance = radius / Math.sin(Math.min(vertical, horizontal) / 2);
      // Keep the whole brain framed on rotation or resize, unless the founder
      // has zoomed into something.
      if (pinned === null && !flight) {
        const current = camera.position.distanceTo(controls.target);
        const direction = camera.position.clone().sub(controls.target).normalize();
        camera.position.copy(controls.target).addScaledVector(direction, current * (homeDistance / previousHome));
      }
      sharedUniforms.uScale.value = (height * pixelRatio) / (2 * Math.tan(vertical / 2));
      dirty = true;
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(mount);

    /* -------------------------------------------------------- visibility */
    let onScreen = true;
    const intersection = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      dirty = true;
    });
    intersection.observe(mount);

    /* -------------------------------------------------------------- loop */
    const startedAt = performance.now();
    let raf = 0;
    let lastPoll = startedAt;
    let lastFrame = startedAt;
    let slowFrames = 0;
    let sampledFrames = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = now - lastFrame;
      lastFrame = now;
      if (!onScreen || document.hidden) return;

      if (!still) {
        const intro = easeOutCubic(clamp01((now - startedAt) / INTRO_MS));
        if (intro < 1 || sharedUniforms.uReveal.value < 60) {
          sharedUniforms.uReveal.value = -34 + 94 * intro;
          edgeMaterial.opacity = 0.55 * clamp01((intro - 0.35) / 0.65);
          if (!flight && pinned === null) {
            const direction = camera.position.clone().sub(controls.target).normalize();
            camera.position
              .copy(controls.target)
              .addScaledVector(direction, homeDistance * (1 + 0.45 * (1 - intro)));
          }
        }
        cortexMaterial.uniforms['uTime']!.value = (now - startedAt) / 1000;

        // Bloom is the most expensive thing here. If the device cannot hold
        // ~45fps with it once the intro settles, it goes and does not return.
        if (useBloom && now - startedAt > INTRO_MS + 500 && sampledFrames < 120) {
          sampledFrames += 1;
          if (dt > 22) slowFrames += 1;
          if (sampledFrames === 120 && slowFrames > 60) useBloom = false;
        }
      }

      if (flight) {
        const k = easeOutCubic(clamp01((now - flight.start) / flight.duration));
        controls.target.lerpVectors(flight.from, flight.to, k);
        const distance = flight.fromDistance + (flight.toDistance - flight.fromDistance) * k;
        const direction = camera.position.clone().sub(controls.target).normalize();
        camera.position.copy(controls.target).addScaledVector(direction, distance);
        if (k >= 1) flight = null;
        dirty = true;
      }

      controls.update();

      if (birthsActive) {
        writeNeurons(now);
        dirty = true;
      }

      if (sim && PULSES > 0 && sim.edges.length > 0) {
        const edges = sim.edges;
        for (let p = 0; p < PULSES; p += 1) {
          const state = pulseState[p]!;
          state.t += state.speed * dt * 0.00055;
          if (state.t >= 1) {
            state.t = 0;
            state.edge = (state.edge * 7 + p * 13 + 1) % edges.length;
          }
          const [a, b] = edges[state.edge % edges.length]!;
          const dimmed = focus !== null && !(sim.adjacency[focus] ?? []).includes(state.edge % edges.length);
          color.setHSL((sim.hues[a]! % 360) / 360, 0.75, 0.78);
          for (let k = 0; k < TRAIL; k += 1) {
            const i = p * TRAIL + k;
            filamentPoint(sim.positions, a, b, Math.max(0, state.t - k * 0.028), scratch);
            pulsePositions[i * 3] = scratch[0];
            pulsePositions[i * 3 + 1] = scratch[1];
            pulsePositions[i * 3 + 2] = scratch[2];
            const fade = dimmed ? 0.12 : 1;
            pulseColors[i * 3] = color.r * fade;
            pulseColors[i * 3 + 1] = color.g * fade;
            pulseColors[i * 3 + 2] = color.b * fade;
          }
        }
        pulseGeometry.attributes['position']!.needsUpdate = true;
        pulseGeometry.attributes['aColor']!.needsUpdate = true;
        dirty = true;
      }

      if (!still) dirty = true;
      if (dirty) {
        if (useBloom) composer.render();
        else renderer.render(scene, camera);
        dirty = false;
      }

      if (liveRef.current && now - lastPoll > POLL_MS) {
        lastPoll = now;
        void fetch('/api/brain-graph', { cache: 'no-store' })
          .then((response) => (response.ok ? response.json() : null))
          .then((graph: BrainGraph | null) => {
            if (!graph) return;
            const grew =
              graph.nodes.length !== graphRef.current.nodes.length ||
              graph.edges.length !== graphRef.current.edges.length;
            applyGraph(graph);
            if (grew) rebuild();
          })
          .catch(() => undefined);
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersection.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      mount.removeEventListener('keydown', onKeyDown);
      resetRef.current = () => undefined;
      controls.dispose();
      cortexGeometry.dispose();
      cortexMaterial.dispose();
      nodeGeometry.dispose();
      edgeGeometry.dispose();
      pulseGeometry.dispose();
      coreMaterial.dispose();
      haloMaterial.dispose();
      edgeMaterial.dispose();
      pulseMaterial.dispose();
      bloom.dispose();
      composer.dispose();
      renderer.dispose();
      mount.removeChild(canvas);
    };
    // The scene rebuilds only when motion preference changes; graph updates and
    // the live toggle flow through refs without touching the WebGL context.
  }, [reduceMotion, applyGraph]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  return (
    <div className="brain-graph" data-fullscreen={fullscreen ? 'true' : 'false'}>
      <div
        className="brain-graph-canvas"
        ref={mountRef}
        tabIndex={0}
        role="img"
        aria-label={`3D brain of your workspace: ${stats.nodes} neurons and ${stats.edges} synapses drawn from ${stats.total} records. Drag to orbit, scroll or pinch to zoom, arrow keys to pan, Escape to reset.`}
      />

      {failed ? (
        <div className="brain-graph-fallback">
          <strong>3D view unavailable</strong>
          <span className="faint">
            This browser could not start WebGL. The records below are the same data, as lists.
          </span>
        </div>
      ) : null}

      <p className="brain-graph-legend">
        The brain shape is drawn, not data. Every lit neuron is a real record.
      </p>

      <div className="brain-graph-hud">
        <div className="row wrap" style={{ gap: 'var(--s-2)' }}>
          <span className="badge badge--outline">{stats.nodes} neurons</span>
          <span className="badge badge--outline">{stats.edges} synapses</span>
          <span className="badge badge--outline">{stats.total} records observed</span>
          <span className="badge badge--outline" data-live={live}>
            {live ? 'Live · watching your workspace' : 'Paused'}
          </span>
        </div>
        <div className="row" style={{ gap: 'var(--s-2)' }}>
          <button className="btn btn--ghost btn--sm" type="button" onClick={() => resetRef.current()}>
            Reset view
          </button>
          <button className="btn btn--ghost btn--sm" type="button" onClick={() => setLive((v) => !v)}>
            {live ? 'Pause' : 'Resume'}
          </button>
          <button
            className="btn btn--ghost btn--sm"
            type="button"
            onClick={() => setFullscreen((v) => !v)}
          >
            {fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          </button>
        </div>
      </div>

      {tip ? (
        <div className="brain-graph-tip" role="status">
          <span className="mono">{tip.kind}</span>
          <strong>{tip.label}</strong>
          <span className="faint">
            {tip.space} · {tip.links === 1 ? '1 synapse' : `${tip.links} synapses`}
          </span>
          {tip.pinned ? <span className="faint">Esc or tap empty space to return</span> : null}
        </div>
      ) : null}
    </div>
  );
}
